import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectMdzipHeadings,
  parseMdzipTokens,
  renderMdzipMarkdown,
  tokenizeMdzipMarkdown
} from '../dist/index.js';

const render = (markdown) => renderMdzipMarkdown(markdown, { math: true, sanitize: false }).trim();
const inline = (tex) => `<code class="language-math math-inline">${tex}</code>`;
const display = (tex) => `<code class="language-math math-display">${tex}</code>`;

test('dollar signs are text unless math is asked for', () => {
  const html = renderMdzipMarkdown('$x$ and\n\n$$\ny\n$$', { sanitize: false });
  assert.doesNotMatch(html, /language-math/);
  assert.match(html, /<p>\$x\$ and<\/p>/);
});

test('prices, shell variables and stray dollar signs stay text', () => {
  for (const text of [
    'costs $5 and $10.', '$HOME/$USER and $PATH', 'US$5 or 5$ or $5', 'cost $5\nthen $6', '$5 (or 5$)',
    'from $$ to $$ or $$$', '$x$y', 'a$x$', '$ x $', '$x $', 'just $', '$$'
  ]) {
    assert.equal(render(text), `<p>${text}</p>`, text);
  }
  assert.equal(render('\\$5 and \\$x$'), '<p>$5 and $x$</p>');
  assert.equal(render('`$a$` and `$HOME`'), '<p><code>$a$</code> and <code>$HOME</code></p>');
  assert.doesNotMatch(render('```sh\necho $a$ $$x$$\n$$\nb\n$$\n```'), /language-math/);
});

test('inline formulas', () => {
  assert.equal(render('$x$, ($y$) and $z$.'), `<p>${inline('x')}, (${inline('y')}) and ${inline('z')}.</p>`);
  assert.equal(render('$a<b$'), `<p>${inline('a&lt;b')}</p>`);
  assert.equal(render('$`a|b`$'), `<p>${inline('a|b')}</p>`);
  assert.equal(render('$\\text{\\$5}$'), `<p>${inline('\\text{\\$5}')}</p>`);
  assert.equal(render('so $$x = 1$$ here'), `<p>so ${display('x = 1')} here</p>`);
});

test('Markdown inside a formula is not Markdown', () => {
  assert.equal(render('$a_b$ and $c_d$, $e*f$ and $g*h$'),
    `<p>${inline('a_b')} and ${inline('c_d')}, ${inline('e*f')} and ${inline('g*h')}</p>`);
  assert.equal(render('*see $a*b$ here*'), `<p><em>see ${inline('a*b')} here</em></p>`);
});

test('$$ blocks: one line, several lines, in lists and quotes, interrupting a paragraph', () => {
  assert.equal(render('$$x$$'), `<pre>${display('x')}</pre>`);
  assert.equal(render('text\n$$\na \\\\\n- b\n$$\nmore'), `<p>text</p>\n<pre>${display('a \\\\\n- b')}</pre>\n<p>more</p>`);
  assert.ok(render('- item\n  $$\n  x\n  $$').includes(`<pre>${display('x')}</pre>`));
  assert.ok(render('> $$\n> x\n> $$').includes(`<pre>${display('x')}</pre>`));
  // An unclosed block can't swallow the next paragraphs.
  assert.equal(render('$$\na\n\nb\n$$'), '<p>$$\na</p>\n<p>b\n$$</p>');
});

test('tokens tile the source, and headings give the TeX', () => {
  const source = '# Energy $E=mc^2$\n\ntext\n$$\nx\n$$\nmore $y$\n';
  const tokens = tokenizeMdzipMarkdown(source, { math: true });
  assert.equal(tokens.map((token) => token.raw).join(''), source);
  assert.deepEqual(collectMdzipHeadings(tokens), [{ id: 'energy-emc2', text: 'Energy E=mc^2', level: 1 }]);
  // Rendering needs no option: the tokens say what they are.
  assert.ok(parseMdzipTokens(tokens).includes(inline('y')));
  // The option doesn't stick.
  assert.doesNotMatch(renderMdzipMarkdown('$x$', { sanitize: false }), /language-math/);
});

test('a formula in a footnote keeps the footnote numbering', () => {
  const html = render('A.[^a]\n\n[^a]: note $y$');
  assert.ok(html.includes(inline('y')));
  assert.match(html, />1<\/a><\/sup>/);
});

test('many dollar signs in a long document stay fast', () => {
  for (const text of ['line $5 with text\n'.repeat(20_000), '# h\nline $5\n'.repeat(10_000)]) {
    const start = performance.now();
    tokenizeMdzipMarkdown(text, { math: true });
    assert.ok(performance.now() - start < 3000, 'linear, not quadratic');
  }
});
