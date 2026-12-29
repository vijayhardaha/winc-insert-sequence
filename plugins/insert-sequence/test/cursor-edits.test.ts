import { describe, expect, it } from 'vitest';

import { planCursorEdits, sortSelectionsByAnchor } from '../src/editor/cursor-edits';

describe('planCursorEdits', () => {
  it('inserts one value at each cursor and preserves the resulting cursors', () => {
    const text = ['.yarn/*', '!.yarn/patches', '!.yarn/plugins', '!.yarn/releases', '!.yarn/versions'].join('\n');
    const selections = [8, 15, 15, 16, 16].map((column, index) => ({
      start: { line: index + 1, column },
      end: { line: index + 1, column },
    }));

    expect(planCursorEdits(text, selections, ['1', '2', '3', '4', '5'])).toEqual({
      edits: selections.map((selection, index) => ({ ...selection, text: String(index + 1) })),
      selections: selections.map((selection) => ({
        start: { line: selection.start.line, column: selection.start.column + 1 },
        end: { line: selection.start.line, column: selection.start.column + 1 },
      })),
      text: ['.yarn/*1', '!.yarn/patches2', '!.yarn/plugins3', '!.yarn/releases4', '!.yarn/versions5'].join('\n'),
    });
  });

  it('assigns values in document order rather than Winc primary-first order', () => {
    const selections = [
      { start: { line: 2, column: 7 }, end: { line: 2, column: 7 } },
      { start: { line: 1, column: 6 }, end: { line: 1, column: 6 } },
    ];
    const orderedSelections = sortSelectionsByAnchor(selections);
    const plan = planCursorEdits('first\nsecond', orderedSelections, ['1', '2']);

    expect(plan.text).toBe('first1\nsecond2');
    expect(plan.selections).toEqual([
      { start: { line: 1, column: 7 }, end: { line: 1, column: 7 } },
      { start: { line: 2, column: 8 }, end: { line: 2, column: 8 } },
    ]);
  });
});

describe('sortSelectionsByAnchor', () => {
  it('sorts reversed selections by their anchor endpoint', () => {
    expect(
      sortSelectionsByAnchor([
        { start: { line: 1, column: 2 }, end: { line: 1, column: 5 }, reversed: true },
        { start: { line: 1, column: 3 }, end: { line: 1, column: 4 } },
      ])
    ).toEqual([
      { start: { line: 1, column: 3 }, end: { line: 1, column: 4 } },
      { start: { line: 1, column: 2 }, end: { line: 1, column: 5 }, reversed: true },
    ]);
  });

  it('uses the end position as the anchor of a reversed selection on the left', () => {
    expect(
      sortSelectionsByAnchor([
        { start: { line: 1, column: 5 }, end: { line: 1, column: 1 }, reversed: true },
        { start: { line: 1, column: 2 }, end: { line: 1, column: 2 } },
      ])
    ).toEqual([
      { start: { line: 1, column: 5 }, end: { line: 1, column: 1 }, reversed: true },
      { start: { line: 1, column: 2 }, end: { line: 1, column: 2 } },
    ]);
  });

  it('sorts multiple reversed selections by their end positions', () => {
    expect(
      sortSelectionsByAnchor([
        { start: { line: 2, column: 4 }, end: { line: 2, column: 2 }, reversed: true },
        { start: { line: 1, column: 5 }, end: { line: 1, column: 1 }, reversed: true },
      ])
    ).toEqual([
      { start: { line: 1, column: 5 }, end: { line: 1, column: 1 }, reversed: true },
      { start: { line: 2, column: 4 }, end: { line: 2, column: 2 }, reversed: true },
    ]);
  });
});

describe('planCursorEdits line handling', () => {
  it('uses Unicode scalar columns and preserves CRLF line endings', () => {
    const plan = planCursorEdits(
      '😀a\r\nx',
      [
        { start: { line: 1, column: 2 }, end: { line: 1, column: 2 } },
        { start: { line: 2, column: 2 }, end: { line: 2, column: 2 } },
      ],
      ['1', '2']
    );

    expect(plan.text).toBe('😀1a\r\nx2');
    expect(plan.selections).toEqual([
      { start: { line: 1, column: 3 }, end: { line: 1, column: 3 } },
      { start: { line: 2, column: 3 }, end: { line: 2, column: 3 } },
    ]);
  });
});

describe('planCursorEdits ranges', () => {
  it('replaces selected ranges, including a selection spanning lines', () => {
    const plan = planCursorEdits('abc\ndef', [{ start: { line: 1, column: 2 }, end: { line: 2, column: 2 } }], ['x']);

    expect(plan.text).toBe('axef');
    expect(plan.selections).toEqual([{ start: { line: 1, column: 3 }, end: { line: 1, column: 3 } }]);
  });

  it('rejects overlapping selections', () => {
    expect(() =>
      planCursorEdits(
        'abcdef',
        [
          { start: { line: 1, column: 2 }, end: { line: 1, column: 5 } },
          { start: { line: 1, column: 4 }, end: { line: 1, column: 6 } },
        ],
        ['x', 'y']
      )
    ).toThrow('Winc returned overlapping selections; no edits were applied.');
  });

  it('keeps insertion order for identical cursors', () => {
    const cursor = { start: { line: 1, column: 1 }, end: { line: 1, column: 1 } };

    expect(planCursorEdits('a', [cursor, cursor], ['1', '2']).text).toBe('12a');
  });
});

describe('planCursorEdits validation', () => {
  it('rejects empty selections', () => {
    expect(() => planCursorEdits('a', [], ['1'])).toThrow(
      'The number of sequence values must match the editor selections.'
    );
  });

  it('rejects a value count mismatch', () => {
    const cursor = { start: { line: 1, column: 1 }, end: { line: 1, column: 1 } };

    expect(() => planCursorEdits('a', [cursor], [])).toThrow(
      'The number of sequence values must match the editor selections.'
    );
  });

  it('rejects a range whose end is before its start', () => {
    expect(() =>
      planCursorEdits('abc', [{ start: { line: 1, column: 3 }, end: { line: 1, column: 1 } }], ['x'])
    ).toThrow('Winc returned an invalid selection range.');
  });

  it('rejects non-positive or fractional positions', () => {
    expect(() => planCursorEdits('a', [{ start: { line: 0, column: 1 }, end: { line: 0, column: 1 } }], ['x'])).toThrow(
      'Winc returned a non-positive or fractional editor position.'
    );
  });

  it('rejects a line outside the document', () => {
    expect(() => planCursorEdits('a', [{ start: { line: 2, column: 1 }, end: { line: 2, column: 1 } }], ['x'])).toThrow(
      'Winc returned a line position outside the document.'
    );
  });

  it('rejects a column outside the line', () => {
    expect(() => planCursorEdits('a', [{ start: { line: 1, column: 3 }, end: { line: 1, column: 3 } }], ['x'])).toThrow(
      'Winc returned a column position outside the document.'
    );
  });
});
