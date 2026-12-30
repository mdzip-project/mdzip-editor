import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';

// Same bootstrap as preview-copy-source.test.mjs.
const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { pretendToBeVisual: true });
const { window } = dom;
window.matchMedia = (query) => ({
  matches: false, media: query, onchange: null,
  addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; }
});
window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
globalThis.window = window;
globalThis.Window = window.Window;
globalThis.document = window.document;
globalThis.HTMLElement = window.HTMLElement;
globalThis.Node = window.Node;
globalThis.MutationObserver = window.MutationObserver;
globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
globalThis.URL.createObjectURL = () => 'blob:test';
globalThis.URL.revokeObjectURL = () => {};

const { MdzipRenderingService, MdzipWorkspaceView, collectMdzipOutlineHeadings, defaultSafeMarkdownRenderer } =
  await import('../dist/index.js');
const { collectFindText } = await import('../dist/preview-find.js');
const { getMdzipMathStyles, mdzipMathExtension } = await import('../dist/math.js');
const library = await import('../dist/math-library.js');

const context = () => ({
  currentPath: 'index.md', sourceFormat: 'mdz', colorScheme: 'light', mode: 'editable', manifest: null,
  signal: new AbortController().signal
});
const service = (options) => new MdzipRenderingService(defaultSafeMarkdownRenderer, [mdzipMathExtension(options)]);
const render = async (markdown, options) => service(options).renderMarkdown(markdown, context());
const parse = (html) => {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
};
async function extensionWithLibrary() {
  const extension = mdzipMathExtension();
  await extension.finishHtml('<code class="language-math math-inline">x</code>', context());
  return extension;
}
async function waitFor(assertion) {
  for (let i = 0; ; i += 1) {
    try {
      return assertion();
    } catch (error) {
      if (i >= 300) throw error;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
}

test('draws inline, $$ and ```math formulas with the bundled KaTeX', async () => {
  const root = parse(await render('A $x^2$.\n\n$$\n\\frac{a}{b}\n$$\n\n```math\n\\sqrt{2}\n```\n'));
  const formulas = [...root.querySelectorAll('.mdzip-math')];
  assert.deepEqual(formulas.map((el) => [el.tagName, el.classList.contains('mdzip-math-display'), el.dataset.mdzipMath]), [
    ['SPAN', false, 'x^2'], ['DIV', true, '\\frac{a}{b}'], ['DIV', true, '\\sqrt{2}']
  ]);
  for (const formula of formulas) {
    assert.ok(formula.querySelector('.katex-html [style]'), 'the layout styles survive');
    assert.ok(formula.querySelector('.katex-mathml math'), 'with MathML for screen readers');
    assert.equal(formula.querySelector('annotation'), null);
  }
  assert.ok(root.querySelector('svg path'), 'the root sign');
  assert.equal(root.querySelector('code'), null);
});

test('sanitizing keeps all of what KaTeX drew', async () => {
  const tex = '\\underbrace{\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}}_{\\boxed{\\mathbb{R}}} \\cancel{x} \\color{red}y \\rule{1em}{2em}';
  const root = parse(await render(`$$${tex}$$`));
  const own = parse(library.katex.renderToString(tex, { displayMode: true }));
  assert.equal(root.querySelector('.katex-html').outerHTML, own.querySelector('.katex-html').outerHTML);
});

test('a document without a formula never loads KaTeX and renders synchronously', () => {
  let loads = 0;
  const rendering = service({ loadMath: async () => { loads += 1; return library; } });
  const html = rendering.renderMarkdown('Costs $5 and $10. `$HOME`\n\n```js\n1\n```\n', context());
  assert.equal(typeof html, 'string');
  assert.equal(loads, 0);
});

test('KaTeX is loaded once, and later renders are synchronous', async () => {
  let loads = 0;
  const rendering = service({ loadMath: async () => { loads += 1; return library; } });
  await Promise.all([rendering.renderMarkdown('$a$', context()), rendering.renderMarkdown('$b$', context())]);
  assert.equal(typeof rendering.renderMarkdown('$c$', context()), 'string');
  assert.equal(loads, 1);
});

test('bad TeX shows its source and the reason; the rest of the document is fine', async () => {
  const root = parse(await render('Bad $\\nope{x}$ here.\n\n$$\n\\frac{a\n$$\n\nGood $x$.\n'));
  const [span, block] = root.querySelectorAll('.mdzip-math-error');
  assert.equal(span.textContent, '$\\nope{x}$');
  assert.match(span.title, /^Math error: Undefined control sequence: \\nope/);
  assert.equal(block.querySelector('code').textContent, '\\frac{a');
  assert.match(block.querySelector('small').textContent, /^Math error: /);
  assert.equal(root.querySelectorAll('.mdzip-math').length, 1);
});

test('when KaTeX cannot be loaded, formulas show as text, and the next render tries again', async () => {
  let fail = true;
  const rendering = service({ loadMath: async () => { if (fail) throw new Error('offline'); return library; } });
  const warn = console.warn;
  console.warn = () => {};
  try {
    const root = parse(await rendering.renderMarkdown('$x$', context()));
    assert.equal(root.querySelector('.mdzip-math-error').textContent, '$x$');
  } finally {
    console.warn = warn;
  }
  fail = false;
  assert.match(await rendering.renderMarkdown('$x$', context()), /class="mdzip-math"/);
});

test('a formula cannot add links, images or attributes, and is limited in size and expansion', async () => {
  const root = parse(await render([
    '$\\href{javascript:alert(1)}{x}$', '$\\includegraphics{https://example.com/a.png}$',
    '$\\htmlStyle{position:fixed}{x}$', '$\\text{<img src=x onerror=alert(1)>}$'
  ].join('\n\n')));
  assert.equal(root.querySelector('a, img, [onerror], [href], [src]'), null);
  assert.doesNotMatch(root.innerHTML, /style="[^"]*position:\s*fixed/);

  const wide = parse(await render('$\\rule{9999em}{1em}$'));
  assert.doesNotMatch(wide.querySelector('.katex-html').outerHTML, /9999em/);
  for (const bomb of [
    '\\def\\a{\\a\\a}\\a', `\\def\\a{${'x'.repeat(4000)}}${'\\a'.repeat(1000)}`, 'x+'.repeat(6000), '\\sqrt{'.repeat(1500) + '}'.repeat(1500)
  ]) {
    assert.match(await render(`$$\n${bomb}\n$$`), /mdzip-math-error/, bomb.slice(0, 20));
  }
});

test("the document's own markup is sanitized as strictly as without the extension", async () => {
  const hostile = '<p style="position:fixed">a</p><svg><path d="M0 0"></path></svg><math><mi>x</mi></math>\n\n'
    + '<span title="<code class=&quot;language-math math-inline&quot;>x</code>">t</span>\n';
  const plain = await new MdzipRenderingService(defaultSafeMarkdownRenderer).renderMarkdown(hostile, context());
  assert.equal(await render(hostile), plain);
});

test('macros: host macros apply everywhere, a document\'s \\gdef only to its own formula', async () => {
  const html = await render('$\\RR$ $\\gdef\\foo{y}\\foo$ $\\foo$', { macros: { '\\RR': '\\mathbb{R}' } });
  assert.equal(parse(html).querySelectorAll('.mdzip-math').length, 2);
  assert.match(parse(html).querySelector('.mdzip-math-error').title, /\\foo/);
});

test('the style sheet embeds its fonts and refers to nothing else', () => {
  const urls = [...library.css.matchAll(/url\(([^)]{0,30})/g)].map((match) => match[1]);
  assert.ok(urls.length >= 20);
  assert.ok(urls.every((url) => url.startsWith('data:font/woff2;base64,')));
});

test('punctuation touching an inline formula is kept on its line, and is still ordinary text', async () => {
  const root = parse(await render('Is it ($x$), "$y$", $z$ or $`a_1 * b_1`$? See $$w$$.'));
  const glued = [...root.querySelectorAll('.mdzip-math-glue')];
  const around = glued.map((glue) => {
    assert.equal(glue.querySelectorAll('.mdzip-math').length, 1);
    return [...glue.childNodes].map((node) => (node.nodeType === 3 ? node.data : '#')).join('');
  });
  assert.deepEqual(around, ['(#),', '"#",', '#?'], 'not the formula with spaces around it, nor the display one');
  // Nothing in the run breaks but the formula's own operators.
  assert.deepEqual(glued.map((glue) => glue.querySelectorAll('.katex-html > .mdzip-math-break').length), [0, 0, 1]);
  assert.deepEqual([...glued[2].querySelector('.katex-html').children].map((el) => el.className),
    ['mdzip-math-part', 'mdzip-math-break', 'mdzip-math-part']);
  assert.equal(parse(await render('$a \\\\ b$.')).querySelector('.mdzip-math-glue'), null, 'a formula with its own line breaks');
  assert.ok(parse(await render('$\\begin{pmatrix} a \\\\ b \\end{pmatrix}$.')).querySelector('.mdzip-math-glue'), 'a matrix');
  assert.match(collectFindText(root).text, /^Is it \(x\), "y", z or a1.b1\? See /);
});

test('only an inline formula wider than its column gets its own scroll area, and follows the width', async () => {
  const container = document.createElement('div');
  container.innerHTML = '<div style="display:contents">'
    + await render('Wide ($\\rule{50em}{1em}$). Small $x$.\n\n| a |\n|---|\n| $\\rule{50em}{1em}$ |\n') + '</div>';
  document.body.appendChild(container);
  const paragraph = container.querySelector('p');
  let column = 400;
  Object.defineProperty(paragraph, 'clientWidth', { get: () => column });
  for (const part of container.querySelectorAll('.katex-base')) {
    const width = part.querySelector('.katex-rule') ? 800 : 10;
    Object.defineProperty(part, 'offsetWidth', { get: () => width });
  }
  const observed = [];
  let notify;
  window.ResizeObserver = class {
    constructor(callback) { notify = () => callback(observed.map((target) => ({ target }))); }
    observe(target) { observed.push(target); }
    disconnect() { observed.length = 0; }
  };
  try {
    const handle = await extensionWithLibrary().then((extension) => extension.mount(container, context()));
    assert.deepEqual(observed, [paragraph], 'not the table cell: the table scrolls');
    const wide = () => [...container.querySelectorAll('.mdzip-math-wide')].map((el) => el.dataset.mdzipMath);
    notify();
    await waitFor(() => assert.deepEqual(wide(), ['\\rule{50em}{1em}']));
    column = 1000;
    notify();
    await waitFor(() => assert.deepEqual(wide(), []));
    handle.destroy();
    assert.equal(observed.length, 0);
  } finally {
    delete window.ResizeObserver;
    container.remove();
  }
});

test('find sees a formula once, as drawn', async () => {
  const root = parse(await render('Area $x+y$ end'));
  assert.equal(collectFindText(root).text.replace(/[\s\0]+/g, ' ').trim(), 'Area x+y end');
});

test('the outline shows TeX, not MathML and glyphs run together', async () => {
  const root = parse(await render('## Energy $E=mc^2$'));
  assert.deepEqual(collectMdzipOutlineHeadings(root).map(({ id, text }) => [id, text]), [['user-content-energy-emc2', 'Energy E=mc^2']]);
});

test('in the view: styles added once, block marks kept, copies carry the TeX', async () => {
  const written = [];
  Object.defineProperty(window.navigator, 'clipboard', {
    value: { writeText: async (text) => { written.push(text); } }, configurable: true
  });
  document.querySelector('style[data-mdzip-math-styles]')?.remove();
  assert.equal(getMdzipMathStyles(), '');
  const container = document.createElement('div');
  document.body.appendChild(container);
  const view = new MdzipWorkspaceView(container, {
    controls: 'standalone-editor', initialLayout: 'split', initialColorScheme: 'light',
    markdownExtensions: [mdzipMathExtension()]
  });
  try {
    await view.open(new TextEncoder().encode('# Sum $a_1$\n\nText $x^2$ end ($z$).\n\n$$\ny\n$$\n'), { mode: 'editable', fileName: 'n.md' });
    const content = container.querySelector('[data-ref="preview-content"]');
    await waitFor(() => assert.equal(content.querySelectorAll('.mdzip-math').length, 4));
    assert.equal(document.querySelectorAll('style[data-mdzip-math-styles]').length, 1);
    assert.ok(getMdzipMathStyles().includes('KaTeX_Main'));
    assert.ok(content.querySelector('.mdzip-math-display').hasAttribute('data-mdzip-block'), 'scroll sync can find the block');

    const formula = content.querySelector('p .mdzip-math');
    view.setColorScheme?.('dark');
    assert.ok(formula.isConnected, 'a color scheme change keeps the preview');

    const pane = container.querySelector('[data-ref="preview-pane"]');
    const menu = container.querySelector('[data-ref="nav-menu"]');
    const copy = async (action) => {
      const count = written.length;
      pane.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      menu.querySelector(`[data-menu-action="${action}"]`).dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      await waitFor(() => assert.equal(written.length, count + 1));
      return written.at(-1);
    };
    const html = await copy('preview-copy-html');
    assert.match(html, /Text <span class="mdzip-math">\$x\^2\$<\/span> end \(<span class="mdzip-math">\$z\$<\/span>\)\./);
    assert.match(html, /<div class="mdzip-math mdzip-math-display">\$\$y\$\$<\/div>/);
    assert.doesNotMatch(html, /katex/);

    // Part of a formula selected: the whole formula is copied.
    const range = document.createRange();
    range.setStart(content.querySelector('p').firstChild, 0);
    range.setEnd(formula.querySelector('.katex-html .mord'), 0);
    const selected = view.previewSelectionContent(range);
    assert.equal(selected.text, 'Text $x^2$');
    assert.doesNotMatch(selected.html, /katex/);
  } finally {
    view.destroy();
    container.remove();
  }
});
