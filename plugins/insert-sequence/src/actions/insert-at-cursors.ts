import { planCursorEdits, sortSelectionsByAnchor } from '../editor/cursor-edits';
import { readEditorSnapshot } from '../editor/snapshot';
import type { CursorEditPlan, EditorSnapshot } from '../editor/types';
import { isObject } from '../protocol/json-rpc';
import type { JsonObject, RpcClient } from '../protocol/json-rpc';
import { createGenerator } from '../sequence/parser';
import type { SequenceGenerator } from '../sequence/parser';
import { parseCustomSequences } from '../sequence/sequences';

/** Example expressions shown in the sequence prompt. */
const EXPRESSION_HINT = '1, x, June, r,g,b or 3,d2,s5';

/**
 * Prompts the user for a sequence expression.
 *
 * @param {RpcClient} client Connected Winc JSON-RPC client.
 *
 * @returns {Promise<string | null>} The expression, or null when the user cancels.
 *
 * @throws {Error} When Winc returns an invalid input response.
 */
async function askForExpression(client: RpcClient): Promise<string | null> {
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

/**
 * Builds a sequence generator from the expression and plugin settings.
 *
 * @param {string} expression Sequence expression entered by the user.
 * @param {JsonObject} settings Plugin settings received from Winc.
 *
 * @returns {SequenceGenerator} Generator for the sequence expression.
 *
 * @throws {Error} When the expression is empty or cannot be parsed.
 */
function createSequenceGenerator(expression: string, settings: JsonObject): SequenceGenerator {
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

/**
 * Applies the planned edits to the editor document.
 *
 * @param {RpcClient} client Connected Winc JSON-RPC client.
 * @param {EditorSnapshot} snapshot Editor state before applying the edits.
 * @param {CursorEditPlan} plan Edits to apply.
 *
 * @returns {Promise<void>} Resolves after Winc applies the edits.
 *
 * @throws {Error} When Winc reports that the edits were not applied.
 */
async function applyEdits(client: RpcClient, snapshot: EditorSnapshot, plan: CursorEditPlan): Promise<void> {
  const editResult = await client.request('winc/applyEdit', {
    document: snapshot.document,
    revision: snapshot.revision,
    edits: plan.edits,
  });

  if (!isObject(editResult) || editResult.applied !== true) {
    throw new Error('Winc did not apply the sequence edits.');
  }
}

/**
 * Restores the resulting cursor positions after the edits are applied.
 *
 * @param {RpcClient} client Connected Winc JSON-RPC client.
 * @param {EditorSnapshot} snapshot Editor state before applying the edits.
 * @param {CursorEditPlan} plan Edits and resulting selections to apply.
 *
 * @returns {Promise<void>} Resolves after selection restoration or a notification.
 */
async function restoreSelections(client: RpcClient, snapshot: EditorSnapshot, plan: CursorEditPlan): Promise<void> {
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
}

/**
 * Applies the sequence edits and restores the resulting cursor positions.
 *
 * @param {RpcClient} client Connected Winc JSON-RPC client.
 * @param {EditorSnapshot} snapshot Editor state before applying the edits.
 * @param {CursorEditPlan} plan Edits and resulting selections to apply.
 *
 * @returns {Promise<void>} Resolves after the edit request finishes.
 *
 * @throws {Error} When Winc reports that the edits were not applied.
 */
async function applySequencePlan(client: RpcClient, snapshot: EditorSnapshot, plan: CursorEditPlan): Promise<void> {
  await applyEdits(client, snapshot, plan);

  try {
    await restoreSelections(client, snapshot, plan);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    client.notify('winc/notify', { message: `Sequence inserted, but cursor restoration failed: ${detail}` });
  }
}

/**
 * Reads the active editor document and ensures it can be edited.
 *
 * @param {RpcClient} client Connected Winc JSON-RPC client.
 *
 * @returns {Promise<EditorSnapshot>} Editable snapshot of the active document.
 *
 * @throws {Error} When no editable document is active.
 */
async function getEditableSnapshot(client: RpcClient): Promise<EditorSnapshot> {
  const snapshot = readEditorSnapshot(await client.request('winc/getEditor', { text: true }));

  if (snapshot.readOnly) {
    throw new Error('The active document is read-only.');
  }

  return snapshot;
}

/**
 * Inserts one generated value at each editor cursor or selection.
 *
 * @param {RpcClient} client Connected Winc JSON-RPC client.
 * @param {JsonObject} settings Plugin settings received from Winc.
 *
 * @returns {Promise<void>} Resolves after the edit or prompt finishes.
 *
 * @throws {Error} When the expression or document state cannot be used.
 */
export async function insertAtCursors(client: RpcClient, settings: JsonObject): Promise<void> {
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
