import { insertAtCursors } from '../actions/insert-at-cursors';
import { isObject } from '../protocol/json-rpc';
import type { JsonObject, RpcClient } from '../protocol/json-rpc';

/**
 * Client operations used by the plugin message loop.
 */
export interface PluginClient extends RpcClient {
  /**
   * Returns the next message sent by Winc.
   *
   * @returns {Promise<JsonObject | null>} The next message, or null when the connection closes.
   */
  nextMessage(): Promise<JsonObject | null>;
}

/** Handles one editor action requested by Winc. */
export type ActionHandler = (client: RpcClient, settings: JsonObject) => Promise<void>;

/**
 * Checks whether a message starts a settings update.
 *
 * @param {JsonObject} message Incoming message.
 *
 * @returns {boolean} Whether the message carries plugin settings.
 */
function isSettingsMessage(message: JsonObject): boolean {
  return message.method === 'winc/initialize' || message.method === 'winc/settingsChanged';
}

/**
 * Reads plugin settings from an initialize or settings change message.
 *
 * @param {unknown} params Message parameters.
 *
 * @returns {JsonObject} Plugin settings, or an empty object when absent.
 */
function readSettings(params: unknown): JsonObject {
  if (!isObject(params) || !isObject(params.settings)) {
    return {};
  }

  return params.settings;
}

/**
 * Extracts a readable message from an error value.
 *
 * @param {unknown} error Thrown value.
 *
 * @returns {string} Error message.
 */
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Runs the insert sequence action for an action message.
 *
 * @param {RpcClient} client Connected Winc JSON-RPC client.
 * @param {JsonObject} params Action message parameters.
 * @param {JsonObject} settings Plugin settings received from Winc.
 * @param {ActionHandler} handler Action implementation to run.
 *
 * @returns {Promise<void>} Resolves after the handler or error notification.
 */
async function runAction(
  client: RpcClient,
  params: JsonObject,
  settings: JsonObject,
  handler: ActionHandler
): Promise<void> {
  if (params.action !== 'insert-at-cursors') {
    return;
  }

  try {
    await handler(client, settings);
  } catch (error) {
    client.notify('winc/notify', { message: errorMessage(error) });
  }
}

/**
 * Handles one incoming message and returns the settings for later messages.
 *
 * @param {RpcClient} client Connected Winc JSON-RPC client.
 * @param {JsonObject} message Incoming message.
 * @param {JsonObject} settings Current plugin settings.
 * @param {ActionHandler} handler Action implementation to run.
 *
 * @returns {Promise<JsonObject>} Settings to use for later messages.
 */
async function handleMessage(
  client: RpcClient,
  message: JsonObject,
  settings: JsonObject,
  handler: ActionHandler
): Promise<JsonObject> {
  if (isSettingsMessage(message)) {
    return readSettings(message.params);
  }

  if (message.method === 'winc/action' && isObject(message.params)) {
    await runAction(client, message.params, settings, handler);
  }

  return settings;
}

/**
 * Runs the plugin message loop until Winc exits.
 *
 * @param {PluginClient} client Connected Winc JSON-RPC client.
 * @param {ActionHandler} handler Action implementation to run.
 *
 * @returns {Promise<void>} Resolves when Winc closes the connection.
 */
export async function runPlugin(client: PluginClient, handler: ActionHandler = insertAtCursors): Promise<void> {
  let settings: JsonObject = {};
  let message = await client.nextMessage();

  while (message !== null && message.method !== 'winc/exit') {
    settings = await handleMessage(client, message, settings, handler);
    message = await client.nextMessage();
  }
}
