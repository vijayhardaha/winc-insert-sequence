import { runPlugin } from './app/run-plugin';
import { WincClient } from './protocol/json-rpc';

/**
 * Runs the plugin process until Winc closes the connection.
 *
 * @returns {Promise<void>} Resolves when the plugin exits.
 */
async function main(): Promise<void> {
  await runPlugin(new WincClient());
  process.stdin.destroy();
}

void main().catch((error: unknown) => {
  const detail = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.stderr.write(`${detail}\n`);
  process.stdin.destroy();
  process.exitCode = 1;
});
