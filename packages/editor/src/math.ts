import type { MdzipMarkdownRenderExtension } from './rendering.js';
import { sanitizeMdzipHtml } from './rendering.js';
import { MATH_CLASS, MATH_SELECTOR, MATH_SOURCE_ATTRIBUTE } from './math-source.js';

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
const LAYOUT_CSS = `
.mdzip-math, .mdzip-math * { box-sizing: content-box; }
.mdzip-math-display { display: block; margin: 0.7em 0; padding: 0.3em 0; overflow-x: auto; overflow-y: hidden; }
.mdzip-math-display > .katex-display { margin: 0; }
@media print { .mdzip-math-display { overflow: visible; break-inside: avoid; } }
`;

// What the renderer makes of a formula (see MdzipSyntaxOptions.math) and of a
// ```math fence. Matched in the sanitized HTML as text, not by parsing it
// again: there, `<` and `"` can't appear inside an attribute or text as such.
const BLOCK = /<pre((?: data-mdzip-block="\d+")?)><code class="language-math(?: math-display)?">([^<]*)<\/code><\/pre>/g;
const SPAN = /<code class="language-math math-(inline|display)">([^<]*)<\/code>/g;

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
    },
    // Formulas take the text's color.
    updateColorScheme() {}
  };
}
