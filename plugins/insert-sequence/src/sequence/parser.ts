import { findSequence, sequenceSearchOrder } from './sequences';

/**
 * Step and duplicate settings applied while generating a sequence.
 *
 * @property {number} skip - Amount added to the sequence position for each step.
 * @property {number} duplicate - Number of times each value is repeated.
 */
export interface SequenceOptions {
  skip: number;
  duplicate: number;
}

/**
 * Returns the generated value for a zero-based sequence index.
 *
 * @param {number} index - Zero-based position in the generated sequence.
 *
 * @returns {string} Value at the given position.
 */
export type SequenceGenerator = (index: number) => string;

/** Names of the option tokens supported after a sequence start. */
type OptionType = 'skip' | 'duplicate';

/** Order used when plain numbers fill untyped option slots. */
const OPTION_TYPES: readonly OptionType[] = ['skip', 'duplicate'];

/**
 * One parsed option token and its numeric value.
 *
 * @property {OptionType | null} type - Option the token sets, or null for a plain number.
 * @property {number} value - Numeric value written in the token.
 */
interface ParsedOptionToken {
  type: OptionType | null;
  value: number;
}

/**
 * Step and duplicate settings with the number of consumed option tokens.
 *
 * @property {SequenceOptions} options - Step and duplicate settings.
 * @property {number} consumed - Number of trailing tokens used as options.
 */
export interface ParsedOptions {
  options: SequenceOptions;
  consumed: number;
}

/**
 * Parses a single option token such as `s5`, `d2` or a plain number.
 *
 * @param {string} token - Token after a sequence start.
 *
 * @returns {ParsedOptionToken | null} Parsed token, or null when the token is not an option.
 */
function parseOptionToken(token: string): ParsedOptionToken | null {
  const value = Number.parseInt(token, 10);

  if (!Number.isNaN(value)) {
    return { type: null, value };
  }

  const type: OptionType | null = token[0] === 's' ? 'skip' : token[0] === 'd' ? 'duplicate' : null;

  if (type === null) {
    return null;
  }

  const typedValue = Number.parseInt(token.slice(1), 10);

  if (Number.isNaN(typedValue)) {
    return null;
  }

  return { type, value: typedValue };
}

/**
 * Reads step and duplicate options from the tokens after a sequence start.
 *
 * Typed tokens such as `s5` and `d2` set their own option. Plain numbers fill
 * the remaining options in the order step, then duplicate.
 *
 * @param {readonly string[]} tokens Tokens after the start token, in the order written.
 *
 * @returns {ParsedOptions} The parsed options and the number of tokens consumed.
 */
export function parseOptions(tokens: readonly string[]): ParsedOptions {
  const typed = new Map<OptionType, number>();
  const untyped: number[] = [];

  for (let index = tokens.length - 1; index >= 0; index -= 1) {
    if (typed.size + untyped.length >= OPTION_TYPES.length) {
      break;
    }

    const parsed = parseOptionToken(tokens[index]);

    if (parsed === null) {
      break;
    }

    if (parsed.type !== null) {
      if (typed.has(parsed.type)) {
        break;
      }

      typed.set(parsed.type, parsed.value);
    } else {
      untyped.push(parsed.value);
    }
  }

  const remainingTypes = OPTION_TYPES.filter((type) => !typed.has(type));
  const remainingValues = untyped.reverse();

  remainingValues.forEach((value, index) => {
    typed.set(remainingTypes[index], value);
  });

  const options: SequenceOptions = { skip: 1, duplicate: 1 };

  for (const [type, value] of typed) {
    if (type === 'skip') {
      options.skip = value;
    } else {
      options.duplicate = value;
    }
  }

  return { options, consumed: typed.size };
}

/**
 * Creates a generator for numeric sequences with optional zero padding.
 *
 * @param {number} start First value to generate.
 * @param {number} digitCount Width to pad values to.
 * @param {SequenceOptions} options Step and duplicate settings.
 *
 * @returns {SequenceGenerator} A generator that returns the value at the given index.
 */
export function createNumericGenerator(start: number, digitCount: number, options: SequenceOptions): SequenceGenerator {
  return (index: number): string => {
    const value = start + Math.floor(index / options.duplicate) * options.skip;
    const text = value.toString();
    const padding = digitCount - text.length;

    if (padding <= 0) {
      return text;
    }

    if (value >= 0) {
      return '0'.repeat(padding) + text;
    }

    return `-${'0'.repeat(padding)}${(-value).toString()}`;
  };
}

/**
 * Creates a generator that walks a list and wraps around at either end.
 *
 * @param {readonly string[]} items Sequence list to walk.
 * @param {number} startIndex Index of the first value.
 * @param {SequenceOptions} options Step and duplicate settings.
 *
 * @returns {SequenceGenerator} A generator that returns the value at the given index.
 */
export function createListGenerator(
  items: readonly string[],
  startIndex: number,
  options: SequenceOptions
): SequenceGenerator {
  return (index: number): string => {
    const step = Math.floor(index / options.duplicate) * options.skip;
    const length = items.length;
    const normalized = (((startIndex + step) % length) + length) % length;

    return items[normalized];
  };
}

/**
 * Creates a sequence generator from a sequence expression.
 *
 * @param {string} expression User expression such as `5`, `June`, `r,g,b` or `3,d2,s5`.
 * @param {readonly (readonly string[])[]} customSequences Custom lists checked before built-in lists.
 *
 * @returns {SequenceGenerator | null} A generator for the expression, or null when it cannot be parsed.
 */
export function createGenerator(
  expression: string,
  customSequences: readonly (readonly string[])[]
): SequenceGenerator | null {
  const trimmed = expression.trim();

  if (trimmed.length === 0) {
    return null;
  }

  const tokens = trimmed.split(/[:, ]+/).filter((token) => token.length > 0);

  if (tokens.length === 0) {
    return null;
  }

  const { options, consumed } = parseOptions(tokens.slice(1));

  if (options.duplicate <= 0) {
    return null;
  }

  const remaining = consumed === 0 ? tokens : tokens.slice(0, -consumed);

  if (remaining.length >= 2) {
    return createListGenerator(remaining, 0, options);
  }

  const startToken = remaining[0];
  const startNumber = Number.parseInt(startToken, 10);

  if (!Number.isNaN(startNumber)) {
    return createNumericGenerator(startNumber, startToken.length, options);
  }

  const matched = findSequence(startToken, sequenceSearchOrder(customSequences));

  if (matched === null) {
    return null;
  }

  return createListGenerator(matched.items, matched.index, options);
}
