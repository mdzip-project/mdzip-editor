import { nfc, samePath } from '@mdzip/core-js';
import type { ArchiveEntry } from './archive-utils.js';
import { highlightMdzipCode } from '@mdzip/renderer';
import { MdzipRenderingService } from './rendering.js';
import type { MdzipPathType, MdzipWorkspaceMode, MdzipWorkspaceSnapshot } from './workspace.js';

const renderingService = new MdzipRenderingService();

export interface MdzipNavNode {
  name: string;
  path: string;
  children: MdzipNavNode[];
  entry?: ArchiveEntry;
}

export function buildMdzipNavTree(entries: ArchiveEntry[], entryPoint?: string): MdzipNavNode[] {
  const root: MdzipNavNode = { name: '', path: '', children: [] };
  const pinnedPaths = pinnedNavPaths(entryPoint);

  for (const entry of entries.slice().sort((a, b) => a.path.localeCompare(b.path))) {
    const parts = entry.path.split('/').filter(Boolean);
    let current = root;
    let path = '';

    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index] ?? '';
      path = path ? `${path}/${part}` : part;
      const isFile = index === parts.length - 1;

      if (isFile) {
        current.children.push({ name: part, path, children: [], entry });
      } else {
        let child = current.children.find((node) => !node.entry && node.name === part);
        if (!child) {
          child = { name: part, path, children: [] };
          current.children.push(child);
        }
        current = child;
      }
    }
  }

  sortNavNodeTree(root, pinnedPaths);
  return root.children;
}

export function canEditMdzipPath(
  pathType: MdzipPathType,
  archivePath: string,
  mode: MdzipWorkspaceMode = 'editable'
): boolean {
  // manifest.json too (#68): the editor validates it and blocks saving an invalid one.
  return mode !== 'read-only'
    && (pathType === 'markdown' || pathType === 'text')
    && archivePath !== '';
}

export function isMdzipManifestPath(path: string): boolean {
  return path.toLowerCase().split('/').pop() === 'manifest.json';
}

export function isOrphanedMdzipAsset(entry: ArchiveEntry, state: MdzipWorkspaceSnapshot): boolean {
  if (!entry.isImage) {
    return false;
  }
  return state.content.orphanedAssetPaths.some((path) => samePath(path, entry.path));
}

export function mdzipEntryIconLabel(entry: ArchiveEntry): string {
  if (entry.isMarkdown) return '';
  if (isMdzipManifestPath(entry.path)) return '{}';
  if (entry.isImage) return 'IMG';
  return 'TXT';
}

export function mdzipEntryIconKind(entry: ArchiveEntry): 'markdown' | 'manifest' | 'image' | 'file' {
  if (entry.isMarkdown) return 'markdown';
  if (isMdzipManifestPath(entry.path)) return 'manifest';
  if (entry.isImage) return 'image';
  return 'file';
}

export function renderMdzipPreviewHtml(state: MdzipWorkspaceSnapshot): string {
  if (state.currentPathType === 'image') {
    const src = state.content.images.get(state.currentPath) ?? '';
    return src
      ? `<div class="asset-preview-wrap"><img class="asset-preview-image" src="${src}" alt="${escapeHtml(state.currentPath)}"></div>`
      : `<div class="asset-preview-empty">Image preview unavailable for ${escapeHtml(state.currentPath)}.</div>`;
  }

  if (state.currentPathType === 'binary') {
    return `<div class="asset-preview-empty">Binary file preview unavailable for ${escapeHtml(state.currentPath)}.</div>`;
  }

  if (state.currentPathType === 'text') {
    return renderPlainTextPreview(state.currentPath, state.currentText);
  }

  const rewritten = rewriteMdzipImageSources(state.currentText, state.content.images);
  return renderingService.render({ markdown: rewritten }).html;
}

// Languages the preview colors a text file in, by extension (all of them
// registered with highlight.js in @mdzip/renderer).
const TEXT_PREVIEW_LANGUAGES: Record<string, string> = {
  json: 'json', css: 'css', js: 'javascript', mjs: 'javascript', cjs: 'javascript',
  ts: 'typescript', mts: 'typescript', cts: 'typescript', tsx: 'tsx', jsx: 'javascript',
  yaml: 'yaml', yml: 'yaml', xml: 'xml', svg: 'xml', html: 'html', htm: 'html',
  py: 'python', sh: 'bash', bash: 'bash', sql: 'sql', rs: 'rust', go: 'go', java: 'java',
  cs: 'csharp', cpp: 'cpp', cc: 'cpp', h: 'cpp', hpp: 'cpp'
};

