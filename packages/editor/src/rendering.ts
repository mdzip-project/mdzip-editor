import {
  applyMdzipBlockMarks,
  collectMdzipHeadingIds,
  MDZIP_BLOCK_ATTRIBUTE,
  parseMdzipTokens,
  renderMdzipMarkdown,
  sanitizeMdzipHtml as sanitizeWithRendererPolicy,
  tokenizeMdzipMarkdown,
  type MdzipSanitizeContribution,
  type MdzipSyntaxOptions,
  type Token,
  type TokensList
} from '@mdzip/renderer';

export type { Token, TokensList, MdzipSanitizeContribution, MdzipSyntaxOptions };
export {
  assignMdzipHeadingIds,
  collectMdzipHeadingIds,
  slugifyMdzipHeading
} from '@mdzip/renderer';
import type { MdzManifest } from '@mdzip/core-js';
import type {
  MdzipPathType,
  MdzipSourceFormat,
  MdzipWorkspaceMode,
  MdzipWorkspaceSnapshot
} from './workspace.js';

/**
 * Rendered heading ids carry this prefix (GitHub does the same) so a heading
 * id can't collide with an id the editor's own UI uses. Links written against
 * the bare slug (`#images`) still resolve — see the preview click handler.
 */
export const MDZIP_HEADING_ID_PREFIX = 'user-content-';

/**
 * Sanitizes rendered HTML with the MDZip policy from `@mdzip/renderer`, and
 * gives heading ids the preview's {@link MDZIP_HEADING_ID_PREFIX}.
 *
 * Note the policy strips data attributes and inline styles. Markdown render
 * extensions that need to find placeholders again in `mount()` should use
 * class or id markers and carry payloads out-of-band (e.g. a side map keyed
 * by marker id), not element attributes.
 *
 * Pass `contributions` (an extension's {@link MdzipSanitizeContribution}s) to
 * widen the policy just enough for richer output such as inline SVG.
 */
export function sanitizeMdzipHtml(
  html: string,
  contributions: readonly MdzipSanitizeContribution[] = []
): string {
  return sanitizeWithRendererPolicy(html, contributions, { headingIdPrefix: MDZIP_HEADING_ID_PREFIX });
}

/**
 * Context handed to markdown renderers and render extensions for one render
 * generation. `signal` aborts when the selection or content moves on before
 * an asynchronous stage finishes; stages should stop work when it fires.
 */
export interface MdzipMarkdownRenderContext {
  currentPath: string;
  sourceFormat: MdzipSourceFormat;
  colorScheme: 'light' | 'dark';
  mode: MdzipWorkspaceMode;
  manifest: MdzManifest | null;
  /**
   * Resolves archive asset paths (e.g. to data URIs) for stages that need to
   * reference assets directly. Markdown image sources are already rewritten
   * before the pipeline runs, so most extensions never need this.
   */
  assetResolver?: MdzipAssetUrlResolver;
  signal: AbortSignal;
}

export interface MdzipMarkdownRenderer {
  /**
   * Renders markdown to HTML. May return a promise; the pipeline keeps a
   * fully synchronous fast path when it does not.
   *
   * String output is sanitized by the pipeline before insertion unless
   * `sanitizesOutput` is `true` and no `transformHtml` extension is
   * registered.
   */
  render(markdown: string, context?: MdzipMarkdownRenderContext): string | Promise<string>;
  /**
   * Explicit sanitization bypass: declares that `render()` output is already
   * safe to insert. Only set this when the renderer sanitizes internally —
   * the default renderer does. When any `transformHtml` extension is
   * registered the pipeline still sanitizes the final HTML, because the
   * transformed output is no longer what this renderer produced.
   */
  readonly sanitizesOutput?: boolean;
}

/**
 * Handle returned by a `mount()` hook so the view can update or dispose
 * mounted content. `destroy()` is called before the container's HTML is
 * replaced and when the view is destroyed.
 */
