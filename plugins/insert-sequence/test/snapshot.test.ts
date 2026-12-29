import { describe, expect, it } from 'vitest';

import { readEditorSnapshot } from '../src/editor/snapshot';

const selection = { start: { line: 1, column: 1 }, end: { line: 1, column: 1 } };

const validSnapshot = { document: 7, revision: 3, text: 'abc', readOnly: false, selections: [selection] };

describe('readEditorSnapshot', () => {
  it('reads a valid editor snapshot', () => {
    expect(readEditorSnapshot(validSnapshot)).toEqual({
      document: 7,
      revision: 3,
      text: 'abc',
      readOnly: false,
      selections: [{ ...selection, reversed: false }],
    });
  });

  it('defaults missing flags and selection direction', () => {
    expect(
      readEditorSnapshot({
        document: 1,
        revision: 2,
        text: '',
        selections: [{ start: selection.start, end: selection.end }],
      })
    ).toEqual({
      document: 1,
      revision: 2,
      text: '',
      readOnly: false,
      selections: [{ start: selection.start, end: selection.end, reversed: false }],
    });
  });

  it('throws when no document is open', () => {
    expect(() => readEditorSnapshot(null)).toThrow('Open a text document before inserting a sequence at cursors.');
  });

  it('throws for a non-object snapshot', () => {
    expect(() => readEditorSnapshot('bad')).toThrow('Winc returned an incomplete editor document.');
  });

  it('throws when the document identifier is invalid', () => {
    expect(() => readEditorSnapshot({ ...validSnapshot, document: '7' })).toThrow(
      'Winc returned an incomplete editor document.'
    );
  });

  it('throws when the revision is invalid', () => {
    expect(() => readEditorSnapshot({ ...validSnapshot, revision: Number.NaN })).toThrow(
      'Winc returned an incomplete editor document.'
    );
  });

  it('throws when the text is invalid', () => {
    expect(() => readEditorSnapshot({ ...validSnapshot, text: 42 })).toThrow(
      'Winc returned an incomplete editor document.'
    );
  });

  it('throws when the read-only flag is invalid', () => {
    expect(() => readEditorSnapshot({ ...validSnapshot, readOnly: 'yes' })).toThrow(
      'Winc returned an incomplete editor document.'
    );
  });

  it('throws when there are no selections', () => {
    expect(() => readEditorSnapshot({ ...validSnapshot, selections: [] })).toThrow(
      'The active document has no editor selections.'
    );
  });

  it('throws for an invalid selection entry', () => {
    expect(() => readEditorSnapshot({ ...validSnapshot, selections: [null] })).toThrow(
      'Winc returned an invalid editor selection.'
    );
  });

  it('throws for an invalid selection direction', () => {
    expect(() => readEditorSnapshot({ ...validSnapshot, selections: [{ ...selection, reversed: 'yes' }] })).toThrow(
      'Winc returned an invalid selection direction.'
    );
  });

  it('throws for a selection position that is not an object', () => {
    expect(() => readEditorSnapshot({ ...validSnapshot, selections: [{ ...selection, start: '1:1' }] })).toThrow(
      'Winc returned an invalid editor selection position.'
    );
  });

  it('throws for a selection position with non-positive values', () => {
    expect(() =>
      readEditorSnapshot({ ...validSnapshot, selections: [{ ...selection, start: { line: 0, column: 1 } }] })
    ).toThrow('Winc returned an invalid editor selection position.');
  });
});
