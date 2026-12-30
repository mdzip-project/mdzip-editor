// Where formulas are in Markdown: `$x$`, `$`x`$`, `$$x$$` and `$$` blocks.
// Only finds them; drawing them is up to the page (the editor's math
// extension uses KaTeX). Prices, shell variables and other dollar signs stay
// text, by rules close to GitHub's and Pandoc's.

/** An inline formula at the start of a string. */
export interface MathSpan {
  /** The whole match, dollar signs included. */
  raw: string;
  tex: string;
  display: boolean;
}

// A backslash takes the next character with it, so `\$` doesn't close a formula.
const DISPLAY_SPAN = /^\$\$((?:\\[\s\S]|[^\\$])+)\$\$(?!\$)/;
const CODE_SPAN = /^\$`([^`]+)`\$(?![\p{L}\p{N}_$])/u;
const INLINE_SPAN = /^\$(?![\s$`])((?:\\[\s\S]|[^\\$`])+)\$(?![\p{L}\p{N}_$])/u;
/** Characters a formula tends to have and prose between two prices doesn't. */
const LOOKS_LIKE_MATH = /[\\^_={}+*/<>|]/;
/** "5 (or 5" from "$5 (or 5$)": an amount, then words. */
const LOOKS_LIKE_PRICE = /^\d[\d.,]*\s.*\p{L}{2}/su;
/** What can't come right before a formula: `US$5`, `x$`, `\$`. */
const BLOCKS_OPENING = /[\p{L}\p{N}_$\\]$/u;

/**
 * The formula `source` starts with, or null. `before` gives the last
 * characters in front of it; it's only called when the rest matches, since
 * reading the end of a long text built up in pieces is slow. The closing dollar sign has to be the
 * next one, follow a non-space, and not be followed by a letter or digit, so
 * "costs $5 and $10" and "$HOME/$USER" have none.
 */
export function matchMathSpan(source: string, before: () => string): MathSpan | null {
  const span = source[0] === '$' ? matchSpan(source) : null;
  return span && !BLOCKS_OPENING.test(before()) ? span : null;
}

function matchSpan(source: string): MathSpan | null {
  const display = DISPLAY_SPAN.exec(source);
  if (display) {
    const tex = display[1]!;
    const tight = !/^\s|\s$/.test(tex);
    // "from $$ to $$" (price ranges) is not a formula.
    return tex.trim() && (tight || LOOKS_LIKE_MATH.test(tex))
      ? { raw: display[0], tex: tex.trim(), display: true }
      : null;
  }
  const code = CODE_SPAN.exec(source);
  if (code) {
    return { raw: code[0], tex: code[1]!.trim(), display: false };
  }
  const inline = INLINE_SPAN.exec(source);
  // A space before the closing sign, unless it's TeX's own `\ `.
  const tex = inline?.[1] ?? '';
  if (!inline || /(?:^|[^\\])\s$/.test(tex) || (LOOKS_LIKE_PRICE.test(tex) && !LOOKS_LIKE_MATH.test(tex))) {
    return null;
  }
  return { raw: inline[0], tex, display: false };
}

/**
 * `source` with every formula replaced by letters, same length: marked uses
 * it to pair up `*` and `_`, so those inside a formula aren't emphasis.
 */
export function maskMathSpans(source: string): string {
  let result = '';
  let at = 0;
  for (let dollar = source.indexOf('$'); dollar >= 0; dollar = source.indexOf('$', at)) {
    const span = matchMathSpan(source.slice(dollar), () => source.slice(Math.max(0, dollar - 2), dollar));
    const end = dollar + (span ? span.raw.length : 1);
    result += source.slice(at, dollar) + (span ? 'a'.repeat(span.raw.length) : '$');
    at = end;
  }
  return result + source.slice(at);
}

// No blank line inside, so one stray `$$` can't take the paragraphs after it.
const MATH_BLOCK = /^ {0,3}\$\$(?!\$)((?:(?!\n[ \t]*\n)(?:\\[\s\S]|\$(?!\$)|[^\\$]))+)\$\$[ \t]*(?:\n|$)/;

/** The `$$` block (on lines of its own) that `source` starts with, or null. */
export function matchMathBlock(source: string): { raw: string; tex: string } | null {
  const match = MATH_BLOCK.exec(source);
  const tex = match?.[1]!.trim();
  return match && tex ? { raw: match[0], tex } : null;
}

/** How far into a paragraph to look for a `$$` block interrupting it. */
const MAX_LOOKAHEAD = 20_000;

/**
 * Where in the paragraph at the start of `source` a `$$` block interrupts it,
 * or undefined. Looks no further than the next blank line: this runs for
 * every paragraph, so searching the whole document would be quadratic.
 */
export function findMathBlockStart(source: string): number | undefined {
  if (!source.slice(0, MAX_LOOKAHEAD).includes('$$')) {
    return undefined;
  }
  let lineEnd = source.indexOf('\n');
  while (lineEnd >= 0 && lineEnd < MAX_LOOKAHEAD) {
    const next = lineEnd + 1;
    const nextEnd = source.indexOf('\n', next);
    const line = source.slice(next, nextEnd < 0 ? undefined : nextEnd);
    if (!line.trim()) {
      return undefined;
    }
    if (/^ {0,3}\$\$/.test(line) && matchMathBlock(source.slice(next))) {
      return next;
    }
    lineEnd = nextEnd;
  }
  return undefined;
}
