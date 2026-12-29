import { describe, expect, it } from 'vitest';

import { insertAtCursors } from '../src/actions/insert-at-cursors';
import type { JsonObject, RpcClient } from '../src/protocol/json-rpc';

const baseSnapshot = {
  document: 5,
  revision: 2,
  text: 'a',
  readOnly: false,
  selections: [{ start: { line: 1, column: 1 }, end: { line: 1, column: 1 } }],
};

const updatedSnapshot = { ...baseSnapshot, revision: 3, text: '1a' };

/**
 * Creates a fake client with queued responses per method.
 *
 * @param {Record<string, unknown[]>} responses Responses keyed by request method.
 *
 * @returns {{ client: RpcClient; calls: Array<{ method: string; params: unknown }>; notifications: JsonObject[] }} Fake client and records.
 */
function createClient(responses: Record<string, unknown[]>): {
  client: RpcClient;
  calls: Array<{ method: string; params: unknown }>;
  notifications: JsonObject[];
} {
  const queues: Record<string, unknown[]> = {};
  for (const [method, values] of Object.entries(responses)) {
    queues[method] = [...values];
  }

  const calls: Array<{ method: string; params: unknown }> = [];
  const notifications: JsonObject[] = [];
  const client: RpcClient = {
    request: async (method, params) => {
      calls.push({ method, params });
      const queue = queues[method];

      if (queue === undefined || queue.length === 0) {
        throw new Error(`Unexpected request: ${method}`);
      }

      return queue.shift();
    },
    notify: (method, params) => {
      notifications.push({ method, params });
    },
  };

  return { client, calls, notifications };
}

