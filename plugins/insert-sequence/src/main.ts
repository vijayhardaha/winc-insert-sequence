import { runCli } from './cli';

/**
 * Reads standard input until the stream ends.
 *
 * @returns {Promise<string>} Full standard input text.
 */
async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];

  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string));
  }

  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Runs the CLI with process arguments and writes the generated sequence.
 *
 * @returns {Promise<void>} Resolves when the output has been written.
 */
async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const mode = argv[0] ?? '';
  const stdinText = mode === 'replace' || mode === 'line-ends' ? await readStdin() : '';

  try {
    process.stdout.write(runCli(argv, stdinText));
  } catch (error) {
    process.stderr.write(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

void main();
