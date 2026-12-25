import { createGenerator } from './parser';
import { parseCustomSequences } from './sequences';

/** Prefix of the argument that carries custom sequence lists. */
const SEQUENCES_ARGUMENT_PREFIX = '--sequences=';

/** Example expressions shown when the user has not provided a sequence. */
const EXPRESSION_HINT = '1, x, June, r,g,b or 3,d2,s5';

/**
 * Runs the plugin generator and returns the generated sequence text.
 *
 * @param {readonly string[]} argv Mode, expression, count and sequences argument.
 * @param {string} stdinText Selected text, used as the expression in replace mode.
 *
 * @returns {string} Generated values separated by newlines.
 *
 * @throws {Error} When the arguments or sequence expression are invalid.
 */
export function runCli(argv: readonly string[], stdinText: string): string {
  const [mode = '', expression = '', countText = '', sequencesArgument = ''] = argv;

  if (mode !== 'insert' && mode !== 'replace') {
    throw new Error(`Unknown mode "${mode}".`);
  }

  const count = Number(countText.trim());

  if (!Number.isInteger(count) || count < 1) {
    throw new Error(`Count must be a positive whole number, got "${countText}".`);
  }

  const source = mode === 'replace' ? stdinText : expression;
  const trimmedExpression = source.trim();

  if (trimmedExpression.length === 0) {
    throw new Error(
      mode === 'replace'
        ? `Select the sequence expression to expand, such as ${EXPRESSION_HINT}.`
        : `Enter a sequence expression, such as ${EXPRESSION_HINT}.`
    );
  }

  const customSequences = sequencesArgument.startsWith(SEQUENCES_ARGUMENT_PREFIX)
    ? parseCustomSequences(sequencesArgument.slice(SEQUENCES_ARGUMENT_PREFIX.length))
    : [];
  const generator = createGenerator(trimmedExpression, customSequences);

  if (generator === null) {
    throw new Error(`Cannot build a sequence from "${trimmedExpression}".`);
  }

  return Array.from({ length: count }, (_, index) => generator(index)).join('\n');
}
