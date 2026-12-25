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
