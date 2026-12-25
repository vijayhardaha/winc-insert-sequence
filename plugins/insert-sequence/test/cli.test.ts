import { describe, expect, it } from 'vitest';

import { runCli } from '../src/cli';

describe('runCli', () => {
  it('generates a sequence for insert mode', () => {
    expect(runCli(['insert', '5', '3', '--sequences='], '')).toBe('5\n6\n7');
  });

  it('uses the selection text in replace mode', () => {
    expect(runCli(['replace', '-', '4', '--sequences='], 'r,g,b')).toBe('r\ng\nb\nr');
  });

  it('uses custom sequences from the setting argument', () => {
    expect(runCli(['insert', 'Mon', '2', '--sequences=Monday, Tuesday'], '')).toBe('Monday\nTuesday');
  });

  it('ignores arguments without the sequences prefix', () => {
    expect(runCli(['insert', 'x', '2', 'sequences=Monday,Tuesday'], '')).toBe('x\ny');
  });

  it('rejects an unknown mode', () => {
    expect(() => runCli(['unknown', '1', '2', '--sequences='], '')).toThrow('Unknown mode "unknown".');
  });

  it('rejects a missing mode', () => {
    expect(() => runCli([], '')).toThrow('Unknown mode "".');
  });

  it('rejects a non-numeric count', () => {
    expect(() => runCli(['insert', '5', 'abc', '--sequences='], '')).toThrow(
      'Count must be a positive whole number, got "abc".'
    );
  });

  it('rejects a zero count', () => {
    expect(() => runCli(['insert', '5', '0', '--sequences='], '')).toThrow(
      'Count must be a positive whole number, got "0".'
    );
  });

  it('rejects a fractional count', () => {
    expect(() => runCli(['insert', '5', '1.5', '--sequences='], '')).toThrow(
      'Count must be a positive whole number, got "1.5".'
    );
  });

  it('rejects an empty expression in insert mode', () => {
    expect(() => runCli(['insert', '  ', '2', '--sequences='], '')).toThrow(
      'Enter a sequence expression, such as 1, x, June, r,g,b or 3,d2,s5.'
    );
  });

  it('rejects an empty selection in replace mode', () => {
    expect(() => runCli(['replace', '-', '2', '--sequences='], '   ')).toThrow(
      'Select the sequence expression to expand, such as 1, x, June, r,g,b or 3,d2,s5.'
    );
  });

  it('rejects an expression that cannot build a sequence', () => {
    expect(() => runCli(['insert', 'zzz', '2', '--sequences='], '')).toThrow('Cannot build a sequence from "zzz".');
  });
});

describe('runCli line-ends mode', () => {
  const document = ['.yarn/*', '!.yarn/patches', '!.yarn/plugins', '!.yarn/releases', '!.yarn/versions'].join('\n');

  it('appends one value to each selected line', () => {
    expect(runCli(['line-ends', '1', '1', '5', '16', '--sequences='], document)).toBe(
      ['.yarn/*1', '!.yarn/patches2', '!.yarn/plugins3', '!.yarn/releases4', '!.yarn/versions5'].join('\n')
    );
  });

  it('excludes the trailing line when the selection ends at column one', () => {
    expect(runCli(['line-ends', '05', '1', '3', '1', '--sequences='], 'a\nb\nc')).toBe('a05\nb06\nc');
  });

  it('supports a single line selection', () => {
    expect(runCli(['line-ends', 'x', '2', '2', '5', '--sequences='], 'a\nb\nc')).toBe('a\nbx\nc');
  });

  it('keeps carriage returns before the appended value', () => {
    expect(runCli(['line-ends', '1', '1', '2', '10', '--sequences='], 'a\r\nb\r\n')).toBe('a1\r\nb2\r\n');
  });

  it('uses custom sequences', () => {
    expect(runCli(['line-ends', 'Mon', '1', '1', '1', '--sequences=Monday, Funday'], 'a')).toBe('aMonday');
  });

  it('rejects an empty expression', () => {
    expect(() => runCli(['line-ends', ' ', '1', '1', '1', '--sequences='], 'a')).toThrow(
      'Enter a sequence expression, such as 1, x, June, r,g,b or 3,d2,s5.'
    );
  });

  it('rejects an invalid expression', () => {
    expect(() => runCli(['line-ends', 'zzz', '1', '1', '1', '--sequences='], 'a')).toThrow(
      'Cannot build a sequence from "zzz".'
    );
  });

  it('rejects invalid positions', () => {
    expect(() => runCli(['line-ends', '1', '0', '1', '1', '--sequences='], 'a')).toThrow(
      'Start line must be a positive whole number, got "0".'
    );
    expect(() => runCli(['line-ends', '1', '1', 'x', '1', '--sequences='], 'a')).toThrow(
      'End line must be a positive whole number, got "x".'
    );
    expect(() => runCli(['line-ends', '1', '1', '1', '0', '--sequences='], 'a')).toThrow(
      'End column must be a positive whole number, got "0".'
    );
  });

  it('rejects a selection outside the document', () => {
    expect(() => runCli(['line-ends', '1', '5', '5', '1', '--sequences='], 'a\nb')).toThrow(
      'The selection is outside the document, which has 2 lines.'
    );
  });
});