// Past this size a file is shown uncolored: highlighting it would hold up the preview.
const TEXT_PREVIEW_HIGHLIGHT_LIMIT = 512 * 1024;

/** A text file shown as-is in the preview, colored by its extension when it's a known language. */
export function renderPlainTextPreview(path: string, text: string): string {
  const extension = path.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
  const language = TEXT_PREVIEW_LANGUAGES[extension];
  const highlighted = language && text.length <= TEXT_PREVIEW_HIGHLIGHT_LIMIT
    ? highlightMdzipCode(text, language)
    : null;
  const languageClass = highlighted ? ` language-${language}` : '';
  return `<pre class="plain-text-preview${languageClass}"><code${highlighted ? ' class="hljs"' : ''}>${highlighted ?? escapeHtml(text)}</code></pre>`;
}

// True for a link that could plausibly point somewhere on disk relative to
// the current document — false for a URL with its own scheme (http:,
// mailto:, etc.), a protocol-relative href, a bare "#fragment", or an empty
// href. Shared by resolveMdzipArchiveLinkTarget (archive-internal resolution)
// and the preview's click handler (deciding whether a link that didn't
// resolve internally is a candidate for MdzipWorkspaceViewOptions'
// onUnresolvedLinkClick, vs. a plain external URL best left alone).
export function isMdzipWorkspaceRelativeLink(href: string): boolean {
  const cleanHref = href.trim();
  if (!cleanHref || cleanHref.startsWith('#')) {
    return false;
  }
  return !(/^[a-z][a-z0-9+.-]*:/i.test(cleanHref) || cleanHref.startsWith('//'));
}

// True for an href with its own URL scheme (`https:`, `mailto:`, `vscode:`,
// ...) or a protocol-relative `//host` href — anything that points outside
// both the archive and the surrounding workspace.
export function isMdzipExternalLink(href: string): boolean {
  const cleanHref = href.trim();
  return /^[a-z][a-z0-9+.-]*:/i.test(cleanHref) || cleanHref.startsWith('//');
}

// The links `MdzipExternalLinkPolicy` applies to when the host supplies no
// `predicate`: web and mail links only, so app-specific schemes a host
// handles itself (`vscode:`, `command:`, ...) keep their plain behavior.
export function isMdzipDefaultPolicyExternalLink(href: string): boolean {
  return /^(?:https?:|mailto:|\/\/)/i.test(href.trim());
}

export type MdzipLinkKind = 'anchor' | 'document' | 'relative' | 'external';

export interface MdzipParsedLink {
  kind: MdzipLinkKind;
  /** The href with any `#fragment` removed (empty for a bare `#fragment`). */
  path: string;
  /** The percent-decoded `#fragment`, without the `#`; `null` when there is none. */
  anchor: string | null;
  /** Archive path of the Markdown document the link opens, for `kind: 'document'`. */
  targetPath: string | null;
}

/**
 * Classifies a preview link the way the preview's click handling does:
 * `anchor` (a bare `#fragment` within the current document), `document`
 * (another Markdown document inside this archive), `relative` (relative,
 * but not to an archive Markdown document — out to the surrounding
 * workspace or repo, or to a non-Markdown entry), or `external` (has its
 * own URL scheme or is protocol-relative).
 */
export function parseMdzipLink(
  href: string,
  currentPath: string,
  entries: readonly ArchiveEntry[]
): MdzipParsedLink {
  const cleanHref = href.trim();
  const hashIndex = cleanHref.indexOf('#');
  const path = hashIndex >= 0 ? cleanHref.slice(0, hashIndex) : cleanHref;
  let anchor: string | null = null;
  if (hashIndex >= 0) {
    const rawAnchor = cleanHref.slice(hashIndex + 1);
    try {
      anchor = decodeURIComponent(rawAnchor);
    } catch {
      anchor = rawAnchor;
    }
  }
  if (cleanHref.startsWith('#')) {
    return { kind: 'anchor', path: '', anchor, targetPath: null };
  }
  if (isMdzipExternalLink(cleanHref)) {
    return { kind: 'external', path, anchor, targetPath: null };
  }
  let targetPath: string | null = null;
  try {
    targetPath = resolveMdzipArchiveLinkTarget(cleanHref, currentPath, entries);
  } catch {
    // Malformed percent-encoding — not resolvable inside the archive.
  }
  return { kind: targetPath ? 'document' : 'relative', path, anchor, targetPath };
}

