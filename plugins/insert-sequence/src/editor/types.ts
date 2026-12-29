/**
 * A one-based editor position.
 *
 * @property {number} line - One-based line number.
 * @property {number} column - One-based Unicode scalar column.
 */
export interface EditorPosition {
  line: number;
  column: number;
}

/**
 * A Winc selection with its endpoints ordered by document position.
 *
 * @property {EditorPosition} start - Start position in document order.
 * @property {EditorPosition} end - End position in document order.
 * @property {boolean} [reversed] - Whether the cursor is at the start side of the selection.
 */
export interface EditorSelection {
  start: EditorPosition;
  end: EditorPosition;
  reversed?: boolean;
}

/**
 * A text edit expressed in Winc editor positions.
 *
 * @property {EditorPosition} start - Start of the replaced range.
 * @property {EditorPosition} end - End of the replaced range.
 * @property {string} text - Replacement text.
 */
export interface CursorEdit {
  start: EditorPosition;
  end: EditorPosition;
  text: string;
}

/**
 * Edits and collapsed selections after applying one value at each target selection.
 *
 * @property {readonly CursorEdit[]} edits - Edits to apply in one Winc applyEdit request.
 * @property {readonly EditorSelection[]} selections - Collapsed cursors after the edit.
 * @property {string} text - Document text after applying the edits.
 */
export interface CursorEditPlan {
  edits: readonly CursorEdit[];
  selections: readonly EditorSelection[];
  text: string;
}

/**
 * Snapshot of the active Winc editor document.
 *
 * @property {number} document - Winc document identifier.
 * @property {number} revision - Document revision at read time.
 * @property {string} text - Full document text.
 * @property {boolean} readOnly - Whether the document is read-only.
 * @property {EditorSelection[]} selections - All editor selections in read order.
 */
export interface EditorSnapshot {
  document: number;
  revision: number;
  text: string;
  readOnly: boolean;
  selections: EditorSelection[];
}
