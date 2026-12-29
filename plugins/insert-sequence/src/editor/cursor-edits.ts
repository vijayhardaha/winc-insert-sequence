import type { CursorEditPlan, EditorPosition, EditorSelection } from './types';

/**
 * Sorts selections by their anchor position, matching the upstream extension.
 *
 * @param {readonly EditorSelection[]} selections Editor selections.
 *
 * @returns {EditorSelection[]} Selections in document order.
 */
export function sortSelectionsByAnchor(selections: readonly EditorSelection[]): EditorSelection[] {
  return [...selections].sort((left, right) => {
    const leftAnchor = left.reversed ? left.end : left.start;
    const rightAnchor = right.reversed ? right.end : right.start;

    return leftAnchor.line - rightAnchor.line || leftAnchor.column - rightAnchor.column;
  });
}

/**
 * Creates one replacement edit per selection and calculates the resulting cursor positions.
 *
 * @param {string} text Original editor text.
 * @param {readonly EditorSelection[]} selections Target ranges in insertion order.
 * @param {readonly string[]} values Replacement text, one value per selection.
 *
 * @returns {CursorEditPlan} Edits, resulting selections and resulting document text.
 *
 * @throws {Error} When positions are invalid or selection ranges overlap.
 */
export function planCursorEdits(
  text: string,
  selections: readonly EditorSelection[],
  values: readonly string[]
): CursorEditPlan {
  if (selections.length === 0 || selections.length !== values.length) {
    throw new Error('The number of sequence values must match the editor selections.');
  }

  const positions = selections.flatMap(({ start, end }) => [start, end]);
  const offsets = mapPositionsToOffsets(text, positions);
  const positionedEdits = selections.map((selection, index) => {
    const startOffset = offsets.get(positionKey(selection.start));
    const endOffset = offsets.get(positionKey(selection.end));

    if (startOffset === undefined || endOffset === undefined || endOffset < startOffset) {
      throw new Error('Winc returned an invalid selection range.');
    }

    return { edit: { start: selection.start, end: selection.end, text: values[index] }, index, startOffset, endOffset };
  });
  const sortedEdits = [...positionedEdits].sort(
    (left, right) =>
      left.startOffset - right.startOffset || left.endOffset - right.endOffset || left.index - right.index
  );

  for (let index = 1; index < sortedEdits.length; index += 1) {
    if (sortedEdits[index].startOffset < sortedEdits[index - 1].endOffset) {
      throw new Error('Winc returned overlapping selections; no edits were applied.');
    }
  }

  let shift = 0;
  const cursorOffsets = new Array<number>(selections.length);

  for (const positionedEdit of sortedEdits) {
    cursorOffsets[positionedEdit.index] = positionedEdit.startOffset + shift + positionedEdit.edit.text.length;
    shift += positionedEdit.edit.text.length - (positionedEdit.endOffset - positionedEdit.startOffset);
  }

  let updatedText = text;

  for (const positionedEdit of [...sortedEdits].reverse()) {
    updatedText =
      updatedText.slice(0, positionedEdit.startOffset)
      + positionedEdit.edit.text
      + updatedText.slice(positionedEdit.endOffset);
  }

  const finalPositions = mapOffsetsToPositions(updatedText, cursorOffsets);
  const finalSelections = finalPositions.map((position) => ({ start: position, end: position }));

  return { edits: positionedEdits.map(({ edit }) => edit), selections: finalSelections, text: updatedText };
}

/**
 * Groups validated editor positions by line.
 *
 * @param {readonly EditorPosition[]} positions Positions to group.
 *
 * @returns {Map<number, Set<number>>} Requested columns for each line.
 *
 * @throws {Error} When a position is not a positive whole number.
 */
function collectPositionsByLine(positions: readonly EditorPosition[]): Map<number, Set<number>> {
  const requestsByLine = new Map<number, Set<number>>();

  for (const { line, column } of positions) {
    if (!Number.isInteger(line) || line < 1 || !Number.isInteger(column) || column < 1) {
      throw new Error('Winc returned a non-positive or fractional editor position.');
    }

    const columns = requestsByLine.get(line) ?? new Set<number>();
    columns.add(column);
    requestsByLine.set(line, columns);
  }

  return requestsByLine;
}

/**
 * UTF-16 offset range of one line.
 *
 * @property {number} start - Offset of the first character on the line.
 * @property {number} end - Offset just past the last character of the line.
 */
interface LineRange {
  start: number;
  end: number;
}