export function resolveMdzipArchiveLinkTarget(
  href: string,
  currentPath: string,
  entries: readonly ArchiveEntry[]
): string | null {
  const target = resolveMdzipArchiveLinkEntry(href, currentPath, entries);
  return target?.isMarkdown ? target.path : null;
}

/**
 * The archive entry a relative link points to, of any kind (a picture, a PDF,
 * a Markdown document), or null when it points outside the archive or to
 * nothing in it. {@link resolveMdzipArchiveLinkTarget} is the same for
 * Markdown documents only.
 */
export function resolveMdzipArchiveLinkEntry(
  href: string,
  currentPath: string,
  entries: readonly ArchiveEntry[]
): ArchiveEntry | null {
  if (!isMdzipWorkspaceRelativeLink(href)) {
    return null;
  }
  const cleanHref = href.trim();

  const withoutHash = cleanHref.split('#')[0] ?? '';
  const withoutQuery = withoutHash.split('?')[0] ?? '';
  const decoded = decodeURIComponent(withoutQuery).replace(/^<|>$/g, '').replace(/\\/g, '/');
  if (!decoded || decoded.endsWith('/')) {
    return null;
  }

  const baseDir = currentPath.includes('/')
    ? currentPath.slice(0, currentPath.lastIndexOf('/') + 1)
    : '';
  const candidate = normalizeArchiveLinkPath(decoded.startsWith('/') ? decoded.slice(1) : `${baseDir}${decoded}`);
  if (!candidate) {
    return null;
  }

  // Case-sensitive after NFC (spec 1.2.0 §5.4.1).
  return entries.find((entry) => samePath(entry.path, candidate)) ?? null;
}