export interface MdzipRenderHandle {
  update?(context: MdzipMarkdownRenderContext): void | Promise<void>;
  destroy(): void;
}

/** Which chunk a chunked-preview `transformHtml` call is rendering. */
export interface MdzipChunkRenderInfo {
  /** The chunk's position in the document, from 0. */
  index: number;
  /**
   * Mark each top-level block with `data-mdzip-block="<token index in the
   * chunk>"`, which the editor's split view uses to line its panes up.
   * `transformHtml` sees each mark as a `<!--mdzip-block:N-->` comment
   * before the block; it becomes the attribute afterwards. Strip the marks
   * (`stripMdzipBlockMarks`) from HTML that leaves the page.
   */
  markBlocks?: boolean;
}

/**
 * Composable extension over the default markdown pipeline:
 *
 *   markdown -> transformMarkdown* -> renderer -> transformHtml*
 *            -> sanitize -> finishHtml* -> DOM insertion -> mount*
 *
 * `transformMarkdown`/`transformHtml` outputs pass through sanitization, so
 * they cannot inject unsafe markup. `finishHtml()` and `mount()` come after
 * it and are privileged host code.
 */
export interface MdzipMarkdownRenderExtension {
  name: string;

  /**
   * Narrow sanitizer relaxations this extension needs for its `transformHtml`
   * output to survive the pipeline's DOMPurify pass (e.g. inline SVG). Merged
   * across all registered extensions. See {@link MdzipSanitizeContribution}.
   */
  sanitize?: MdzipSanitizeContribution;

  /**
   * Markdown syntax this extension needs that is off by default, such as
   * `$…$` formulas. Only the default renderer has it.
   */
  syntax?: MdzipSyntaxOptions;

  transformMarkdown?(
    markdown: string,
    context: MdzipMarkdownRenderContext
  ): string | Promise<string>;

  /**
   * `chunk` is set when the preview renders the document in chunks (see
   * {@link MdzipRenderingService.renderChunk}): this call covers only that
   * chunk's HTML. Output that belongs once at the top of the document (the
   * front matter panel, say) goes on `chunk.index === 0`. Editing the
   * document re-renders only the chunks that changed, so the first chunk
   * rendered in a pass isn't necessarily chunk 0.
   */
  transformHtml?(
    html: string,
    context: MdzipMarkdownRenderContext,
    chunk?: MdzipChunkRenderInfo
  ): string | Promise<string>;

  /**
   * Changes the HTML after it was sanitized; what it returns is inserted as
   * is. For replacing a marker with markup the document itself isn't allowed
   * to have (a formula's inline styles, say), so the policy for the document
   * stays strict where a {@link sanitize} contribution would relax it for the
   * whole render. Only insert markup made or sanitized here, and don't parse
   * and re-serialize the rest: that can undo the sanitizing.
   */
  finishHtml?(
    html: string,
    context: MdzipMarkdownRenderContext
  ): string | Promise<string>;

  mount?(
    container: HTMLElement,
    context: MdzipMarkdownRenderContext
  ): void | MdzipRenderHandle | Promise<void | MdzipRenderHandle>;

  /**
   * Re-themes this extension's output in the live preview after a color
   * scheme change (`context.colorScheme` is the new scheme), so the view can
   * keep the rendered preview instead of rebuilding it. Text, code, tables and
   * images re-color through CSS on their own; only output with the scheme
   * baked in (a diagram's SVG colors, say) needs work here. Extensions whose
   * output doesn't depend on the scheme implement it as a no-op.
   *
   * While any registered extension that transforms or mounts content lacks
   * this hook, a scheme change re-renders the whole preview, as before.
   */
  updateColorScheme?(root: HTMLElement, context: MdzipMarkdownRenderContext): void | Promise<void>;

