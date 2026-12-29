import { planCursorEdits, sortSelectionsByAnchor } from './cursor-edits';
import type { EditorPosition, EditorSelection } from './cursor-edits';
import { createGenerator } from './parser';
import { parseCustomSequences } from './sequences';

type JsonObject = Record<string, unknown>;

type EditorSnapshot = {
  document: number;
  revision: number;
  text: string;
  readOnly: boolean;
  selections: EditorSelection[];
};

const EXPRESSION_HINT = '1, x, June, r,g,b or 3,d2,s5';

class MessageReader {
  private readonly input = process.stdin[Symbol.asyncIterator]();
  private buffer = Buffer.alloc(0);

  async read(): Promise<JsonObject | null> {
    while (true) {
      const separator = this.buffer.indexOf('\r\n\r\n');

      if (separator !== -1) {
        const header = this.buffer.subarray(0, separator).toString('ascii');
        const lengthHeader = header
          .split(/\r?\n/)
          .find((line) => line.slice(0, line.indexOf(':')).toLowerCase() === 'content-length');
        const length =
          lengthHeader === undefined ? Number.NaN : Number(lengthHeader.slice(lengthHeader.indexOf(':') + 1).trim());

        if (!Number.isSafeInteger(length) || length < 0) {
          throw new Error('Winc sent a message without a valid Content-Length header.');
        }

        const bodyStart = separator + 4;
        const frameEnd = bodyStart + length;

        if (this.buffer.length >= frameEnd) {
          const body = this.buffer.subarray(bodyStart, frameEnd).toString('utf8');
          this.buffer = this.buffer.subarray(frameEnd);
          const message: unknown = JSON.parse(body);

          if (!isObject(message)) {
            throw new Error('Winc sent a JSON-RPC message that was not an object.');
          }

          return message;
        }
      }

      const { value, done } = await this.input.next();

      if (done) {
        if (this.buffer.length === 0) {
          return null;
        }

        throw new Error('Winc closed the connection in the middle of a message.');
      }

      const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
      this.buffer = Buffer.concat([this.buffer, chunk]);
    }
  }
}

class WincClient {
  private readonly reader = new MessageReader();
  private readonly queuedMessages: JsonObject[] = [];
  private nextRequestId = 1;

  async nextMessage(): Promise<JsonObject | null> {
    return this.queuedMessages.shift() ?? (await this.reader.read());
  }

  async request(method: string, params: JsonObject): Promise<unknown> {
    const id = this.nextRequestId;
    this.nextRequestId += 1;
    this.write({ jsonrpc: '2.0', id, method, params });

    while (true) {
      const message = await this.reader.read();

      if (message === null) {
        throw new Error(`Winc closed the connection while handling ${method}.`);
      }

      if (message.id === id) {
        if (isObject(message.error)) {
          const errorMessage =
            typeof message.error.message === 'string' ? message.error.message : `Winc rejected ${method}.`;
          throw new Error(errorMessage);
        }

        if (!('result' in message)) {
          throw new Error(`Winc returned an invalid response to ${method}.`);
        }

        return message.result;
      }

      this.queuedMessages.push(message);
    }
  }

  notify(method: string, params: JsonObject): void {
    this.write({ jsonrpc: '2.0', method, params });
  }

  private write(message: JsonObject): void {
    const body = Buffer.from(JSON.stringify(message), 'utf8');
    process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
    process.stdout.write(body);
  }
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readPosition(value: unknown): EditorPosition {
  if (
    !isObject(value)
    || typeof value.line !== 'number'
    || !Number.isInteger(value.line)
    || value.line < 1
    || typeof value.column !== 'number'
    || !Number.isInteger(value.column)
    || value.column < 1
  ) {
    throw new Error('Winc returned an invalid editor selection position.');
  }

  return { line: value.line as number, column: value.column as number };
}

function readSelections(value: unknown): EditorSelection[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('The active document has no editor selections.');
  }