export function highlightMdzipMarkdownSource(source: string): string {
  const lines = source.split('\n');
  let inFence = false;

  return lines.map((line) => {
    const fenceMatch = line.match(/^(\s*)(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      inFence = !inFence;
      return `${escapeHtml(fenceMatch[1] ?? '')}<span class="md-syntax-marker">${escapeHtml(fenceMatch[2] ?? '')}</span><span class="md-syntax-fence">${escapeHtml(fenceMatch[3] ?? '')}</span>`;
    }

    if (inFence) {
      return `<span class="md-syntax-code">${escapeHtml(line)}</span>`;
    }

    const headingMatch = line.match(/^(\s{0,3})(#{1,6})(\s+.*)?$/);
    if (headingMatch) {
      return `${escapeHtml(headingMatch[1] ?? '')}<span class="md-syntax-marker">${escapeHtml(headingMatch[2] ?? '')}</span><span class="md-syntax-heading">${highlightMarkdownInline(headingMatch[3] ?? '')}</span>`;
    }

    const quoteMatch = line.match(/^(\s{0,3}>+)(\s?.*)$/);
    if (quoteMatch) {
      return `<span class="md-syntax-quote">${escapeHtml(quoteMatch[1] ?? '')}</span>${highlightMarkdownInline(quoteMatch[2] ?? '')}`;
    }

    const ruleMatch = line.match(/^(\s{0,3})([-*_])(?:\s*\2){2,}\s*$/);
    if (ruleMatch) {
      return `${escapeHtml(ruleMatch[1] ?? '')}<span class="md-syntax-rule">${escapeHtml(line.slice((ruleMatch[1] ?? '').length))}</span>`;
    }

    const listMatch = line.match(/^(\s*)([-+*]|\d+[.)])(\s+)(.*)$/);
    if (listMatch) {
      return `${escapeHtml(listMatch[1] ?? '')}<span class="md-syntax-marker">${escapeHtml(listMatch[2] ?? '')}</span>${escapeHtml(listMatch[3] ?? '')}${highlightMarkdownInline(listMatch[4] ?? '')}`;
    }

    return highlightMarkdownInline(line);
  }).join('\n');
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function rewriteMdzipImageSources(markdown: string, images: Map<string, string>): string {
  return markdown.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (match, alt, rawPath) => {
    const clean = String(rawPath).replace(/^<|>$/g, '').split(/[?#]/)[0] ?? '';
    const decoded = decodeURIComponent(clean);
    const src = images.get(decoded) ?? images.get(decoded.replace(/^\.\//, ''));
    return src ? `![${alt}](${src})` : match;
  });
}

function sortNavNodeTree(node: MdzipNavNode, pinnedPaths: ReadonlyMap<string, number>): void {
  for (const child of node.children) {
    sortNavNodeTree(child, pinnedPaths);
  }
  node.children.sort((a, b) => sortNavNodes(a, b, pinnedPaths));
}

function sortNavNodes(a: MdzipNavNode, b: MdzipNavNode, pinnedPaths?: ReadonlyMap<string, number>): number {
  const pinnedA = pinnedRank(a, pinnedPaths);
  const pinnedB = pinnedRank(b, pinnedPaths);
  if (pinnedA !== undefined || pinnedB !== undefined) {
    return (pinnedA ?? Number.MAX_SAFE_INTEGER) - (pinnedB ?? Number.MAX_SAFE_INTEGER);
  }
  if (a.entry && !b.entry) return -1;
  if (!a.entry && b.entry) return 1;
  return a.name.localeCompare(b.name);
}

function pinnedNavPaths(entryPoint?: string): ReadonlyMap<string, number> {
  const pinned = new Map<string, number>();
  if (entryPoint) {
    pinned.set(nfc(entryPoint), 0);
  }
  pinned.set('manifest.json', 1);
  return pinned;
}

function pinnedRank(node: MdzipNavNode, pinnedPaths?: ReadonlyMap<string, number>): number | undefined {
  const direct = pinnedPaths?.get(node.entry ? nfc(node.entry.path) : '');
  if (direct !== undefined) {
    return direct;
  }
  let best: number | undefined;
  for (const child of node.children) {
    const childRank = pinnedRank(child, pinnedPaths);
    if (childRank !== undefined && (best === undefined || childRank < best)) {
      best = childRank;
    }
  }
  return best;
}

/**
 * Where a relative link that climbs above the archive root leads, as a path
 * relative to the folder that holds the `.mdz` (spec 1.2.0 §9.4: the archive
 * root is a virtual folder where the `.mdz` file is, so its parent is that
 * folder). `../../videos/reel.mp4` from `index.md` gives `../videos/reel.mp4`;
 * `../notes.md` gives `notes.md`. Null for a link that stays inside the
 * archive, an external or in-page link, or one that can't be decoded.
 */
export function mdzipOutsideArchivePath(href: string, currentPath: string): string | null {
  if (!isMdzipWorkspaceRelativeLink(href)) {
    return null;
  }
  const withoutQuery = (href.trim().split('#')[0] ?? '').split('?')[0] ?? '';
  let decoded: string;
  try {
    decoded = decodeURIComponent(withoutQuery).replace(/^<|>$/g, '').replace(/\\/g, '/');
  } catch {
    return null;
  }
  if (!decoded || decoded.startsWith('/')) {
    return null;
  }
  const parts = currentPath.includes('/') ? currentPath.slice(0, currentPath.lastIndexOf('/')).split('/') : [];
  let above = 0;
  for (const part of decoded.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (parts.length) parts.pop();
      else above += 1;
      continue;
    }
    parts.push(part);
  }
  if (above === 0 || !parts.length) {
    return null;
  }
  // The first step above the root reaches the folder that holds the .mdz.
  return [...Array<string>(above - 1).fill('..'), ...parts].join('/');
}

function normalizeArchiveLinkPath(path: string): string | null {
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (!part || part === '.') {
      continue;
    }
    if (part === '..') {
      if (!parts.length) {
        return null;
      }
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return parts.join('/');
}

function highlightMarkdownInline(line: string): string {
  const pattern = /(!?\[[^\]\n]+\]\([^) \n]+(?:\s+"[^"]*")?\)|`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_)/g;
  let output = '';
  let index = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(line)) !== null) {
    output += escapeHtml(line.slice(index, match.index));
    const token = match[0];
    if (token.startsWith('![')) {
      output += tokenSpan('md-syntax-image', token);
    } else if (token.startsWith('[')) {
      output += tokenSpan('md-syntax-link', token);
    } else if (token.startsWith('`')) {
      output += tokenSpan('md-syntax-code', token);
    } else {
      output += tokenSpan('md-syntax-emphasis', token);
    }
    index = pattern.lastIndex;
  }

  output += escapeHtml(line.slice(index));
  return output;
}

function tokenSpan(className: string, token: string): string {
  return `<span class="${className}">${escapeHtml(token)}</span>`;
}
