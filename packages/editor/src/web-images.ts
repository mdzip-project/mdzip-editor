// Images from the web in an .mdz (spec §9.2): find them, and copy them into the
// archive with their links rewritten to the packaged copies. The download
// itself is the host's job (a desktop app can fetch from any site; a web page
// is limited by CORS), so it's passed in as a function. Everything here is
// text and archive logic, with no DOM, so any host can use it.
import { markdownLanguage } from '@codemirror/lang-markdown';
import { MdzArchiveCore, type MdzManifest } from '@mdzip/core-js';
import type { SyntaxNode } from '@lezer/common';

export type MdzipWebImageKind = 'markdown' | 'html' | 'reference';

/** One place in a Markdown document whose image address is a web URL. */
export interface MdzipWebImageReference {
  /** The URL as written (angle brackets removed). */
  url: string;
  /** Range of the address in the document, half-open. Only this range is rewritten. */
  from: number;
  to: number;
  /**
   * `markdown` for `![alt](url)`, `html` for `<img src="url">`, `reference`
   * for the `[label]: url` definition an image like `![alt][label]` uses.
   */
  kind: MdzipWebImageKind;
  /** A status badge (shields.io and the like): meant to stay live, so it's left as a link. */
  badge: boolean;
}

const WEB_URL_RE = /^https?:\/\//i;

// Badges show live status, so copying them would freeze them. Hosts that serve
// only badges, plus the badge paths of CI and coverage services.
const BADGE_HOSTS = new Set([
  'img.shields.io',
  'shields.io',
  'badgen.net',
  'flat.badgen.net',
  'badge.fury.io',
  'forthebadge.com',
  'api.netlify.com',
  'app.codacy.com',
  'api.codacy.com',
  'deepsource.io',
  'app.deepsource.com',
  'snyk.io',
  'sonarcloud.io',
  'img.badgesize.io',
  'badges.gitter.im',
  'pepy.tech',
  'static.pepy.tech',
  'www.codetriage.com',
  'bestpractices.coreinfrastructure.org',
  'www.bestpractices.dev',
  'api.securityscorecards.dev',
]);
const BADGE_PATH_RE = /(?:^|\/)(?:badge|badges|shield|status)(?:\.svg|\.png)?$|\/badge\/|\/badges\/|\/(?:shield|badge)\.svg|deploy-status$/i;

/** Whether an image URL is a status badge that should stay a live link. */
export function isBadgeImageUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (BADGE_HOSTS.has(host)) return true;
  return BADGE_PATH_RE.test(parsed.pathname);
}

function normalizeLabel(label: string): string {
  // CommonMark: case-fold and collapse internal whitespace.
  return label.trim().replace(/\s+/g, ' ').toLowerCase();
}

function urlRange(text: string, node: SyntaxNode): { url: string; from: number; to: number } {
  let from = node.from;
  let to = node.to;
  if (text[from] === '<' && text[to - 1] === '>') {
    from += 1;
    to -= 1;
  }
  return { url: text.slice(from, to), from, to };
}

const IMG_TAG_RE = /<img\b[^>]*>/gi;
const SRC_ATTR_RE = /\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i;

/** One image address in a Markdown document, wherever it points. */
export interface MdzipImageSource {
  /** The address as written (angle brackets removed). */
  src: string;
  /** Range of the address in the document, half-open. */
  from: number;
  to: number;
  kind: MdzipWebImageKind;
}

function htmlImageRefs(text: string, from: number, to: number, into: MdzipImageSource[]): void {
  const chunk = text.slice(from, to);
  IMG_TAG_RE.lastIndex = 0;
  let tag: RegExpExecArray | null;
  while ((tag = IMG_TAG_RE.exec(chunk))) {
    const src = SRC_ATTR_RE.exec(tag[0]);
    if (!src) continue;
    const value = src[1] ?? src[2] ?? src[3] ?? '';
    const valueOffset = src.index + src[0].length - value.length - (src[3] === undefined ? 1 : 0);
    const start = from + tag.index + valueOffset;
    const url = value.trim();
    if (!url) continue;
    const lead = value.indexOf(url);
    into.push({ src: url, from: start + lead, to: start + lead + url.length, kind: 'html' });
  }
}

