import { createGenerator, SequenceGenerator } from './parser';
import { parseCustomSequences } from './sequences';

/** Prefix of the argument that carries custom sequence lists. */
const SEQUENCES_ARGUMENT_PREFIX = '--sequences=';

/** Example expressions shown when the user has not provided a sequence. */
const EXPRESSION_HINT = '1, x, June, r,g,b or 3,d2,s5';

/**
 * Reads custom sequence lists from the sequences argument.
 *
 * @param {string} argument Argument that may carry the custom sequence setting.
 *
 * @returns {string[][]} Parsed custom lists, or an empty list when the argument is absent.
 */
function parseSequencesArgument(argument: string): string[][] {
  if (!argument.startsWith(SEQUENCES_ARGUMENT_PREFIX)) {
    return [];
  }

  return parseCustomSequences(argument.slice(SEQUENCES_ARGUMENT_PREFIX.length));
}

/**
 * Parses the count argument.
 *
 * @param {string} countText Raw count value.
 *
 * @returns {number} Positive whole number of values to generate.
 *
 * @throws {Error} When the count is not a positive whole number.
 */
function parseCount(countText: string): number {
  const count = Number(countText.trim());

  if (!Number.isInteger(count) || count < 1) {
    throw new Error(`Count must be a positive whole number, got "${countText}".`);
  }

  return count;
}

/**
 * Parses a one-based line or column position.
 *
 * @param {string} text Raw position value.
 * @param {string} name Position name shown in the error message.
 *
 * @returns {number} One-based position.
 *
 * @throws {Error} When the position is not a positive whole number.
 */
function parsePosition(text: string, name: string): number {
  const position = Number(text.trim());

  if (!Number.isInteger(position) || position < 1) {
    throw new Error(`${name} must be a positive whole number, got "${text}".`);
  }

  return position;
}

/**
 * Builds the generator for an expression, throwing when the expression is invalid.
 *
 * @param {string} expression Raw sequence expression.
 * @param {string} sequencesArgument Argument that may carry the custom sequence setting.
 *
 * @returns {SequenceGenerator} Generator for the expression.
 *
 * @throws {Error} When the expression is empty or cannot build a sequence.
 */
function buildGenerator(expression: string, sequencesArgument: string): SequenceGenerator {
  const trimmedExpression = expression.trim();

  if (trimmedExpression.length === 0) {
    throw new Error(`Enter a sequence expression, such as ${EXPRESSION_HINT}.`);
  }

  const generator = createGenerator(trimmedExpression, parseSequencesArgument(sequencesArgument));

  if (generator === null) {
    throw new Error(`Cannot build a sequence from "${trimmedExpression}".`);
  }

  return generator;
}

/**
 * Appends one generated value to the end of every selected line.
 *
 * @param {readonly string[]} args Expression, line range and sequences argument.
 * @param {string} documentText Full document text from standard input.
 *
 * @returns {string} Updated document text.
 *
 * @throws {Error} When the expression, line range or selection is invalid.
 */
function runLineEnds(args: readonly string[], documentText: string): string {
  const [expression = '', startLineText = '', endLineText = '', endColumnText = '', sequencesArgument = ''] = args;
  const generator = buildGenerator(expression, sequencesArgument);
  const startLine = parsePosition(startLineText, 'Start line');
  const endLine = parsePosition(endLineText, 'End line');
  const endColumn = parsePosition(endColumnText, 'End column');
  const lines = documentText.split('\n');
  const includedEndLine = endLine > startLine && endColumn === 1 ? endLine - 1 : endLine;
  const lastLine = Math.min(includedEndLine, lines.length);

  if (lastLine < startLine) {
    throw new Error(`The selection is outside the document, which has ${lines.length} lines.`);
  }

  const updatedLines = [...lines];

  for (let lineIndex = startLine - 1; lineIndex < lastLine; lineIndex += 1) {
    const value = generator(lineIndex - (startLine - 1));
    const line = updatedLines[lineIndex];
    updatedLines[lineIndex] = line.endsWith('\r') ? `${line.slice(0, -1)}${value}\r` : `${line}${value}`;
  }

  return updatedLines.join('\n');
}

/**
 * Runs the plugin generator and returns the generated sequence text.
 *
 * @param {readonly string[]} argv Mode, expression, count and sequences argument.
 * @param {string} stdinText Selected text for replace mode, or the document for line ends.
 *
 * @returns {string} Generated values separated by newlines.
 *
 * @throws {Error} When the arguments or sequence expression are invalid.
 */
export function runCli(argv: readonly string[], stdinText: string): string {
  const [mode = '', ...args] = argv;

  if (mode === 'line-ends') {
    return runLineEnds(args, stdinText);
  }

  if (mode !== 'insert' && mode !== 'replace') {
    throw new Error(`Unknown mode "${mode}".`);
  }

  const [expression = '', countText = '', sequencesArgument = ''] = args;
  const count = parseCount(countText);
  const source = mode === 'replace' ? stdinText : expression;
  const trimmedExpression = source.trim();

  if (trimmedExpression.length === 0) {
    throw new Error(
      mode === 'replace'
        ? `Select the sequence expression to expand, such as ${EXPRESSION_HINT}.`
        : `Enter a sequence expression, such as ${EXPRESSION_HINT}.`
    );
  }

  const generator = createGenerator(trimmedExpression, parseSequencesArgument(sequencesArgument));

  if (generator === null) {
    throw new Error(`Cannot build a sequence from "${trimmedExpression}".`);
  }

  return Array.from({ length: count }, (_, index) => generator(index)).join('\n');
}