/**
 * Finds the content offsets of the requested lines.
 *
 * @param {string} text Editor text.
 * @param {readonly number[]} requestedLines Sorted one-based line numbers.
 *
 * @returns {Map<number, LineRange>} Offset range of each requested line.
 *
 * @throws {Error} When a requested line is outside the document.
 */
function lineRangesFor(text: string, requestedLines: readonly number[]): Map<number, LineRange> {
  const ranges = new Map<number, LineRange>();
  let currentLine = 1;
  let lineStart = 0;
  let scanAt = 0;

  for (const requestedLine of requestedLines) {
    while (currentLine < requestedLine) {
      const lineEnd = nextLineEnding(text, scanAt);

      if (lineEnd === null) {
        throw new Error('Winc returned a line position outside the document.');
      }

      lineStart = lineEnd + lineEndingLength(text, lineEnd);
      scanAt = lineStart;
      currentLine += 1;
    }

    const lineEnd = nextLineEnding(text, lineStart);
    ranges.set(requestedLine, { start: lineStart, end: lineEnd ?? text.length });
  }

  return ranges;
}

/**
 * Adds the UTF-16 offsets of requested columns on one line to a result map.
 *
 * @param {Map<string, number>} result Offsets keyed by line and column.
 * @param {string} text Editor text.
 * @param {number} line One-based line number.
 * @param {LineRange} range Offset range of the line content.
 * @param {ReadonlySet<number>} columns Requested one-based columns on the line.
 *
 * @throws {Error} When a requested column is outside the line.
 */
function addColumnOffsets(
  result: Map<string, number>,
  text: string,
  line: number,
  range: LineRange,
  columns: ReadonlySet<number>
): void {
  const requestedColumns = [...columns].sort((left, right) => left - right);
  const lineText = text.slice(range.start, range.end);
  let textOffset = 0;
  let scalarColumn = 1;

  for (const requestedColumn of requestedColumns) {
    while (scalarColumn < requestedColumn && textOffset < lineText.length) {
      const codePoint = lineText.codePointAt(textOffset);

      if (codePoint === undefined) {
        break;
      }

      textOffset += codePoint > 0xffff ? 2 : 1;
      scalarColumn += 1;
    }

    if (scalarColumn !== requestedColumn) {
      throw new Error('Winc returned a column position outside the document.');
    }

    result.set(`${line}:${requestedColumn}`, range.start + textOffset);
  }
}

/**
 * Converts one-based line and Unicode-scalar column positions to JavaScript string offsets.
 *
 * @param {string} text Editor text.
 * @param {readonly EditorPosition[]} positions Positions to convert.
 *
 * @returns {Map<string, number>} UTF-16 offsets keyed by line and column.
 *
 * @throws {Error} When a position is outside the document or inside a surrogate pair.
 */
function mapPositionsToOffsets(text: string, positions: readonly EditorPosition[]): Map<string, number> {
  const requestsByLine = collectPositionsByLine(positions);
  const requestedLines = [...requestsByLine.keys()].sort((left, right) => left - right);
  const ranges = lineRangesFor(text, requestedLines);
  const result = new Map<string, number>();

  for (const [line, columns] of requestsByLine) {
    const range = ranges.get(line);

    if (range === undefined) {
      throw new Error('Winc returned a line position outside the document.');
    }

    addColumnOffsets(result, text, line, range, columns);
  }

  return result;
}

/**
 * Sorts unique offsets and validates that they fall inside the document.
 *
 * @param {string} text Editor text.
 * @param {readonly number[]} offsets Offsets to validate.
 *
 * @returns {number[]} Sorted unique offsets.
 *
 * @throws {Error} When an offset is outside the document.
 */
function validatedSortedOffsets(text: string, offsets: readonly number[]): number[] {
  const sortedOffsets = [...new Set(offsets)].sort((left, right) => left - right);

  if (sortedOffsets.some((offset) => !Number.isInteger(offset) || offset < 0 || offset > text.length)) {
    throw new Error('Could not calculate the resulting cursor positions.');
  }

  return sortedOffsets;
}

/**
 * Maps the sorted offsets that fall on one line to editor positions.
 *
 * @param {string} text Editor text.
 * @param {readonly number[]} sortedOffsets Sorted unique offsets.
 * @param {number} startIndex Index of the first offset on this line.
 * @param {number} line One-based line number.
 * @param {number} lineStart Offset where the line starts.
 * @param {number} contentEnd Offset where the line content ends.
 *
 * @returns {{ positions: Map<number, EditorPosition>; nextIndex: number }} Positions on the line and the next offset index.
 *
 * @throws {Error} When an offset falls inside a surrogate pair.
 */