/**
 * Finds every image address in a Markdown document, local or on the web:
 * `![alt](src)` (alt text with brackets included), `<img src="…">`, and
 * reference-style images (`![alt][label]`, `![label][]`, `![label]`) through
 * their definitions. Code spans and code blocks are skipped. Returned in
 * document order.
 */
export function findImageSources(markdown: string): MdzipImageSource[] {
  const tree = markdownLanguage.parser.parse(markdown);
  const found: MdzipImageSource[] = [];
  const usedLabels = new Set<string>();
  const definitions: { label: string; from: number; to: number; url: string }[] = [];

  tree.iterate({
    enter(ref) {
      const name = ref.name;
      if (name === 'Image') {
        const node = ref.node;
        const urlNode = node.getChild('URL');
        if (urlNode) {
          const range = urlRange(markdown, urlNode);
          if (range.url) found.push({ src: range.url, from: range.from, to: range.to, kind: 'markdown' });
          return false;
        }
        const labelNode = node.getChild('LinkLabel');
        let label = labelNode ? markdown.slice(labelNode.from + 1, labelNode.to - 1) : '';
        if (!label.trim()) {
          // Collapsed `![label][]` or shortcut `![label]`: the alt text is the label.
          const altEnd = labelNode ? labelNode.from : node.to;
          label = markdown.slice(node.from + 2, altEnd - 1);
        }
        if (label.trim()) usedLabels.add(normalizeLabel(label));
        return false;
      }
      if (name === 'LinkReference') {
        const node = ref.node;
        const labelNode = node.getChild('LinkLabel');
        const urlNode = node.getChild('URL');
        if (labelNode && urlNode) {
          const range = urlRange(markdown, urlNode);
          definitions.push({ label: normalizeLabel(markdown.slice(labelNode.from + 1, labelNode.to - 1)), ...range });
        }
        return false;
      }
      if (name === 'HTMLBlock' || name === 'HTMLTag') {
        htmlImageRefs(markdown, ref.from, ref.to, found);
        return false;
      }
      if (name === 'FencedCode' || name === 'CodeBlock' || name === 'InlineCode' || name === 'CommentBlock') {
        return false;
      }
      return undefined;
    },
  });

  // CommonMark: the first definition of a label wins.
  const seenLabels = new Set<string>();
  for (const definition of definitions) {
    if (seenLabels.has(definition.label)) continue;
    seenLabels.add(definition.label);
    if (!usedLabels.has(definition.label) || !definition.url) continue;
    found.push({ src: definition.url, from: definition.from, to: definition.to, kind: 'reference' });
  }
  return found.sort((a, b) => a.from - b.from);
}

/**
 * The images in a Markdown document whose address is a web (`https:` or
 * `http:`) URL, from {@link findImageSources}.
 */
export function findWebImages(markdown: string): MdzipWebImageReference[] {
  return findImageSources(markdown)
    .filter((image) => WEB_URL_RE.test(image.src))
    .map((image) => ({ url: image.src, from: image.from, to: image.to, kind: image.kind, badge: isBadgeImageUrl(image.src) }));
}

/**
 * Replaces the addresses of `refs` (from {@link findWebImages} on the same
 * text) whose URL has an entry in `replacements`. Everything else, alt text,
 * titles, sizes, alignment and surrounding links, stays as it is.
 */
export function rewriteWebImages(
  markdown: string,
  refs: readonly MdzipWebImageReference[],
  replacements: ReadonlyMap<string, string>
): string {
  let out = markdown;
  for (const ref of [...refs].sort((a, b) => b.from - a.from)) {
    const next = replacements.get(ref.url);
    if (next === undefined) continue;
    const value = ref.kind === 'html' ? next.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;') : next;
    out = out.slice(0, ref.from) + value + out.slice(ref.to);
  }
  return out;
}

export interface MdzipSniffedImage {
  mime: string;
  extension: string;
}

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