describe('insertAtCursors', () => {
  it('inserts a value at each cursor and restores the selections', async () => {
    const { client, calls } = createClient({
      'winc/showInput': [{ value: '1' }],
      'winc/getEditor': [baseSnapshot, updatedSnapshot],
      'winc/applyEdit': [{ applied: true }],
      'winc/setSelection': [{ applied: true }],
    });

    await insertAtCursors(client, {});

    expect(calls.map((call) => call.method)).toEqual([
      'winc/showInput',
      'winc/getEditor',
      'winc/applyEdit',
      'winc/getEditor',
      'winc/setSelection',
    ]);
    expect(calls[2].params).toEqual({
      document: 5,
      revision: 2,
      edits: [{ start: { line: 1, column: 1 }, end: { line: 1, column: 1 }, text: '1' }],
    });
    expect(calls[4].params).toEqual({
      document: 5,
      revision: 3,
      selections: [{ start: { line: 1, column: 2 }, end: { line: 1, column: 2 } }],
    });
  });

  it('uses custom sequences from plugin settings', async () => {
    const { client, calls } = createClient({
      'winc/showInput': [{ value: 'Mon' }],
      'winc/getEditor': [baseSnapshot, { ...baseSnapshot, revision: 3, text: 'Mondaya' }],
      'winc/applyEdit': [{ applied: true }],
      'winc/setSelection': [{ applied: true }],
    });

    await insertAtCursors(client, { customSequences: 'Monday, Funday' });

    expect(calls[2].params).toEqual({
      document: 5,
      revision: 2,
      edits: [{ start: { line: 1, column: 1 }, end: { line: 1, column: 1 }, text: 'Monday' }],
    });
  });

  it('stops when the user cancels the prompt', async () => {
    const { client, calls } = createClient({ 'winc/showInput': [{ value: null }] });

    await insertAtCursors(client, {});

    expect(calls).toHaveLength(1);
  });

  it('throws when the prompt response is not an object', async () => {
    const { client } = createClient({ 'winc/showInput': ['bad'] });

    await expect(insertAtCursors(client, {})).rejects.toThrow('Winc returned an invalid sequence input.');
  });

  it('throws when the prompt response has an invalid value', async () => {
    const { client } = createClient({ 'winc/showInput': [{ value: 42 }] });

    await expect(insertAtCursors(client, {})).rejects.toThrow('Winc returned an invalid sequence input.');
  });

  it('throws for an empty sequence expression', async () => {
    const { client } = createClient({ 'winc/showInput': [{ value: '   ' }] });

    await expect(insertAtCursors(client, {})).rejects.toThrow(
      'Enter a sequence expression, such as 1, x, June, r,g,b or 3,d2,s5.'
    );
  });

  it('throws for an unknown sequence expression', async () => {
    const { client } = createClient({ 'winc/showInput': [{ value: 'zzz' }] });

    await expect(insertAtCursors(client, {})).rejects.toThrow('Cannot build a sequence from "zzz".');
  });

  it('throws for a read-only document', async () => {
    const { client } = createClient({
      'winc/showInput': [{ value: '1' }],
      'winc/getEditor': [{ ...baseSnapshot, readOnly: true }],
    });

    await expect(insertAtCursors(client, {})).rejects.toThrow('The active document is read-only.');
  });

  it('throws when Winc does not apply the edits', async () => {
    const { client } = createClient({
      'winc/showInput': [{ value: '1' }],
      'winc/getEditor': [baseSnapshot],
      'winc/applyEdit': [{ applied: false }],
    });

    await expect(insertAtCursors(client, {})).rejects.toThrow('Winc did not apply the sequence edits.');
  });

  it('notifies when the document changed before selection restoration', async () => {
    const { client, calls, notifications } = createClient({
      'winc/showInput': [{ value: '1' }],
      'winc/getEditor': [baseSnapshot, { ...baseSnapshot, revision: 3, text: 'changed' }],
      'winc/applyEdit': [{ applied: true }],
    });

    await insertAtCursors(client, {});

    expect(calls.map((call) => call.method)).not.toContain('winc/setSelection');
    expect(notifications).toEqual([
      {
        method: 'winc/notify',
        params: {
          message:
            'Sequence inserted, but the original cursor positions could not be restored because the document changed.',
        },
      },
    ]);
  });

  it('notifies when selections could not be restored', async () => {
    const { client, notifications } = createClient({
      'winc/showInput': [{ value: '1' }],
      'winc/getEditor': [baseSnapshot, updatedSnapshot],
      'winc/applyEdit': [{ applied: true }],
      'winc/setSelection': [{ applied: false }],
    });

    await insertAtCursors(client, {});

    expect(notifications).toEqual([
      {
        method: 'winc/notify',
        params: { message: 'Sequence inserted, but Winc could not restore all cursor positions.' },
      },
    ]);
  });

  it('notifies when selection restoration throws an error', async () => {
    const { client, notifications } = createClient({
      'winc/showInput': [{ value: '1' }],
      'winc/getEditor': [baseSnapshot, null],
      'winc/applyEdit': [{ applied: true }],
    });

    await insertAtCursors(client, {});

    expect(notifications).toEqual([
      {
        method: 'winc/notify',
        params: {
          message:
            'Sequence inserted, but cursor restoration failed: Open a text document before inserting a sequence at cursors.',
        },
      },
    ]);
  });

  it('notifies when selection restoration rejects with a non-error value', async () => {
    let getEditorCalls = 0;
    const notifications: JsonObject[] = [];
    const client: RpcClient = {
      request: async (method) => {
        if (method === 'winc/showInput') {
          return { value: '1' };
        }

        if (method === 'winc/applyEdit') {
          return { applied: true };
        }

        getEditorCalls += 1;

        if (getEditorCalls === 1) {
          return baseSnapshot;
        }

        return Promise.reject('plain failure');
      },
      notify: (_method, params) => {
        notifications.push(params);
      },
    };

    await insertAtCursors(client, {});

    expect(notifications).toEqual([{ message: 'Sequence inserted, but cursor restoration failed: plain failure' }]);
  });
});
