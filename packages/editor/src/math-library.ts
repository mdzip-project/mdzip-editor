/**
 * KaTeX with its style sheet and fonts, in one self-contained module
 * (`@mdzip/editor/math-library`). The math extension imports it when a
 * document first has a formula. scripts/build-math-library.mjs bundles KaTeX
 * in and fills in the style sheet, with the fonts as `data:` URIs, so there
 * is nothing else to install, serve or fetch and the two always match.
 */
import katexModule from 'katex';
import type { MdzipKatexApi } from './math.js';

declare const MDZIP_KATEX_CSS: string;

export const katex: MdzipKatexApi = katexModule;
export const css: string = MDZIP_KATEX_CSS;
export const version: string = katexModule.version;