  return value.map((selection) => {
    if (!isObject(selection)) {
      throw new Error('Winc returned an invalid editor selection.');
    }

    if (selection.reversed !== undefined && typeof selection.reversed !== 'boolean') {
      throw new Error('Winc returned an invalid selection direction.');
    }

    return {
      start: readPosition(selection.start),
      end: readPosition(selection.end),
      reversed: selection.reversed === true,
    };
  });
}

function readEditorSnapshot(value: unknown): EditorSnapshot {
  if (value === null) {
    throw new Error('Open a text document before inserting a sequence at cursors.');
  }

  if (
    !isObject(value)
    || typeof value.document !== 'number'
    || !Number.isSafeInteger(value.document)
    || typeof value.revision !== 'number'
    || !Number.isSafeInteger(value.revision)
    || typeof value.text !== 'string'
    || (value.readOnly !== undefined && typeof value.readOnly !== 'boolean')
  ) {
    throw new Error('Winc returned an incomplete editor document.');
  }

  return {
    document: value.document as number,
    revision: value.revision as number,
    text: value.text,
    readOnly: value.readOnly === true,
    selections: readSelections(value.selections),
  };
}

async function askForExpression(client: WincClient): Promise<string | null> {
  const result = await client.request('winc/showInput', {
    title: 'Insert Sequence',
    value: '',
    placeholder: `e.g. ${EXPRESSION_HINT}`,
  });

  if (!isObject(result) || (result.value !== null && typeof result.value !== 'string')) {
    throw new Error('Winc returned an invalid sequence input.');
  }

  return result.value;
}

function createSequenceGenerator(expression: string, settings: JsonObject): (index: number) => string {
  const trimmedExpression = expression.trim();

  if (trimmedExpression.length === 0) {
    throw new Error(`Enter a sequence expression, such as ${EXPRESSION_HINT}.`);
  }

  const customSequences = typeof settings.customSequences === 'string' ? settings.customSequences : '';
  const generator = createGenerator(trimmedExpression, parseCustomSequences(customSequences));

  if (generator === null) {
    throw new Error(`Cannot build a sequence from "${trimmedExpression}".`);
  }

  return generator;
}

async function applySequencePlan(
  client: WincClient,
  snapshot: EditorSnapshot,
  plan: ReturnType<typeof planCursorEdits>
): Promise<void> {
  const editResult = await client.request('winc/applyEdit', {
    document: snapshot.document,
    revision: snapshot.revision,
    edits: plan.edits,
  });

  if (!isObject(editResult) || editResult.applied !== true) {
    throw new Error('Winc did not apply the sequence edits.');
  }

  try {
    const updated = readEditorSnapshot(await client.request('winc/getEditor', { text: true }));

    if (updated.document !== snapshot.document || updated.text !== plan.text) {
      client.notify('winc/notify', {
        message:
          'Sequence inserted, but the original cursor positions could not be restored because the document changed.',
      });
      return;
    }

    const selectionResult = await client.request('winc/setSelection', {
      document: updated.document,
      revision: updated.revision,
      selections: plan.selections,
    });

    if (!isObject(selectionResult) || selectionResult.applied !== true) {
      client.notify('winc/notify', { message: 'Sequence inserted, but Winc could not restore all cursor positions.' });
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    client.notify('winc/notify', { message: `Sequence inserted, but cursor restoration failed: ${detail}` });
  }
}

async function getEditableSnapshot(client: WincClient): Promise<EditorSnapshot> {
  const snapshot = readEditorSnapshot(await client.request('winc/getEditor', { text: true }));

  if (snapshot.readOnly) {
    throw new Error('The active document is read-only.');
  }

  return snapshot;
}

async function insertAtCursors(client: WincClient, settings: JsonObject): Promise<void> {
  const expression = await askForExpression(client);

  if (expression === null) {
    return;
  }

  const generator = createSequenceGenerator(expression, settings);
  const snapshot = await getEditableSnapshot(client);
  const selections = sortSelectionsByAnchor(snapshot.selections);
  const values = selections.map((_, index) => generator(index));
  const plan = planCursorEdits(snapshot.text, selections, values);
  await applySequencePlan(client, snapshot, plan);
}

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