  /**
   * Marks a top-level block token as expensive enough to isolate into its own
   * chunk for {@link groupTokensIntoChunks}, regardless of the char/token
   * budget — e.g. a mermaid extension claiming its own ` ```mermaid ` fence.
   * Without this, a token this extension will re-render on every mount
   * (diagram layout, not just syntax highlighting) shares a chunk with
   * whatever nearby text the budget happened to group it with; editing any
   * of that unrelated text still invalidates the whole chunk's source key,
   * forcing an expensive re-render the edit had nothing to do with — most
   * visible on a short document that fits within one or two chunks anyway,
   * where *every* edit ends up re-rendering the diagram.
   */
  shouldIsolateChunk?(token: Token): boolean;
}

/**
 * Context handed to entry renderers for the currently selected archive entry.
 * Exposes supported operations instead of view internals.
 */
export interface MdzipEntryRenderContext {
  path: string;
  pathType: MdzipPathType;
  mode: MdzipWorkspaceMode;
  sourceFormat: MdzipSourceFormat;
  colorScheme: 'light' | 'dark';
  manifest: MdzManifest | null;
  snapshot: MdzipWorkspaceSnapshot;
  signal: AbortSignal;

  /** Reads the raw bytes of the selected entry. */
  readBytes(): Promise<Uint8Array>;
  /**
   * Replaces the manifest wholesale (canonicalized). Routes through the
   * workspace `'manifest'` edit event, so `onManifestChanged` host-delegated
   * persistence keeps working.
   */
  updateManifest(manifest: MdzManifest): Promise<void>;
}

export interface MdzipEntryRenderHandle {
  update?(context: MdzipEntryRenderContext): void | Promise<void>;
  destroy(): void;
}

/**
 * Claims the full pane stack (edit and preview panes included) for selected
 * archive entries it matches. The first matching renderer by descending
 * `priority` wins; when none match, built-in rendering is used.
 */
export interface MdzipEntryRenderer {
  id: string;
  priority?: number;

  /** Must be cheap and synchronous; called when the selection key changes. */
  matches(context: MdzipEntryRenderContext): boolean;

  mount(
    container: HTMLElement,
    context: MdzipEntryRenderContext
  ): void | MdzipEntryRenderHandle | Promise<void | MdzipEntryRenderHandle>;
}

/** Predicate matching one or more exact archive paths (case-insensitive). */
export function mdzipPathMatcher(...paths: string[]): (context: { path: string }) => boolean {
  const wanted = new Set(paths.map((path) => path.toLowerCase()));
  return ({ path }) => wanted.has(path.toLowerCase());
}

/** Predicate matching file extensions (case-insensitive, dot optional). */
export function mdzipExtensionMatcher(...extensions: string[]): (context: { path: string }) => boolean {
  const wanted = extensions.map((ext) => (ext.startsWith('.') ? ext : `.${ext}`).toLowerCase());
  return ({ path }) => {
    const lower = path.toLowerCase();
    return wanted.some((ext) => lower.endsWith(ext));
  };
}

export interface MdzipAssetUrlResolver {
  resolveAssetUrl(path: string, fallbackDataUri?: string): string | undefined;
}

export interface MdzipRenderRequest {
  markdown: string;
  assetResolver?: MdzipAssetUrlResolver;
}

export interface MdzipRenderResult {
  html: string;
}

function renderDefaultMarkdownUnsanitized(markdown: string, syntax: MdzipSyntaxOptions): string {
  return parseMdzipTokens(tokenizeMdzipMarkdown(markdown, syntax));
}

export const defaultSafeMarkdownRenderer: MdzipMarkdownRenderer = {
  sanitizesOutput: true,
  render(markdown: string): string {
    return renderMdzipMarkdown(markdown, { headingIdPrefix: MDZIP_HEADING_ID_PREFIX });
  }
};

function isThenable(value: unknown): value is Promise<unknown> {
  return typeof (value as { then?: unknown } | null | undefined)?.then === 'function';
}

function createAbortError(): Error {
  return new DOMException('The markdown render was aborted.', 'AbortError');
}

/**
 * Applies one pipeline stage, staying synchronous when the incoming value is
 * synchronous. The async path checks the abort signal between stages so a
 * superseded render stops early.
 */