/**
 * The image type of some bytes, judged from their content (not a header or a
 * file name), or null if they aren't a PNG, JPEG, GIF, WebP, AVIF, BMP or SVG
 * image.
 */
export function sniffImageType(bytes: Uint8Array): MdzipSniffedImage | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: 'image/png', extension: 'png' };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { mime: 'image/jpeg', extension: 'jpg' };
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) || startsWith(bytes, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])) {
    return { mime: 'image/gif', extension: 'gif' };
  }
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return { mime: 'image/webp', extension: 'webp' };
  }
  if (startsWith(bytes, [0x66, 0x74, 0x79, 0x70], 4)) {
    const brand = String.fromCharCode(...bytes.slice(8, 12));
    if (brand === 'avif' || brand === 'avis') return { mime: 'image/avif', extension: 'avif' };
  }
  if (startsWith(bytes, [0x42, 0x4d]) && bytes.length > 26) return { mime: 'image/bmp', extension: 'bmp' };
  return isSvg(bytes) ? { mime: 'image/svg+xml', extension: 'svg' } : null;
}

function isSvg(bytes: Uint8Array): boolean {
  let head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 4096));
  head = head.replace(/^\uFEFF/, '');
  // Skip the XML declaration, comments, processing instructions and a doctype.
  for (;;) {
    const trimmed = head.trimStart();
    const skip = /^(?:<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?\s*>)/i.exec(trimmed);
    if (!skip) {
      head = trimmed;
      break;
    }
    head = trimmed.slice(skip[0].length);
  }
  return /^<svg[\s>/]/i.test(head);
}

/** Why an image couldn't be copied into the file. */
export type MdzipWebImageFailureReason =
  | 'not-https'
  | 'local-address'
  | 'not-found'
  | 'refused'
  | 'server-error'
  | 'timeout'
  | 'too-large'
  | 'not-image'
  | 'network'
  | 'too-many'
  | 'canceled'
  | 'total-too-large';

export type MdzipWebImageFetchResult =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; reason: MdzipWebImageFailureReason; status?: number };

/**
 * Downloads one image for {@link downloadWebImagesIntoArchive}. The host
 * decides how (and enforces its own network rules); it should resolve, not
 * throw, with a reason when it can't. A throw counts as `network`.
 */
export type MdzipWebImageFetcher = (url: string, options: { signal?: AbortSignal }) => Promise<MdzipWebImageFetchResult>;

export interface MdzipWebImageScan {
  /** Distinct web image URLs to offer, in first-use order. Badges are left out. */
  urls: string[];
  /** Badge URLs left as links. */
  badges: string[];
  /** Markdown documents that use at least one of `urls`. */
  documents: string[];
}

const MARKDOWN_PATH_RE = /\.(?:md|markdown)$/i;

