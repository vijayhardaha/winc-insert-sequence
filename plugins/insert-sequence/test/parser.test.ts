import { describe, expect, it } from 'vitest';

import { createGenerator, createListGenerator, createNumericGenerator, parseOptions } from '../src/sequence/parser';

describe('parseOptions', () => {
  it('reads a typed step option', () => {
    expect(parseOptions(['s5'])).toEqual({ options: { skip: 5, duplicate: 1 }, consumed: 1 });
  });

  it('reads typed step and duplicate options', () => {
    expect(parseOptions(['d2', 's5'])).toEqual({ options: { skip: 5, duplicate: 2 }, consumed: 2 });
    expect(parseOptions(['s5', 'd2'])).toEqual({ options: { skip: 5, duplicate: 2 }, consumed: 2 });
  });

  it('assigns untyped numbers to step and duplicate', () => {
    expect(parseOptions(['5', '2'])).toEqual({ options: { skip: 5, duplicate: 2 }, consumed: 2 });
  });

  it('stops after two options are parsed', () => {
    expect(parseOptions(['5', '2', '1'])).toEqual({ options: { skip: 2, duplicate: 1 }, consumed: 2 });
  });

  it('stops when an option type repeats', () => {
    expect(parseOptions(['s1', 's2'])).toEqual({ options: { skip: 2, duplicate: 1 }, consumed: 1 });
  });

  it('stops on a non-option token', () => {
    expect(parseOptions(['g', 'd2'])).toEqual({ options: { skip: 1, duplicate: 2 }, consumed: 1 });
  });

  it('rejects an option prefix without a number', () => {
    expect(parseOptions(['s'])).toEqual({ options: { skip: 1, duplicate: 1 }, consumed: 0 });
  });

  it('handles no option tokens', () => {
    expect(parseOptions([])).toEqual({ options: { skip: 1, duplicate: 1 }, consumed: 0 });
  });
});

describe('createNumericGenerator', () => {
  it('generates increasing numbers', () => {
    const generator = createNumericGenerator(5, 1, { skip: 1, duplicate: 1 });
    expect([0, 1, 2].map(generator)).toEqual(['5', '6', '7']);
  });

  it('pads numbers to the width of the start token', () => {
    const generator = createNumericGenerator(5, 2, { skip: 1, duplicate: 1 });
    expect([0, 1, 2].map(generator)).toEqual(['05', '06', '07']);
  });

  it('applies step and duplicate options', () => {
    const generator = createNumericGenerator(3, 1, { skip: 5, duplicate: 2 });
    expect([0, 1, 2, 3, 4].map(generator)).toEqual(['3', '3', '8', '8', '13']);
  });

  it('pads negative numbers', () => {
    const generator = createNumericGenerator(-5, 3, { skip: 1, duplicate: 1 });
    expect([0, 1, 2].map(generator)).toEqual(['-05', '-04', '-03']);
  });

  it('does not pad numbers that are already wide enough', () => {
    const generator = createNumericGenerator(98, 1, { skip: 5, duplicate: 1 });
    expect(generator(1)).toBe('103');
  });
});

describe('createListGenerator', () => {
  it('walks a list and wraps around', () => {
    const generator = createListGenerator(['a', 'b', 'c'], 2, { skip: 1, duplicate: 1 });
    expect([0, 1, 2].map(generator)).toEqual(['c', 'a', 'b']);
  });

  it('supports negative steps', () => {
    const generator = createListGenerator(['a', 'b', 'c'], 1, { skip: -1, duplicate: 1 });
    expect([0, 1, 2].map(generator)).toEqual(['b', 'a', 'c']);
  });

  it('duplicates items', () => {
    const generator = createListGenerator(['a', 'b'], 0, { skip: 1, duplicate: 2 });
    expect([0, 1, 2, 3].map(generator)).toEqual(['a', 'a', 'b', 'b']);
  });
});

describe('createGenerator values', () => {
  it('creates a numeric sequence', () => {
    const generator = createGenerator('5', []);
    expect(generator).not.toBeNull();
    expect([0, 1, 2].map((index) => generator?.(index))).toEqual(['5', '6', '7']);
  });

  it('creates a padded numeric sequence', () => {
    const generator = createGenerator('05', []);
    expect([0, 1, 2].map((index) => generator?.(index))).toEqual(['05', '06', '07']);
  });

  it('creates a sequence from a built-in list', () => {
    const generator = createGenerator('June', []);
    expect([0, 1, 2].map((index) => generator?.(index))).toEqual(['June', 'July', 'August']);
  });

  it('creates a sequence from a comma separated list', () => {
    const generator = createGenerator('r,g,b', []);
    expect([0, 1, 2, 3, 4].map((index) => generator?.(index))).toEqual(['r', 'g', 'b', 'r', 'g']);
  });

  it('creates a sequence from a custom list before built-ins', () => {
    const generator = createGenerator('Mon', [['Monday', 'Funday']]);
    expect([0, 1].map((index) => generator?.(index))).toEqual(['Monday', 'Funday']);
  });
});

describe('createGenerator options', () => {
  it('reads typed options in any order', () => {
    const generator = createGenerator('3,d2,s5', []);
    expect([0, 1, 2, 3, 4].map((index) => generator?.(index))).toEqual(['3', '3', '8', '8', '13']);
  });

  it('reads options from a built-in list', () => {
    const generator = createGenerator('Monday d2', []);
    expect([0, 1, 2, 3, 4].map((index) => generator?.(index))).toEqual([
      'Monday',
      'Monday',
      'Tuesday',
      'Tuesday',
      'Wednesday',
    ]);
  });

  it('reads options from a list with a numeric start', () => {
    const generator = createGenerator('3,s5,d2', []);
    expect([0, 1, 2].map((index) => generator?.(index))).toEqual(['3', '3', '8']);
  });

  it('assigns untyped options and keeps leading list items', () => {
    const generator = createGenerator('3,5,2,1', []);
    expect([0, 1, 2].map((index) => generator?.(index))).toEqual(['3', '3', '3']);
  });
});

describe('createGenerator validation', () => {
  it('rejects empty input', () => {
    expect(createGenerator('   ', [])).toBeNull();
  });

  it('rejects input made only of separators', () => {
    expect(createGenerator(',,,   ::', [])).toBeNull();
  });

  it('rejects a non-positive duplicate option', () => {
    expect(createGenerator('5,d0', [])).toBeNull();
  });

  it('rejects an unknown sequence name', () => {
    expect(createGenerator('zzz', [])).toBeNull();
  });
});
