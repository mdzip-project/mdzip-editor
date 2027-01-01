import type { MdzipMarkdownRenderExtension, MdzipRenderHandle } from './rendering.js';
import { sanitizeMdzipHtml } from './rendering.js';
import { MATH_CLASS, MATH_GLUE_CLASS, MATH_SELECTOR, MATH_SOURCE_ATTRIBUTE, MATH_WIDE_CLASS } from './math-source.js';

/** The part of KaTeX the extension uses. */
export interface MdzipKatexApi {
  renderToString(tex: string, options?: Record<string, unknown>): string;
}

/** What {@link MdzipMathOptions.loadMath} supplies: `@mdzip/editor/math-library`'s exports, or the like. */
export interface MdzipMathLibrary {
  katex: MdzipKatexApi;
  /**
   * KaTeX's style sheet, added to the page in a `<style>` element. Leave it
   * out when the page already has KaTeX's own.
   */
  css?: string;
}

export interface MdzipMathOptions {
  /**
   * Supplies KaTeX and its style sheet instead of the built-in lazy
   * `import('./math-library.js')`, for a host that can't load a module chunk
   * on demand. Called once, when a document first has a formula (again if it
   * failed). Nothing is ever fetched from another site.
   */
  loadMath?: () => Promise<MdzipMathLibrary>;
  /** Commands available in every formula, e.g. `{ '\\RR': '\\mathbb{R}' }`. */
  macros?: Readonly<Record<string, string>>;
}

// Limits for formulas from untrusted documents.
/** Longest formula, in characters. */
const MAX_TEX_LENGTH = 10_000;
/** Largest size a formula can ask for (`\rule`, `\kern`, ...), in em. */
const MAX_SIZE_EM = 50;
/** Most macro expansions in one formula (KaTeX's own default). */
const MAX_EXPANSIONS = 1000;
/**
 * A formula that defines its own macros can grow by their length at each
 * expansion, so its expansions times its length is limited too.
 */
const MAX_EXPANDED_LENGTH = 200_000;
const DEFINES_MACROS = /\\(?:[gex]?def|let|futurelet|global|long|(?:re)?newcommand|providecommand)(?![a-zA-Z])/;

// KaTeX's output needs all of these; a document's own markup gets none of
// them, since formulas go in after the document is sanitized.
const KATEX_SANITIZE = { allowSvg: true, allowMathMl: true, unforbidAttr: ['style'] } as const;

const STYLE_ATTRIBUTE = 'data-mdzip-math-styles';
/** Room for the punctuation glued to an over-wide formula, in its em. */
const GLUE_ROOM_EM = 2.5;
const LAYOUT_CSS = `
.${MATH_GLUE_CLASS} { white-space: nowrap; }
.${MATH_GLUE_CLASS} .mdzip-math-break { white-space: normal; }
.${MATH_GLUE_CLASS} .mdzip-math-break::before { content: "\\200b"; }
.${MATH_GLUE_CLASS} .mdzip-math-break > wbr { display: none; }
@supports (-moz-appearance: none) {
  .${MATH_GLUE_CLASS} > .mdzip-math { white-space: normal; }
  .${MATH_GLUE_CLASS} .mdzip-math-part { white-space: nowrap; }
  .${MATH_GLUE_CLASS} .mdzip-math-break::before { content: none; }
  .${MATH_GLUE_CLASS} .mdzip-math-break > wbr { display: inline; }
}
.${MATH_WIDE_CLASS} { display: inline-block; max-width: 100%; vertical-align: middle; overflow-x: auto; overflow-y: hidden; }
.${MATH_GLUE_CLASS} > .${MATH_WIDE_CLASS} { max-width: calc(100% - ${GLUE_ROOM_EM}em); }
.mdzip-math, .mdzip-math * { box-sizing: content-box; }
.mdzip-math-display { display: block; margin: 0.7em 0; padding: 0.3em 0; overflow-x: auto; overflow-y: hidden; }
.mdzip-math-display > .katex-display { margin: 0; }
@media print {
  .mdzip-math-display { overflow: visible; break-inside: avoid; }
  .${MATH_WIDE_CLASS} { overflow: visible; }
}
`;

