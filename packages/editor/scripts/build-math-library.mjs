// Builds dist/math-library.js, over tsc's output: KaTeX, its style sheet and
// its fonts in one module. Fonts are embedded as woff2 only (every browser
// that can run the editor reads it).
import { build } from 'esbuild';
import { readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const katexDir = dirname(createRequire(import.meta.url).resolve('katex/package.json'));
const { version } = JSON.parse(await readFile(join(katexDir, 'package.json'), 'utf8'));
const license = await readFile(join(katexDir, 'LICENSE'), 'utf8');

const source = await readFile(join(katexDir, 'dist', 'katex.min.css'), 'utf8');
const files = [...new Set([...source.matchAll(/url\((fonts\/[\w-]+\.woff2)\)/g)].map((match) => match[1]))];
const fonts = new Map(await Promise.all(files.map(async (file) =>
  [file, (await readFile(join(katexDir, 'dist', file))).toString('base64')])));
const css = source.replace(/src:url\((fonts\/[\w-]+\.woff2)\) format\("woff2"\)[^;}]*/g,
  (_match, file) => `src:url(data:font/woff2;base64,${fonts.get(file)}) format("woff2")`);
if (!files.length || /url\((?!data:)/.test(css)) {
  throw new Error("KaTeX's style sheet has a font this script didn't embed; update build-math-library.mjs.");
}

await build({
  entryPoints: [join(root, 'src', 'math-library.ts')],
  outfile: join(root, 'dist', 'math-library.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2020',
  define: { MDZIP_KATEX_CSS: JSON.stringify(css) },
  banner: { js: `/*! KaTeX ${version} with its fonts, https://katex.org\n${license.trim()}\n*/` }
});
// tsc's map is for the file just replaced.
await rm(join(root, 'dist', 'math-library.js.map'), { force: true });