function chainRenderStage(
  value: string | Promise<string>,
  stage: (input: string) => string | Promise<string>,
  signal?: AbortSignal
): string | Promise<string> {
  if (isThenable(value)) {
    return Promise.resolve(value).then((resolved) => {
      if (signal?.aborted) {
        throw createAbortError();
      }
      return stage(resolved);
    });
  }
  return stage(value);
}

export class MdzipRenderingService {
  public constructor(
    private readonly renderer: MdzipMarkdownRenderer = defaultSafeMarkdownRenderer,
    private readonly extensions: readonly MdzipMarkdownRenderExtension[] = []
  ) {}

  /** Whether {@link tokenizeMarkdown}/{@link renderChunk} are usable — only with the default marked-based renderer. */
  public get supportsChunking(): boolean {
    return this.renderer === defaultSafeMarkdownRenderer;
  }

  private get syntax(): MdzipSyntaxOptions {
    return { math: this.extensions.some((ext) => ext.syntax?.math === true) };
  }

  private finish(value: string | Promise<string>, context: MdzipMarkdownRenderContext): string | Promise<string> {
    for (const ext of this.extensions) {
      if (ext.finishHtml) {
        value = chainRenderStage(value, (html) => ext.finishHtml!(html, context), context.signal);
      }
    }
    return value;
  }

  /**
   * Legacy synchronous render. Behavior is unchanged: the configured
   * renderer's output is returned as-is (the default renderer sanitizes
   * internally). Extensions do not run here — use {@link renderMarkdown}.
   */
  public render(request: MdzipRenderRequest): MdzipRenderResult {
    const markdown = request.assetResolver
      ? rewriteAssetSources(request.markdown, request.assetResolver)
      : request.markdown;
    const html = this.renderer.render(markdown);
    if (isThenable(html)) {
      throw new Error(
        'render() requires a synchronous markdown renderer. Use renderMarkdown() for asynchronous pipelines.'
      );
    }
    return { html };
  }

  /**
   * Full extension pipeline:
   *
   *   transformMarkdown* -> renderer -> transformHtml* -> sanitize -> finishHtml*
   *
   * Returns a plain string when every stage is synchronous, so the common
   * no-extensions path costs no microtask hop. Exactly one DOMPurify pass
   * runs per render: the default renderer skips its internal pass when
   * `transformHtml` extensions are registered, and renderers declaring
   * `sanitizesOutput` skip the pipeline pass when no `transformHtml`
   * extension is registered.
   */
  public renderMarkdown(
    markdown: string,
    context: MdzipMarkdownRenderContext
  ): string | Promise<string> {
    const htmlTransforms = this.extensions.filter((ext) => ext.transformHtml);
    const syntax = this.syntax;
    const usesDefaultParser = this.renderer === defaultSafeMarkdownRenderer
      && (htmlTransforms.length > 0 || syntax.math === true);
    let value: string | Promise<string> = markdown;

    for (const ext of this.extensions) {
      if (ext.transformMarkdown) {
        value = chainRenderStage(value, (md) => ext.transformMarkdown!(md, context), context.signal);
      }
    }

    value = chainRenderStage(value, (md) => {
      if (usesDefaultParser) {
        // Render unsanitized so the single DOMPurify pass runs after the
        // transformHtml stage instead of twice.
        return renderDefaultMarkdownUnsanitized(md, syntax);
      }
      return this.renderer.render(md, context);
    }, context.signal);

    for (const ext of htmlTransforms) {
      value = chainRenderStage(value, (html) => ext.transformHtml!(html, context), context.signal);
    }

    const skipSanitize = !usesDefaultParser && htmlTransforms.length === 0 && this.renderer.sanitizesOutput === true;
    if (!skipSanitize) {
      const contributions = this.extensions
        .map((ext) => ext.sanitize)
        .filter((contribution): contribution is MdzipSanitizeContribution => contribution !== undefined);
      value = chainRenderStage(value, (html) => sanitizeMdzipHtml(html, contributions), context.signal);
    }
    return this.finish(value, context);
  }