function collectLineOffsetPositions(
  text: string,
  sortedOffsets: readonly number[],
  startIndex: number,
  line: number,
  lineStart: number,
  contentEnd: number
): { positions: Map<number, EditorPosition>; nextIndex: number } {
  const positions = new Map<number, EditorPosition>();
  let offsetIndex = startIndex;
  let textOffset = lineStart;
  let scalarCount = 0;

  while (offsetIndex < sortedOffsets.length && sortedOffsets[offsetIndex] <= contentEnd) {
    const offset = sortedOffsets[offsetIndex];

    while (textOffset < offset) {
      const codePoint = text.codePointAt(textOffset);

      if (codePoint === undefined || textOffset + (codePoint > 0xffff ? 2 : 1) > offset) {
        throw new Error('Could not calculate the resulting cursor position.');
      }

      textOffset += codePoint > 0xffff ? 2 : 1;
      scalarCount += 1;
    }

    positions.set(offset, { line, column: scalarCount + 1 });
    offsetIndex += 1;
  }

  return { positions, nextIndex: offsetIndex };
}

/**
 * Maps sorted offsets to editor positions line by line.
 *
 * @param {string} text Editor text.
 * @param {readonly number[]} sortedOffsets Sorted unique offsets inside the document.
 *
 * @returns {Map<number, EditorPosition>} Editor positions keyed by offset.
 *
 * @throws {Error} When an offset falls inside a line ending or a surrogate pair.
 */
function collectOffsetPositions(text: string, sortedOffsets: readonly number[]): Map<number, EditorPosition> {
  const positions = new Map<number, EditorPosition>();
  let offsetIndex = 0;
  let line = 1;
  let lineStart = 0;

  while (offsetIndex < sortedOffsets.length) {
    const lineEnd = nextLineEnding(text, lineStart);
    const contentEnd = lineEnd ?? text.length;
    const lineResult = collectLineOffsetPositions(text, sortedOffsets, offsetIndex, line, lineStart, contentEnd);

    for (const [offset, position] of lineResult.positions) {
      positions.set(offset, position);
    }

    offsetIndex = lineResult.nextIndex;

    if (offsetIndex === sortedOffsets.length) {
      break;
    }

    if (lineEnd === null) {
      throw new Error('Could not calculate the resulting cursor positions.');
    }

    const nextLineStart = lineEnd + lineEndingLength(text, lineEnd);

    if (sortedOffsets[offsetIndex] < nextLineStart) {
      throw new Error('Could not calculate a cursor position inside a line ending.');
    }

    lineStart = nextLineStart;
    line += 1;
  }

  return positions;
}

/**
 * Converts UTF-16 offsets to one-based line and Unicode-scalar column positions.
 *
 * @param {string} text Updated editor text.
 * @param {readonly number[]} offsets Offsets to convert.
 *
 * @returns {EditorPosition[]} Positions in the same order as the input offsets.
 *
 * @throws {Error} When an offset is outside the document or inside a surrogate pair.
 */
function mapOffsetsToPositions(text: string, offsets: readonly number[]): EditorPosition[] {
  const sortedOffsets = validatedSortedOffsets(text, offsets);
  const positions = collectOffsetPositions(text, sortedOffsets);

  return offsets.map((offset) => {
    const position = positions.get(offset);

    if (position === undefined) {
      throw new Error('Could not calculate a resulting cursor position.');
    }

    return position;
  });
}

/**
 * Finds the next CR, LF or CRLF line ending.
 *
 * @param {string} text Text to scan.
 * @param {number} start Scan start offset.
 *
 * @returns {number | null} Line-ending offset, or null when the final line has no ending.
 */
function nextLineEnding(text: string, start: number): number | null {
  for (let offset = start; offset < text.length; offset += 1) {
    if (text[offset] === '\r' || text[offset] === '\n') {
      return offset;
    }
  }

  return null;
}

/**
 * Returns the UTF-16 length of the line ending at the given offset.
 *
 * @param {string} text Text containing the line ending.
 * @param {number} offset Line-ending offset.
 *
 * @returns {number} One or two UTF-16 code units.
 */
function lineEndingLength(text: string, offset: number): number {
  return text[offset] === '\r' && text[offset + 1] === '\n' ? 2 : 1;
}

/**
 * Builds a stable key for a Winc position.
 *
 * @param {EditorPosition} position Position to key.
 *
 * @returns {string} Position key.
 */
function positionKey(position: EditorPosition): string {
  return `${position.line}:${position.column}`;
}