async function readMarkdownDocuments(archive: MdzArchiveCore): Promise<{ path: string; text: string; refs: MdzipWebImageReference[] }[]> {
  const docs: { path: string; text: string; refs: MdzipWebImageReference[] }[] = [];
  // The entry point first, then the rest by path, so results read in a sensible order.
  const entryPoint = ((await archive.readManifest())?.entryPoint ?? '').replace(/^\.\//, '');
  const paths = archive.listPaths().sort((a, b) =>
    a === entryPoint ? -1 : b === entryPoint ? 1 : a.localeCompare(b));
  for (const path of paths) {
    if (!MARKDOWN_PATH_RE.test(path)) continue;
    const text = await archive.readText(path);
    const refs = findWebImages(text);
    if (refs.length) docs.push({ path, text, refs });
  }
  return docs;
}

function scanDocs(docs: { path: string; refs: MdzipWebImageReference[] }[]): MdzipWebImageScan {
  const urls: string[] = [];
  const badges: string[] = [];
  const documents: string[] = [];
  for (const doc of docs) {
    let uses = false;
    for (const ref of doc.refs) {
      const list = ref.badge ? badges : urls;
      if (!ref.badge) uses = true;
      if (!list.includes(ref.url)) list.push(ref.url);
    }
    if (uses) documents.push(doc.path);
  }
  return { urls, badges, documents };
}

/** Counts the web images in an .mdz's Markdown documents. Reads only the archive; contacts nothing. */
export async function scanArchiveWebImages(bytes: Uint8Array): Promise<MdzipWebImageScan> {
  const archive = await MdzArchiveCore.open(bytes);
  return scanDocs(await readMarkdownDocuments(archive));
}

/** Counts the web images in one Markdown text. Contacts nothing. */
export function scanMarkdownWebImages(markdown: string): MdzipWebImageScan {
  return scanDocs([{ path: '', refs: findWebImages(markdown) }]);
}

export interface MdzipWebImageDownloadOptions {
  /** Archive folder the images go in. Default `images`. */
  folder?: string;
  /**
   * Record where each copied image came from, in the manifest's
   * `assetSources` field (archive path → `{ url, retrieved }`). Default true.
   */
  recordSources?: boolean;
  /** Most images to download. Default 200. */
  maxImages?: number;
  /** Largest one image may be, in bytes. Default 20 MB. The host should stop reading sooner. */
  maxImageBytes?: number;
  /** Most all images together may be, in bytes. Default 100 MB. */
  maxTotalBytes?: number;
  /** Downloads at a time. Default 4. */
  concurrency?: number;
  signal?: AbortSignal;
  onProgress?: (progress: { done: number; total: number }) => void;
  /** For tests. */
  now?: () => Date;
}

export interface MdzipWebImageDownloadResult {
  /** The new archive, or the original bytes when nothing was added or it was canceled. */
  bytes: Uint8Array;
  added: { url: string; path: string }[];
  failed: { url: string; reason: MdzipWebImageFailureReason; status?: number }[];
  /** Badge URLs left as links on purpose. */
  badges: string[];
  canceled: boolean;
}

export const MDZIP_WEB_IMAGE_LIMITS = Object.freeze({
  maxImages: 200,
  maxImageBytes: 20 * 1024 * 1024,
  maxTotalBytes: 100 * 1024 * 1024,
  concurrency: 4,
});

function baseNameFor(url: string): string {
  let segment = '';
  try {
    const parsed = new URL(url);
    segment = parsed.pathname.split('/').filter(Boolean).pop() ?? '';
    try { segment = decodeURIComponent(segment); } catch { /* keep as-is */ }
  } catch { /* fall through */ }
  const stem = segment.replace(/\.[a-z0-9]{1,5}$/i, '');
  const safe = stem
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 60)
    .replace(/[-.]+$/g, '');
  return safe || 'image';
}

function relativeFrom(documentPath: string, target: string): string {
  const depth = documentPath.split('/').length - 1;
  return '../'.repeat(depth) + target;
}

/**
 * Downloads an .mdz's web images (through the host's `fetchImage`) into
 * `images/`, rewrites every use to the packaged copy, and returns the new
 * archive. Badges and anything that fails keep their links. Each URL is
 * fetched once. Nothing changes if it's canceled.
 */