  /**
   * Lexes markdown into top-level block tokens without rendering or
   * sanitizing anything, for callers that want to render/mount the result
   * incrementally (see {@link renderChunk}) instead of all at once. Runs
   * `transformMarkdown` extensions first, same as {@link renderMarkdown} —
   * they still see the whole markdown string once; chunking is a
   * post-transform concern.
   *
   * Only supported with {@link defaultSafeMarkdownRenderer}: a host-supplied
   * custom renderer takes a markdown string and returns opaque HTML with no
   * token structure to chunk by.
   */
  public tokenizeMarkdown(
    markdown: string,
    context: MdzipMarkdownRenderContext
  ): TokensList | Promise<TokensList> {
    if (this.renderer !== defaultSafeMarkdownRenderer) {
      throw new Error(
        'tokenizeMarkdown() only supports the default marked-based renderer; a custom renderer has no token structure to chunk by.'
      );
    }
    let value: string | Promise<string> = markdown;
    for (const ext of this.extensions) {
      if (ext.transformMarkdown) {
        value = chainRenderStage(value, (md) => ext.transformMarkdown!(md, context), context.signal);
      }
    }
    if (isThenable(value)) {
      return Promise.resolve(value).then((resolved) => {
        if (context.signal.aborted) {
          throw createAbortError();
        }
        return tokenizeMdzipMarkdown(resolved, this.syntax);
      });
    }
    return tokenizeMdzipMarkdown(value, this.syntax);
  }

  /**
   * Renders a subset of tokens from {@link tokenizeMarkdown} through
   * `transformHtml*`, sanitize and `finishHtml*` — the back half of the pipeline documented
   * on {@link MdzipMarkdownRenderExtension}, starting from tokens instead of
   * a markdown string. Always sanitizes (unlike {@link renderMarkdown}, which
   * can skip its pipeline pass when the renderer already sanitized
   * internally): this deliberately calls the underlying `marked` parser
   * directly rather than `defaultSafeMarkdownRenderer.render()`, so that
   * internal sanitize pass never runs and this is the only one that will.
   */
  public renderChunk(
    tokens: readonly Token[],
    context: MdzipMarkdownRenderContext,
    chunk?: MdzipChunkRenderInfo
  ): string | Promise<string> {
    if (this.renderer !== defaultSafeMarkdownRenderer) {
      throw new Error(
        'renderChunk() only supports the default marked-based renderer; a custom renderer has no token structure to render from.'
      );
    }
    let value: string | Promise<string> = parseMdzipTokens(tokens, { markBlocks: chunk?.markBlocks === true });
    for (const ext of this.extensions) {
      if (ext.transformHtml) {
        value = chainRenderStage(value, (html) => ext.transformHtml!(html, context, chunk), context.signal);
      }
    }
    const contributions = this.extensions
      .map((ext) => ext.sanitize)
      .filter((contribution): contribution is MdzipSanitizeContribution => contribution !== undefined);
    if (chunk?.markBlocks) {
      // After transformHtml, which sees the marks as comments only.
      value = chainRenderStage(value, (html) => applyMdzipBlockMarks(html), context.signal);
      contributions.push({ addAttr: [MDZIP_BLOCK_ATTRIBUTE] });
    }
    return this.finish(
      chainRenderStage(value, (html) => sanitizeMdzipHtml(html, contributions), context.signal),
      context
    );
  }
}

const DEFAULT_CHUNK_TOKEN_CAP = 40;
const DEFAULT_CHUNK_CHAR_BUDGET = 2000;

