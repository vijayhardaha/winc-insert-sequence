import { describe, expect, it, vi } from 'vitest';

import { runPlugin } from '../src/app/run-plugin';
import type { PluginClient } from '../src/app/run-plugin';
import type { JsonObject } from '../src/protocol/json-rpc';

/**
 * Creates a client that returns the provided messages in order.
 *
 * @param {readonly (JsonObject | null)[]} messages Messages to return.
 *
 * @returns {{ client: PluginClient; notifications: JsonObject[] }} Fake client and recorded notifications.
 */
function createClient(messages: readonly (JsonObject | null)[]): { client: PluginClient; notifications: JsonObject[] } {
  const queue = [...messages];
  const notifications: JsonObject[] = [];
  const client: PluginClient = {
    nextMessage: async () => (queue.length === 0 ? null : (queue.shift() ?? null)),
    request: async () => ({}),
    notify: (_method, params) => {
      notifications.push(params);
    },
  };

  return { client, notifications };
}

describe('runPlugin', () => {
  it('returns when the connection closes', async () => {
    const { client } = createClient([null]);
    const handler = vi.fn();

    await runPlugin(client, handler);

    expect(handler).not.toHaveBeenCalled();
  });

  it('returns when Winc sends an exit message', async () => {
    const { client } = createClient([{ method: 'winc/exit' }]);
    const handler = vi.fn();

    await runPlugin(client, handler);

    expect(handler).not.toHaveBeenCalled();
  });

  it('passes settings updates to the action handler', async () => {
    const received: JsonObject[] = [];
    const { client } = createClient([
      { method: 'winc/initialize', params: { settings: { customSequences: 'A,B' } } },
      { method: 'winc/action', params: { action: 'insert-at-cursors' } },
      { method: 'winc/other' },
      { method: 'winc/settingsChanged', params: null },
      { method: 'winc/action', params: { action: 'insert-at-cursors' } },
      { method: 'winc/exit' },
    ]);

    await runPlugin(client, async (_client, settings) => {
      received.push(settings);
    });

    expect(received).toEqual([{ customSequences: 'A,B' }, {}]);
  });

  it('ignores unrelated actions and malformed action messages', async () => {
    const handler = vi.fn();
    const { client } = createClient([
      { method: 'winc/action', params: { action: 'other' } },
      { method: 'winc/action', params: null },
      { method: 'winc/action', params: { action: 'insert-at-cursors' } },
      { method: 'winc/exit' },
    ]);

    await runPlugin(client, handler);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('notifies when the action handler throws', async () => {
    const { client, notifications } = createClient([
      { method: 'winc/action', params: { action: 'insert-at-cursors' } },
      { method: 'winc/action', params: { action: 'insert-at-cursors' } },
      { method: 'winc/exit' },
    ]);
    let calls = 0;

    await runPlugin(client, async () => {
      calls += 1;

      if (calls === 1) {
        throw new Error('boom');
      }

      return Promise.reject('plain failure');
    });

    expect(notifications).toEqual([{ message: 'boom' }, { message: 'plain failure' }]);
  });

  it('runs the default insert action handler', async () => {
    const { client } = createClient([
      { method: 'winc/action', params: { action: 'insert-at-cursors' } },
      { method: 'winc/exit' },
    ]);
    client.request = async () => ({ value: null });

    await expect(runPlugin(client)).resolves.toBeUndefined();
  });
});
