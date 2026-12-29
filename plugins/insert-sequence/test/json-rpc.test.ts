import { describe, expect, it, vi } from 'vitest';

import { MessageReader, WincClient } from '../src/protocol/json-rpc';
import type { JsonObject } from '../src/protocol/json-rpc';

/**
 * Wraps one JSON-RPC message in a Content-Length frame.
 *
 * @param {unknown} message Message to encode.
 *
 * @returns {Buffer} Framed message bytes.
 */
function frame(message: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(message), 'utf8');
  return Buffer.concat([Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'ascii'), body]);
}

/**
 * Creates an async byte stream from fixed chunks.
 *
 * @param {readonly (Buffer | string)[]} chunks Chunks to yield.
 *
 * @returns {AsyncGenerator<Buffer | string>} Async chunk stream.
 *
 * @yields {Buffer | string} One chunk of the stream.
 */
async function* stream(chunks: readonly (Buffer | string)[]): AsyncGenerator<Buffer | string> {
  for (const chunk of chunks) {
    yield chunk;
  }
}

/**
 * Creates a reader over the provided stream chunks.
 *
 * @param {readonly (Buffer | string)[]} chunks Chunks to read.
 *
 * @returns {MessageReader} Message reader over the chunks.
 */
function readerFor(chunks: readonly (Buffer | string)[]): MessageReader {
  return new MessageReader(stream(chunks));
}

/**
 * Creates a client whose reader returns the provided messages in order.
 *
 * @param {readonly (JsonObject | null)[]} messages Messages to return.
 *
 * @returns {{ client: WincClient; writes: JsonObject[] }} Client and its outgoing messages.
 */
function clientWithMessages(messages: readonly (JsonObject | null)[]): { client: WincClient; writes: JsonObject[] } {
  const queue = [...messages];
  const reader = {
    read: async (): Promise<JsonObject | null> => (queue.length === 0 ? null : (queue.shift() ?? null)),
  } as unknown as MessageReader;
  const writes: JsonObject[] = [];
  const client = new WincClient(reader, (message) => {
    writes.push(message);
  });

  return { client, writes };
}

describe('MessageReader', () => {
  it('reads one framed message', async () => {
    const reader = readerFor([frame({ jsonrpc: '2.0', id: 1, method: 'winc/test' })]);

    await expect(reader.read()).resolves.toEqual({ jsonrpc: '2.0', id: 1, method: 'winc/test' });
  });

  it('reads messages split across chunks', async () => {
    const first = frame({ jsonrpc: '2.0', id: 1 });
    const second = frame({ jsonrpc: '2.0', id: 2 });
    const reader = readerFor([first.subarray(0, 10), first.subarray(10), second]);

    await expect(reader.read()).resolves.toEqual({ jsonrpc: '2.0', id: 1 });
    await expect(reader.read()).resolves.toEqual({ jsonrpc: '2.0', id: 2 });
  });

  it('accepts string chunks', async () => {
    const reader = readerFor([frame({ jsonrpc: '2.0', id: 1 }).toString('utf8')]);

    await expect(reader.read()).resolves.toEqual({ jsonrpc: '2.0', id: 1 });
  });

  it('returns null when the stream ends cleanly', async () => {
    const reader = readerFor([]);

    await expect(reader.read()).resolves.toBeNull();
  });

  it('throws when the stream ends inside a frame', async () => {
    const reader = readerFor(['Content-Length: 5\r\n\r\n']);

    await expect(reader.read()).rejects.toThrow('Winc closed the connection in the middle of a message.');
  });

  it('throws when Content-Length is missing', async () => {
    const reader = readerFor(['Bad: 1\r\n\r\n{}']);

    await expect(reader.read()).rejects.toThrow('Winc sent a message without a valid Content-Length header.');
  });

  it('throws when the message body is not an object', async () => {
    const reader = readerFor([frame([])]);

    await expect(reader.read()).rejects.toThrow('Winc sent a JSON-RPC message that was not an object.');
  });
});

describe('WincClient', () => {
  it('sends a request and returns the matching result', async () => {
    const { client, writes } = clientWithMessages([
      { jsonrpc: '2.0', id: 99, method: 'winc/other' },
      { jsonrpc: '2.0', id: 1, result: { ok: true } },
    ]);

    await expect(client.request('winc/test', { a: 1 })).resolves.toEqual({ ok: true });
    expect(writes).toEqual([{ jsonrpc: '2.0', id: 1, method: 'winc/test', params: { a: 1 } }]);
    await expect(client.nextMessage()).resolves.toEqual({ jsonrpc: '2.0', id: 99, method: 'winc/other' });
    await expect(client.nextMessage()).resolves.toBeNull();
  });

  it('sends a notification', () => {
    const { client, writes } = clientWithMessages([]);

    client.notify('winc/notify', { message: 'hello' });

    expect(writes).toEqual([{ jsonrpc: '2.0', method: 'winc/notify', params: { message: 'hello' } }]);
  });

  it('throws an error response message', async () => {
    const { client } = clientWithMessages([{ jsonrpc: '2.0', id: 1, error: { message: 'bad input' } }]);

    await expect(client.request('winc/test', {})).rejects.toThrow('bad input');
  });

  it('throws a fallback message for errors without a string message', async () => {
    const { client } = clientWithMessages([{ jsonrpc: '2.0', id: 1, error: { code: 1 } }]);

    await expect(client.request('winc/test', {})).rejects.toThrow('Winc rejected winc/test.');
  });

  it('throws when the response has no result', async () => {
    const { client } = clientWithMessages([{ jsonrpc: '2.0', id: 1 }]);

    await expect(client.request('winc/test', {})).rejects.toThrow('Winc returned an invalid response to winc/test.');
  });

  it('throws when the connection closes while waiting for a response', async () => {
    const { client } = clientWithMessages([null]);

    await expect(client.request('winc/test', {})).rejects.toThrow(
      'Winc closed the connection while handling winc/test.'
    );
  });

  it('writes frames to standard output by default', () => {
    const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const client = new WincClient(readerFor([]));

    client.notify('winc/notify', { message: 'hello' });

    expect(write).toHaveBeenCalledTimes(2);
    write.mockRestore();
  });
});
