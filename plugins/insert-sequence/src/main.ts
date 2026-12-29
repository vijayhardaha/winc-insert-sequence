import { insertAtCursors } from './actions/insert-at-cursors';
import { isObject, WincClient } from './protocol/json-rpc';
import type { JsonObject } from './protocol/json-rpc';

/**
 * Runs the plugin message loop until Winc exits.
 *
 * @returns {Promise<void>} Resolves when Winc closes the connection.
 */
async function main(): Promise<void> {
  const client = new WincClient();
  let settings: JsonObject = {};

  while (true) {
    const message = await client.nextMessage();

    if (message === null || message.method === 'winc/exit') {
      process.stdin.destroy();
      return;
    }

    if (message.method === 'winc/initialize' || message.method === 'winc/settingsChanged') {
      const params = isObject(message.params) ? message.params : {};
      settings = isObject(params.settings) ? params.settings : {};
      continue;
    }

    if (message.method === 'winc/action' && isObject(message.params)) {
      try {
        if (message.params.action === 'insert-at-cursors') {
          await insertAtCursors(client, settings);
        }
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        client.notify('winc/notify', { message: detail });
      }
    }
  }
}

void main().catch((error: unknown) => {
  const detail = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.stderr.write(`${detail}\n`);
  process.stdin.destroy();
  process.exitCode = 1;
});
