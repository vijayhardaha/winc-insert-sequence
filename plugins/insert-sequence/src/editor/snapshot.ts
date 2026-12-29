import { isObject } from '../protocol/json-rpc';
import type { EditorPosition, EditorSelection, EditorSnapshot } from './types';

/**
 * Reads and validates one editor position from a Winc selection.
 *
 * @param {unknown} value Raw start or end position.
 *
 * @returns {EditorPosition} Validated one-based editor position.
 *
 * @throws {Error} When the position is missing or not positive integers.
 */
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

/**
 * Reads and validates the editor selections returned by Winc.
 *
 * @param {unknown} value Raw selections array.
 *
 * @returns {EditorSelection[]} Validated selections.
 *
 * @throws {Error} When the selections are missing or malformed.
 */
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

/**
 * Reads and validates an editor snapshot returned by Winc.
 *
 * @param {unknown} value Raw response from `winc/getEditor`.
 *
 * @returns {EditorSnapshot} Validated snapshot of the active document.
 *
 * @throws {Error} When Winc returns null or an incomplete document object.
 */
export function readEditorSnapshot(value: unknown): EditorSnapshot {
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