export interface MdzipChunkOptions {
  /** Max tokens per chunk, whichever of this or `charBudget` is hit first. Default 40. */
  tokenCap?: number;
  /** Approximate max raw markdown chars per chunk (via each token's `.raw.length`). Default 2000. */
  charBudget?: number;
  /**
   * When a token matches, it's isolated into its own chunk regardless of the
   * budget: any chunk-in-progress is closed first, the matching token forms
   * a chunk by itself, and accumulation resumes fresh after it. Callers
   * combine every registered extension's {@link MdzipMarkdownRenderExtension.shouldIsolateChunk}
   * into one predicate — see that doc comment for why this matters.
   */
  shouldIsolate?: (token: Token) => boolean;
  /**
   * When a token matches, any chunk-in-progress is closed first and the
   * matching token starts a fresh one (unlike `shouldIsolate`, later tokens
   * keep accumulating into that new chunk under the normal budget — the
   * matching token doesn't get a chunk to itself). Used to keep unrelated
   * sections from sharing a chunk: without this, a document short enough to
   * fit several headings' worth of content under the budget lets an edit in
   * one section's prose invalidate a sibling section's untouched heading and
   * content too, tearing them out of the DOM and back in — a real, visible
   * flash for content that never changed.
   */
  shouldStartChunk?: (token: Token) => boolean;
}

const IMAGE_MARKDOWN_PATTERN = /!\[[^\]]*\]\([^)]*\)/;
const IMAGE_HTML_PATTERN = /<(?:img|video)\b/i;

/**
 * True when a token's raw source embeds an image (Markdown `![]()` syntax,
 * which also covers a video file, or a raw `<img>` or `<video>` tag). Used
 * to isolate the token into its own chunk (a remounted video player would
 * also stop playing and lose its place): without
 * this, a short document can put an image in the same budget-sized chunk as
 * unrelated surrounding prose, so an edit anywhere in that prose tears the
 * image out of the DOM and reinserts it — a real, visible flash, since the
 * browser has to redo layout for a freshly-inserted `<img>` even when its
 * source is a cache hit.
 */
export function tokenEmbedsImage(token: Token): boolean {
  const raw = token.raw ?? '';
  return IMAGE_MARKDOWN_PATTERN.test(raw) || IMAGE_HTML_PATTERN.test(raw);
}

/**
 * True for a heading token — used as {@link MdzipChunkOptions.shouldStartChunk}
 * so a heading always begins a fresh chunk instead of merging with whatever
 * content (and sibling headings) happened to precede it under the size
 * budget. See that option's doc comment for why: it keeps an edit in one
 * section from also tearing down an untouched sibling section.
 */
export function tokenIsHeading(token: Token): boolean {
  return token.type === 'heading';
}

const HTML_CONTAINER_TAGS =
  'address|article|aside|blockquote|center|details|dialog|dd|div|dl|dt|fieldset|figure|footer|header|li|main|nav|ol|section|table|tbody|td|th|thead|tr|ul';
const HTML_CONTAINER_OPEN_PATTERN = new RegExp(`<(?:${HTML_CONTAINER_TAGS})\\b[^>]*>`, 'gi');
const HTML_CONTAINER_CLOSE_PATTERN = new RegExp(`</(?:${HTML_CONTAINER_TAGS})\\s*>`, 'gi');

/**
 * How many HTML container elements (`<div>`, `<details>`, ...) a raw HTML
 * block token opens, minus how many it closes. A wrapper such as
 * `<div align="right">` followed by a blank line, some Markdown, and
 * `</div>` is three separate top-level tokens; they have to be rendered in
 * one chunk, or the browser closes the `<div>` at the end of the first chunk
 * and drops the stray `</div>`, losing the wrapper.
 */
export function htmlContainerDepthChange(token: Token): number {
  if (token.type !== 'html') return 0;
  const raw = token.raw ?? '';
  const opened = raw.match(HTML_CONTAINER_OPEN_PATTERN)?.length ?? 0;
  const closed = raw.match(HTML_CONTAINER_CLOSE_PATTERN)?.length ?? 0;
  return opened - closed;
}

