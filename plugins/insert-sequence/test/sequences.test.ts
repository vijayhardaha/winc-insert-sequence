import { describe, expect, it } from 'vitest';

import { BUILT_IN_SEQUENCES, findSequence, parseCustomSequences, sequenceSearchOrder } from '../src/sequence/sequences';

describe('built-in sequences', () => {
  it('includes the alphabet, days and months', () => {
    expect(BUILT_IN_SEQUENCES[0]).toContain('x');
    expect(BUILT_IN_SEQUENCES[2]).toContain('Monday');
    expect(BUILT_IN_SEQUENCES[6]).toContain('June');
  });
});

describe('parseCustomSequences', () => {
  it('parses one comma separated list per line', () => {
    expect(parseCustomSequences('Monday, Tuesday, Wednesday\nlow, high')).toEqual([
      ['Monday', 'Tuesday', 'Wednesday'],
      ['low', 'high'],
    ]);
  });

  it('ignores empty lines and empty items', () => {
    expect(parseCustomSequences('\n one , , two \r\n\n , \n')).toEqual([['one', 'two']]);
  });

  it('returns an empty list for blank input', () => {
    expect(parseCustomSequences('')).toEqual([]);
  });
});

describe('sequenceSearchOrder', () => {
  it('checks custom sequences before built-in ones', () => {
    const custom = [['custom-one', 'custom-two']];
    const ordered = sequenceSearchOrder(custom);
    expect(ordered[0]).toBe(custom[0]);
    expect(ordered).toHaveLength(BUILT_IN_SEQUENCES.length + 1);
  });
});

describe('findSequence', () => {
  it('matches a list item by prefix', () => {
    const matched = findSequence('June', BUILT_IN_SEQUENCES);
    expect(matched?.items).toContain('June');
    expect(matched?.index).toBe(5);
  });

  it('returns null when nothing matches', () => {
    expect(findSequence('not-a-sequence', BUILT_IN_SEQUENCES)).toBeNull();
  });
});