// What the renderer makes of a formula (see MdzipSyntaxOptions.math) and of a
// ```math fence. Matched in the sanitized HTML as text, not by parsing it
// again: there, `<` and `"` can't appear inside an attribute or text as such.
const BLOCK = /<pre((?: data-mdzip-block="\d+")?)><code class="language-math(?: math-display)?">([^<]*)<\/code><\/pre>/g;
const SPAN = /<code class="language-math math-(inline|display)">([^<]*)<\/code>/g;
// An inline formula with the punctuation touching it. Browsers allow a line
// break on either side of a drawn formula, which would leave a full stop
// alone on the next line, and a word joiner doesn't prevent it. So the glued
// run doesn't break at all, except at the marks put between KaTeX's parts (at
// its operators), where a formula breaks otherwise. Engines disagree on what
// breaks inside unbreakable text: Chromium and WebKit take a zero-width space
// from a style sheet, Firefox only a `<wbr>` between unbreakable parts (hence
// the @supports). Check all three, with a long formula, after changing this.
const GLUED = /([([{"'\u2018\u201c\u00ab]{0,3})<code class="language-math math-inline">([^<]*)<\/code>([)\]}"'\u2019\u201d\u00bb.,;:!?\u2026%-]{0,3})/g;

function decode(text: string): string {
  return text
    .replace(/&nbsp;/g, '\u00a0')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&');
}

function encode(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function errorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  // KaTeX underlines the bad part with combining characters.
  return message.replace(/^KaTeX parse error:\s*/, '').replace(/\u0332/g, '');
}

/** Wraps each of an inline formula's unbreakable parts, with a mark between them where a line may break. */
function markBreaks(drawn: string): string {
  let parts = 0;
  const marked = drawn.replace(/<span class="(?:katex-)?base">/g, (part) =>
    `${(parts += 1) > 1 ? '</span><span class="mdzip-math-break"><wbr></span>' : ''}<span class="mdzip-math-part">${part}`);
  // The last part ends where .katex-html, .katex and .mdzip-math do.
  return parts ? marked.replace(/(?:<\/span>){3}$/, '</span>$&') : drawn;
}

function renderFormula(katex: MdzipKatexApi, tex: string, display: boolean, macros: MdzipMathOptions['macros']): string {
  if (tex.length > MAX_TEX_LENGTH) {
    throw new Error(`the formula is longer than ${MAX_TEX_LENGTH} characters`);
  }
  const html = katex.renderToString(tex, {
    displayMode: display,
    throwOnError: true,
    // Only for people writing for LaTeX itself; it logs to the console.
    strict: 'ignore',
    // No links, images, or HTML attributes from a formula.
    trust: false,
    maxSize: MAX_SIZE_EM,
    maxExpand: DEFINES_MACROS.test(tex)
      ? Math.min(MAX_EXPANSIONS, Math.floor(MAX_EXPANDED_LENGTH / tex.length))
      : MAX_EXPANSIONS,
    // A copy: \gdef in one formula must not change the next.
    macros: { ...macros }
  });
  // The TeX is in our own attribute; the sanitizer would turn this copy into text.
  return sanitizeMdzipHtml(html.replace(/<annotation\b[^>]*>[^<]*<\/annotation>/g, ''), [KATEX_SANITIZE]);
}

/** The element whose width a formula's line has: its nearest ancestor that isn't inline. */
function lineBox(formula: Element, view: Window): Element | null {
  let element = formula.parentElement;
  while (element && /^(?:inline|contents)/.test(view.getComputedStyle(element).display)) {
    element = element.parentElement;
  }
  return element;
}

/**
 * Makes each inline formula with an unbreakable part wider than the text
 * column scroll by itself, so it doesn't widen the page. Only those: a scroll
 * area doesn't sit on the text's baseline. Checks again when the column's
 * size changes. A table scrolls as a whole already, so its cells are left out.
 */
function watchWideFormulas(container: HTMLElement): MdzipRenderHandle | undefined {
  const view = container.ownerDocument.defaultView;
  const boxes = new Map<Element, HTMLElement[]>();
  if (!view?.ResizeObserver) {
    return undefined;
  }
  for (const formula of Array.from(container.querySelectorAll<HTMLElement>(`${MATH_SELECTOR}:not(.${MATH_CLASS}-display)`))) {
    const box = formula.closest('table') ? null : lineBox(formula, view);
    if (!box) {
      continue;
    }
    const formulas = boxes.get(box);
    if (formulas) {
      formulas.push(formula);
    } else {
      boxes.set(box, [formula]);
    }
  }
  if (boxes.size === 0) {
    return undefined;
  }

  const changed = new Set<Element>();
  let frame = 0;
  const update = (): void => {
    frame = 0;
    const wide = new Map<HTMLElement, boolean>();
    // All reads, then all writes.
    for (const box of changed) {
      const style = view.getComputedStyle(box);
      const room = box.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
      for (const formula of room > 0 ? boxes.get(box) ?? [] : []) {
        const glued = formula.parentElement?.classList.contains(MATH_GLUE_CLASS);
        const limit = room - (glued ? GLUE_ROOM_EM * (parseFloat(view.getComputedStyle(formula).fontSize) || 16) : 0);
        // KaTeX's unbreakable parts (`.base` before 0.18). They keep their
        // width inside a scroll area, so this doesn't flip back and forth.
        const parts = Array.from(formula.querySelectorAll<HTMLElement>('.katex-html .katex-base, .katex-html .base'));
        wide.set(formula, parts.some((part) => part.offsetWidth > Math.ceil(limit)));
      }
    }
    changed.clear();
    wide.forEach((isWide, formula) => formula.classList.toggle(MATH_WIDE_CLASS, isWide));
  };
  const check = (targets: Iterable<Element>): void => {
    for (const target of targets) {
      changed.add(target);
    }
    // Not in the observer's own callback: changing a box there is reported as an error.
    frame ||= view.requestAnimationFrame(update);
  };
  const observer = new view.ResizeObserver((entries) => check(entries.map((entry) => entry.target)));
  boxes.forEach((_formulas, box) => observer.observe(box));
  // A font that arrives later can change a formula's width but not its box's size.
  const fonts = container.ownerDocument.fonts;
  const onFonts = (): void => check(boxes.keys());
  fonts?.addEventListener('loadingdone', onFonts);
  return {
    destroy() {
      observer.disconnect();
      fonts?.removeEventListener('loadingdone', onFonts);
      view.cancelAnimationFrame(frame);
    }
  };
}

/**
 * The style sheet formulas on this page use, KaTeX's fonts included; empty
 * when no formula has been shown yet. Add it to a page made from the
 * preview's HTML, such as a print or PDF document.
 */
export function getMdzipMathStyles(doc: Document = document): string {
  return doc.querySelector(`style[${STYLE_ATTRIBUTE}]`)?.textContent ?? '';
}

/**
 * A markdown render extension that draws LaTeX formulas with KaTeX: `$x$` and
 * `$$x$$` in text, `$$` blocks, and fenced ` ```math ` blocks. Dollar signs
 * that aren't around a formula stay text.
 *
 * A separate entrypoint (`@mdzip/editor/math`): KaTeX and its fonts are
 * loaded the first time a document has a formula. Pass the returned extension
 * in the view's `markdownExtensions`.
 *
 * A formula KaTeX can't read shows as its source with the reason, and so does
 * every formula when KaTeX can't be loaded.
 */
export function mdzipMathExtension(options: MdzipMathOptions = {}): MdzipMarkdownRenderExtension {
  const load = options.loadMath ?? ((): Promise<MdzipMathLibrary> => import('./math-library.js'));
  let library: MdzipMathLibrary | null = null;
  let loading: Promise<MdzipMathLibrary> | null = null;

  function loadLibrary(): Promise<MdzipMathLibrary> {
    loading ??= load().then(
      (loaded) => (library = loaded),
      (error) => {
        loading = null;
        throw error;
      }
    );
    return loading;
  }

  function draw(html: string, katex: MdzipKatexApi | null, loadError?: unknown): string {
    const formula = (escaped: string, display: boolean, tag: 'div' | 'span', attributes = ''): string => {
      const tex = decode(escaped).trim();
      try {
        if (!katex) {
          throw loadError;
        }
        const classes = display ? `${MATH_CLASS} ${MATH_CLASS}-display` : MATH_CLASS;
        return `<${tag}${attributes} class="${classes}" ${MATH_SOURCE_ATTRIBUTE}="${encode(tex)}">`
          + `${renderFormula(katex, tex, display, options.macros)}</${tag}>`;
      } catch (error) {
        const message = encode(`Math error: ${errorText(error)}`);
        return tag === 'div'
          ? `<div${attributes} class="mdzip-math-error"><code>${encode(tex)}</code><small>${message}</small></div>`
          : `<code class="mdzip-math-error" title="${message}">${encode(display ? `$$${tex}$$` : `$${tex}$`)}</code>`;
      }
    };
    return html
      .replace(BLOCK, (_match, attributes: string, tex: string) => formula(tex, true, 'div', attributes))
      .replace(GLUED, (match, before: string, tex: string, after: string) => {
        if (!before && !after) {
          return match;
        }
        const drawn = formula(tex, false, 'span');
        // A formula that ends a line itself has markup between its parts that must stay as it is.
        return /class="[^"]*\b(?:katex-)?newline\b/.test(drawn)
          ? before + drawn + after
          : `<span class="${MATH_GLUE_CLASS}">${before}${markBreaks(drawn)}${after}</span>`;
      })
      .replace(SPAN, (_match, kind: string, tex: string) => formula(tex, kind === 'display', 'span'));
  }

  return {
    name: 'math',
    syntax: { math: true },
    finishHtml(html, context) {
      if (!html.includes('language-math')) {
        return html;
      }
      // Synchronous once KaTeX is loaded, so an edit redraws without a gap.
      if (library) {
        return draw(html, library.katex);
      }
      return loadLibrary().then(
        (loaded) => (context.signal.aborted ? html : draw(html, loaded.katex)),
        (error) => {
          console.warn("MDZip math: couldn't load KaTeX; showing formulas as text.", error);
          return draw(html, null, new Error("the math library couldn't be loaded"));
        }
      );
    },
    mount(container) {
      const doc = container.ownerDocument;
      if (library?.css && container.querySelector(MATH_SELECTOR) && !doc.querySelector(`style[${STYLE_ATTRIBUTE}]`)) {
        const style = doc.createElement('style');
        style.setAttribute(STYLE_ATTRIBUTE, '');
        style.textContent = library.css + LAYOUT_CSS;
        (doc.head ?? doc.documentElement).appendChild(style);
      }
      return watchWideFormulas(container);
    },
    // Formulas take the text's color.
    updateColorScheme() {}
  };
}