/**
 * Groups top-level block tokens from {@link MdzipRenderingService.tokenizeMarkdown}
 * into chunks suitable for incremental rendering — a token-count cap and a
 * char-budget estimate, whichever is hit first, so a document made of many
 * tiny tokens (e.g. a chat export's one-line-paragraph-per-message shape)
 * doesn't end up with one chunk per token. A single token larger than the
 * budget still gets its own chunk on its own (a chunk boundary can never
 * split a token). `shouldIsolate` overrides the budget in one direction —
 * forcing a matching token into its own chunk even when the budget would
 * have happily grouped it with neighbors; `shouldStartChunk` overrides it in
 * the other — forcing a boundary before a matching token even when the
 * budget would have merged it with what came before.
 *
 * Neither override, nor the budget, splits inside an open HTML container
 * (see {@link htmlContainerDepthChange}): everything from `<div ...>` to its
 * `</div>` stays in one chunk. A container that's never closed keeps the rest
 * of the document in one chunk, which renders correctly, just less
 * incrementally.
 */
export function groupTokensIntoChunks(
  tokens: readonly Token[],
  options: MdzipChunkOptions = {}
): Token[][] {
  const tokenCap = options.tokenCap ?? DEFAULT_CHUNK_TOKEN_CAP;
  const charBudget = options.charBudget ?? DEFAULT_CHUNK_CHAR_BUDGET;
  const chunks: Token[][] = [];
  let current: Token[] = [];
  let currentChars = 0;
  let htmlDepth = 0;
  for (const token of tokens) {
    const insideHtml = htmlDepth > 0;
    const opensHtml = htmlContainerDepthChange(token) > 0;
    if (!insideHtml && !opensHtml && options.shouldIsolate?.(token)) {
      if (current.length > 0) {
        chunks.push(current);
        current = [];
        currentChars = 0;
      }
      chunks.push([token]);
      continue;
    }
    if (!insideHtml && options.shouldStartChunk?.(token) && current.length > 0) {
      chunks.push(current);
      current = [];
      currentChars = 0;
    }
    current.push(token);
    currentChars += token.raw?.length ?? 0;
    htmlDepth = Math.max(0, htmlDepth + htmlContainerDepthChange(token));
    if (htmlDepth === 0 && (current.length >= tokenCap || currentChars >= charBudget)) {
      chunks.push(current);
      current = [];
      currentChars = 0;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

/**
 * Stable identity key for a chunk: the exact source text `marked` consumed
 * for it (concatenation of each token's `.raw`). Two chunks with the same key
 * are guaranteed to have identical source text, since `.raw` slices tile the
 * whole input contiguously — safe to use as a plain string equality key (no
 * hashing needed; chunks are budget-capped ~2000 chars, and a render involves
 * at most a few dozen of them).
 *
 * Deliberately keys on SOURCE text only, never on rendered output: an
 * extension's `transformHtml` can be side-effecting per call (e.g. the
 * mermaid extension's per-call SVG id counter), so identical keys must never
 * be treated as license to re-run rendering — only as license to skip it and
 * reuse whatever is already mounted for that chunk.
 */
export function chunkSourceKey(chunk: readonly Token[]): string {
  const raw = chunk.map((token) => token.raw ?? '').join('');
  // A heading's id depends on the whole document (an earlier duplicate
  // shifts `intro` to `intro-1`), not just this chunk's own text — so a chunk
  // whose source is unchanged but whose ids moved must not be reused as-is.
  const ids = collectMdzipHeadingIds(chunk);
  return ids.length > 0 ? `${raw}\u0000${ids.join('\u0001')}` : raw;
}

function rewriteAssetSources(markdown: string, resolver: MdzipAssetUrlResolver): string {
  return markdown.replace(
    /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g,
    (match, alt: string, rawPath: string, title?: string) => {
      const path = rawPath.replace(/^<|>$/g, '');
      const resolved = resolver.resolveAssetUrl(path);
      if (!resolved) {
        return match;
      }
      const suffix = title ? ` "${title.replace(/"/g, '&quot;')}"` : '';
      return `![${alt}](${resolved}${suffix})`;
    }
  );
}
