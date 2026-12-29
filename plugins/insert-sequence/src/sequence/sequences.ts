/**
 * A list item matched by prefix together with its position.
 *
 * @property {readonly string[]} items - Sequence list that contains the match.
 * @property {number} index - Zero-based index of the first matching item.
 */
export interface MatchedSequence {
  items: readonly string[];
  index: number;
}

/** Lowercase Latin alphabet used as a built-in sequence. */
const ALPHABET_LOWER = [
  'a',
  'b',
  'c',
  'd',
  'e',
  'f',
  'g',
  'h',
  'i',
  'j',
  'k',
  'l',
  'm',
  'n',
  'o',
  'p',
  'q',
  'r',
  's',
  't',
  'u',
  'v',
  'w',
  'x',
  'y',
  'z',
];

/** Uppercase Latin alphabet used as a built-in sequence. */
const ALPHABET_UPPER = ALPHABET_LOWER.map((letter) => letter.toUpperCase());

/** Named sequence lists that are always available in expression matching. */
export const BUILT_IN_SEQUENCES: readonly (readonly string[])[] = [
  ALPHABET_LOWER,
  ALPHABET_UPPER,
  ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  ['Sun.', 'Mon.', 'Tue.', 'Wed.', 'Thu.', 'Fri.', 'Sat.'],
  ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
  ['sun.', 'mon.', 'tue.', 'wed.', 'thu.', 'fri.', 'sat.'],
  [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.'],
  [
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december',
  ],
  ['jan.', 'feb.', 'mar.', 'apr.', 'may', 'jun.', 'jul.', 'aug.', 'sep.', 'oct.', 'nov.', 'dec.'],
  ['foo', 'bar', 'baz', 'qux', 'quux', 'corge', 'grault', 'garply', 'waldo', 'fred', 'plugh', 'xyzzy', 'thud'],
  ['hoge', 'fuga', 'piyo', 'hogera', 'hogehoge'],
  ['Alice', 'Bob', 'Carol', 'Dave', 'Ellen', 'Frank'],
  ['alice', 'bob', 'carol', 'dave', 'ellen', 'frank'],
];

/**
 * Parses the custom sequences setting into lists of items.
 *
 * Each non-empty line is one list, and each comma separated part of a line is
 * one item.
 *
 * @param {string} text Raw setting text.
 *
 * @returns {string[][]} The parsed lists, with empty lines and empty items removed.
 */
export function parseCustomSequences(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .map((line) =>
      line
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    )
    .filter((items) => items.length > 0);
}

/**
 * Builds the order in which sequence lists are searched.
 *
 * Custom lists come first so they can override a built-in prefix.
 *
 * @param {readonly (readonly string[])[]} customSequences Custom lists from the plugin setting.
 *
 * @returns {readonly (readonly string[])[]} Custom lists followed by the built-in lists.
 */
export function sequenceSearchOrder(customSequences: readonly (readonly string[])[]): readonly (readonly string[])[] {
  return [...customSequences, ...BUILT_IN_SEQUENCES];
}

/**
 * Finds the first list whose item starts with the expression.
 *
 * @param {string} expression Sequence expression prefix to look for.
 * @param {readonly (readonly string[])[]} sequences Lists to search in order.
 *
 * @returns {MatchedSequence | null} The matched list, its starting index, or null when nothing matches.
 */
export function findSequence(expression: string, sequences: readonly (readonly string[])[]): MatchedSequence | null {
  for (const items of sequences) {
    const index = items.findIndex((item) => item.startsWith(expression));

    if (index !== -1) {
      return { items, index };
    }
  }

  return null;
}
