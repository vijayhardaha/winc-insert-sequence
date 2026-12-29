import { isObject } from '../protocol/json-rpc';
import type { EditorPosition, EditorSelection, EditorSnapshot } from './types';

/** Error message for malformed editor snapshot objects. */
const SNAPSHOT_ERROR = 'Winc returned an incomplete editor document.';

/**
 * Checks whether a value is a positive whole number.
 *
 * @param {unknown} value Value to inspect.
 *
 * @returns {value is number} Whether the value is a positive integer.
 */
function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

/**
 * Reads a positive whole number property.
 *
 * @param {unknown} value Property value.
 * @param {string} message Error message when the value is invalid.
 *
 * @returns {number} Validated positive integer.
 *
 * @throws {Error} When the value is not a positive whole number.
 */
function readPositiveInteger(value: unknown, message: string): number {
  if (!isPositiveInteger(value)) {
    throw new Error(message);
  }

  return value;
}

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
  if (!isObject(value)) {
    throw new Error('Winc returned an invalid editor selection position.');
  }

  return {
    line: readPositiveInteger(value.line, 'Winc returned an invalid editor selection position.'),
    column: readPositiveInteger(value.column, 'Winc returned an invalid editor selection position.'),
  };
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
 * Reads a safe integer field from an editor snapshot.
 *
 * @param {unknown} value Property value.
 * @param {string} message Error message when the value is invalid.
 *
 * @returns {number} Validated safe integer.
 *
 * @throws {Error} When the value is not a safe integer.
 */
function readSafeInteger(value: unknown, message: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(message);
  }

  return value;
}

/**
 * Reads the document text field from an editor snapshot.
 *
 * @param {unknown} value Property value.
 *
 * @returns {string} Validated document text.
 *
 * @throws {Error} When the value is not a string.
 */
function readText(value: unknown): string {
  if (typeof value !== 'string') {
    throw new Error(SNAPSHOT_ERROR);
  }

  return value;
}

/**
 * Reads the read-only flag from an editor snapshot.
 *
 * @param {unknown} value Property value.
 *
 * @returns {boolean} Whether the document is read-only.
 *
 * @throws {Error} When the value is present but not a boolean.
 */
function readReadOnly(value: unknown): boolean {
  if (value !== undefined && typeof value !== 'boolean') {
    throw new Error(SNAPSHOT_ERROR);
  }

  return value === true;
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

  if (!isObject(value)) {
    throw new Error(SNAPSHOT_ERROR);
  }

  return {
    document: readSafeInteger(value.document, SNAPSHOT_ERROR),
    revision: readSafeInteger(value.revision, SNAPSHOT_ERROR),
    text: readText(value.text),
    readOnly: readReadOnly(value.readOnly),
    selections: readSelections(value.selections),
  };
}