export async function downloadWebImagesIntoArchive(
  bytes: Uint8Array,
  fetchImage: MdzipWebImageFetcher,
  options: MdzipWebImageDownloadOptions = {}
): Promise<MdzipWebImageDownloadResult> {
  const folder = (options.folder ?? 'images').replace(/^\/+|\/+$/g, '') || 'images';
  const maxImages = options.maxImages ?? MDZIP_WEB_IMAGE_LIMITS.maxImages;
  const maxImageBytes = options.maxImageBytes ?? MDZIP_WEB_IMAGE_LIMITS.maxImageBytes;
  const maxTotalBytes = options.maxTotalBytes ?? MDZIP_WEB_IMAGE_LIMITS.maxTotalBytes;
  const concurrency = Math.max(1, options.concurrency ?? MDZIP_WEB_IMAGE_LIMITS.concurrency);
  const recordSources = options.recordSources ?? true;
  const now = options.now ?? (() => new Date());

  const archive = await MdzArchiveCore.open(bytes);
  const docs = await readMarkdownDocuments(archive);
  const scan = scanDocs(docs);
  const failed: MdzipWebImageDownloadResult['failed'] = [];
  const unchanged = (canceled: boolean): MdzipWebImageDownloadResult => ({ bytes, added: [], failed, badges: scan.badges, canceled });

  const wanted: string[] = [];
  for (const url of scan.urls) {
    if (!/^https:\/\//i.test(url)) failed.push({ url, reason: 'not-https' });
    else if (wanted.length >= maxImages) failed.push({ url, reason: 'too-many' });
    else wanted.push(url);
  }

  const downloaded = new Map<string, { bytes: Uint8Array; type: MdzipSniffedImage }>();
  let totalBytes = 0;
  let done = 0;
  options.onProgress?.({ done, total: wanted.length });
  const queue = [...wanted];
  const worker = async () => {
    for (let url = queue.shift(); url !== undefined; url = queue.shift()) {
      if (options.signal?.aborted) return;
      let result: MdzipWebImageFetchResult;
      try {
        result = await fetchImage(url, { signal: options.signal });
      } catch {
        result = { ok: false, reason: options.signal?.aborted ? 'timeout' : 'network' };
      }
      if (options.signal?.aborted) return;
      if (!result.ok) {
        failed.push({ url, reason: result.reason, ...(result.status !== undefined ? { status: result.status } : {}) });
      } else if (result.bytes.length > maxImageBytes) {
        failed.push({ url, reason: 'too-large' });
      } else {
        const type = sniffImageType(result.bytes);
        if (!type) failed.push({ url, reason: 'not-image' });
        else if (totalBytes + result.bytes.length > maxTotalBytes) failed.push({ url, reason: 'total-too-large' });
        else {
          totalBytes += result.bytes.length;
          downloaded.set(url, { bytes: result.bytes, type });
        }
      }
      done += 1;
      options.onProgress?.({ done, total: wanted.length });
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, wanted.length) }, worker));
  if (options.signal?.aborted) return unchanged(true);

  // Keep the result's failures in the document's order, not finish order.
  const order = new Map(scan.urls.map((url, index) => [url, index]));
  failed.sort((a, b) => (order.get(a.url) ?? 0) - (order.get(b.url) ?? 0));
  if (!downloaded.size) return unchanged(false);

  const taken = new Set(archive.listPaths().map((path) => path.toLowerCase()));
  const added: MdzipWebImageDownloadResult['added'] = [];
  const writes: { path: string; content: Uint8Array | string }[] = [];
  const pathFor = new Map<string, string>();
  for (const url of scan.urls) {
    const image = downloaded.get(url);
    if (!image) continue;
    const base = baseNameFor(url);
    let path = `${folder}/${base}.${image.type.extension}`;
    for (let n = 2; taken.has(path.toLowerCase()); n++) path = `${folder}/${base}-${n}.${image.type.extension}`;
    taken.add(path.toLowerCase());
    pathFor.set(url, path);
    added.push({ url, path });
    writes.push({ path, content: image.bytes });
  }

  for (const doc of docs) {
    const replacements = new Map<string, string>();
    for (const [url, path] of pathFor) replacements.set(url, relativeFrom(doc.path, path));
    const next = rewriteWebImages(doc.text, doc.refs, replacements);
    if (next !== doc.text) writes.push({ path: doc.path, content: next });
  }

  let manifest: MdzManifest | undefined;
  if (recordSources) {
    const current = (await archive.readManifest()) ?? ({} as MdzManifest);
    const retrieved = now().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const previous = (current as { assetSources?: unknown }).assetSources;
    const sources: Record<string, unknown> = previous && typeof previous === 'object' && !Array.isArray(previous)
      ? { ...(previous as Record<string, unknown>) }
      : {};
    for (const item of added) sources[item.path] = { url: item.url, retrieved };
    manifest = { ...current, assetSources: sources } as MdzManifest;
  }

  const result = await MdzArchiveCore.updateFiles(bytes, writes, [], manifest ? { manifest } : {});
  return {
    bytes: new Uint8Array(await result.blob.arrayBuffer()),
    added,
    failed,
    badges: scan.badges,
    canceled: false,
  };
}
