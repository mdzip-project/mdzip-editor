/**
 * A formula in the rendered preview is `.mdzip-math` with its TeX in an
 * attribute. Its own text is no use outside the page (MathML and drawn
 * glyphs, one after the other), so copies and the outline use the TeX.
 */

/** Class of a drawn formula; the display ones also have `mdzip-math-display`. */
export const MATH_CLASS = 'mdzip-math';
/** Holds a drawn formula's TeX, without dollar signs. */
export const MATH_SOURCE_ATTRIBUTE = 'data-mdzip-math';
/** A drawn formula; not one {@link replaceMathWithMarkdown} already replaced, whose text is right as it is. */
export const MATH_SELECTOR = `.${MATH_CLASS}[${MATH_SOURCE_ATTRIBUTE}]`;

/** A drawn formula as Markdown: `$x$`, or `$$x$$` for a display one. */
export function mathMarkdown(formula: Element): string {
  const tex = formula.getAttribute(MATH_SOURCE_ATTRIBUTE) ?? '';
  return formula.classList.contains(`${MATH_CLASS}-display`) ? `$$${tex}$$` : `$${tex}$`;
}

/** Replaces the drawn formulas under `root` with their Markdown, for HTML that leaves the page without KaTeX's style sheet. */
export function replaceMathWithMarkdown(root: ParentNode): void {
  for (const formula of Array.from(root.querySelectorAll(MATH_SELECTOR))) {
    const plain = formula.ownerDocument.createElement(formula.tagName);
    plain.className = formula.className;
    plain.textContent = mathMarkdown(formula);
    formula.replaceWith(plain);
  }
}

/** `element`'s text with each formula as its TeX, as `collectMdzipHeadings()` gives it. */
export function textWithMath(element: Element): string {
  if (!element.querySelector(MATH_SELECTOR)) {
    return element.textContent ?? '';
  }
  const copy = element.cloneNode(true) as Element;
  for (const formula of Array.from(copy.querySelectorAll(MATH_SELECTOR))) {
    formula.replaceWith(formula.getAttribute(MATH_SOURCE_ATTRIBUTE) ?? '');
  }
  return copy.textContent ?? '';
}
