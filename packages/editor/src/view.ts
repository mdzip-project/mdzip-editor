import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { linter, type Diagnostic } from '@codemirror/lint';
import { HighlightStyle, bracketMatching, foldGutter, foldKeymap, syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { closeSearchPanel, openSearchPanel, search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, Prec, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  WidgetType,
  dropCursor,
  keymap,
  highlightWhitespace,
  lineNumbers,
  type DecorationSet,
  type ViewUpdate
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import {
  Bold,
  CaseSensitive,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  ClipboardType,
  Code,
  Columns2,
  Copy,
  Eraser,
  Eye,
  File,
  FileBraces,
  FileImage,
  Folder,
  FolderOpen,
  Hash,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Heading5,
  Heading6,
  Highlighter,
  ImagePlus,
  Info,
  Italic,
  Link2Off,
  Link,
  List,
  ListOrdered,
  CornerDownLeft,
  Monitor,
  Moon,
  PackagePlus,
  PanelLeft,
  Pilcrow,
  Quote,
  Save,
  Scissors,
  Search,
  SpellCheck,
  SquareCode,
  SquarePen,
  Strikethrough,
  Braces,
  Text,
  TableOfContents,
  Sun,
  TextSelect,
  X,
  ZoomIn
} from 'lucide';
import { samePath, type MdzWorkspace, type MdzWorkspaceAsset } from '@mdzip/core-js';
import { browserClipboardHasImage, readBrowserClipboardImage } from './browser.js';
import {
  buildPackedArchiveBytes,
  isMarkdownArchivePath,
  resolveMarkdownEntryPoint
} from './archive-utils.js';
import {
  MdzipAssetSession,
  mdzipArchiveSourceId,
  sniffImageSize,
  type MdzipAssetCache
} from './asset-cache.js';
import { MD_MARKDOWN_ICON, type LucideIconNode } from './icons/md-markdown.js';
import {
  PAGE_WIDTH_DEFAULT_ICON,
  PAGE_WIDTH_FULL_ICON,
  PAGE_WIDTH_NARROW_ICON,
  PAGE_WIDTH_WIDE_ICON
} from './icons/page-width.js';
import { MDZIP_RUNTIME_LIBRARIES } from './library-info.js';
import type {
  MdzipDocumentChangeEvent,
  MdzipEditorSnapshot,
  MdzipPathType,
  MdzipRemoveAssetOptions,
  MdzipWorkspaceOpenOptions
} from './workspace.js';
import {
  MdzipManifestInvalidError,
  MdzipWorkspaceService,
  extensionForMime,
  normalizeArchivePath,
  relativeArchivePath
} from './workspace.js';
import {
  buildMdzipNavTree,
  canEditMdzipPath,
  escapeHtml,
  isOrphanedMdzipAsset,
  mdzipEntryIconKind,
  isMdzipManifestPath,
  isMdzipDefaultPolicyExternalLink,
  isMdzipExternalLink,
  isMdzipWorkspaceRelativeLink,
  parseMdzipLink,
  mdzipOutsideArchivePath,
  resolveMdzipArchiveLinkEntry,
  renderMdzipPreviewHtml,
  type MdzipLinkKind,
  type MdzipParsedLink,
  type MdzipNavNode
} from './workspace-view.js';
import { collectMdzipHeadings } from '@mdzip/renderer';
import {
  describeMdzipJsonValidity,
  formatMdzipJsonText,
  isMdzipJsonPath,
  isMdzipRootManifestPath,
  setMdzipJsonMember,
  type MdzipJsonValidity
} from './json-validation.js';
import { MdzipManifestForm } from './manifest-form.js';
import { mapScrollPosition, type ScrollAnchor } from './scroll-anchors.js';
import { zipSync, type Zippable } from 'fflate';
import {
  collectFindText,
  findMatches,
  findPattern,
  findRange,
  setFindHighlights,
  type FindText
} from './preview-find.js';
import { MATH_SELECTOR, mathMarkdown, replaceMathWithMarkdown, textWithMath } from './math-source.js';
import { isMdzipVideoPath, MDZIP_BLOCK_ATTRIBUTE, parseMdzipMediaTime, stripMdzipBlockMarks } from '@mdzip/renderer';
import {
  holdPreviewMediaSources,
  mountPreviewVideos,
  PREVIEW_MEDIA_SOURCE_ATTRIBUTE,
  PREVIEW_POSTER_SOURCE_ATTRIBUTE,
  seekPreviewVideo,
  VIDEO_BAR_CLASS,
  VIDEO_FRAME_CLASS,
  type MdzipOutsideVideo,
  type MdzipPreviewVideoAction
} from './video-preview.js';
export type { MdzipOutsideVideo } from './video-preview.js';
import {
  createMdzipHeadingOutline,
  type MdzipHeadingOutline,
  type MdzipOutlineHeading
} from './heading-outline.js';
import { escapeMarkdownImageAlt, findImageReferenceAtOffset, formatImageEditMarkdown } from './image-edit.js';
import {
  MdzipRenderingService,
  defaultSafeMarkdownRenderer,
  groupTokensIntoChunks,
  chunkSourceKey,
  collectMdzipHeadingIds,
  MDZIP_HEADING_ID_PREFIX,
  tokenEmbedsImage,
  tokenIsHeading,
  type MdzipEntryRenderContext,
  type MdzipEntryRenderHandle,
  type MdzipEntryRenderer,
  type MdzipMarkdownRenderContext,
  type MdzipMarkdownRenderer,
  type MdzipMarkdownRenderExtension,
  type MdzipRenderHandle,
  type MdzipChunkOptions,
  type Token
} from './rendering.js';
import { mdzipFrontMatterExtension, type MdzipFrontMatterOptions } from './front-matter-extension.js';
import { frontMatterBlockText } from './front-matter.js';
import { WORKSPACE_CSS } from './view-css.js';
import { INLINE_SVG_SHADOW_CSS } from './svg-inline.js';
import type { MdzipWorkspaceSnapshot } from './workspace.js';

const STYLE_ATTR = 'data-mdzip-ws-styles';

const IMAGE_EXTENSIONS = /\.(jpg|jpeg|png|gif|webp|svg|bmp|ico|tiff?)$/i;
const isImageFile = (path: string) => IMAGE_EXTENSIONS.test(path);

function isThenable<T>(value: T | Promise<T> | void): value is Promise<T> {
  return typeof (value as { then?: unknown } | null | undefined)?.then === 'function';
}

function restoreAttribute(element: Element, name: string, value: string | null): void {
  if (value === null) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}

const NAV_ICON_CLASS = 'nav-lucide-icon';
const TOOLBAR_ICON_CLASS = 'toggle-icon';
const MANIFEST_ICON_HTML = lucideIcon(FileBraces, NAV_ICON_CLASS);
const MARKDOWN_ICON_HTML = lucideIcon(MD_MARKDOWN_ICON, NAV_ICON_CLASS);
const FOLDER_CLOSED_ICON_HTML = lucideIcon(Folder, NAV_ICON_CLASS);
const FOLDER_OPEN_ICON_HTML = lucideIcon(FolderOpen, NAV_ICON_CLASS);
const IMAGE_ICON_HTML = lucideIcon(FileImage, NAV_ICON_CLASS);
const FILE_ICON_HTML = lucideIcon(File, NAV_ICON_CLASS);
const ORPHAN_ICON_HTML = lucideIcon(Link2Off, '');
const SOURCE_EDIT_ICON_HTML = lucideIcon(SquarePen, TOOLBAR_ICON_CLASS);
const IMAGE_EDIT_AFFORDANCE_ICON_HTML = lucideIcon(SquarePen, 'mdzip-image-edit-affordance-icon');
const SOURCE_MARKDOWN_ICON_HTML = lucideIcon(Hash, TOOLBAR_ICON_CLASS);
const NAV_TOGGLE_ICON_HTML = lucideIcon(PanelLeft, `${TOOLBAR_ICON_CLASS} nav-toggle-icon`);
const CONVERT_TO_MDZ_ICON_HTML = lucideIcon(PackagePlus, `${TOOLBAR_ICON_CLASS} convert-mdz-icon`);
const PREVIEW_ICON_HTML = lucideIcon(Eye, TOOLBAR_ICON_CLASS);
const SPLIT_ICON_HTML = lucideIcon(Columns2, TOOLBAR_ICON_CLASS);
const SAVE_ICON_HTML = lucideIcon(Save, TOOLBAR_ICON_CLASS);
const SEARCH_ICON_HTML = lucideIcon(Search, TOOLBAR_ICON_CLASS);
const FIND_ICON_CLASS = 'preview-find-icon';
const FIND_PREVIOUS_ICON_HTML = lucideIcon(ChevronUp, FIND_ICON_CLASS);
const FIND_NEXT_ICON_HTML = lucideIcon(ChevronDown, FIND_ICON_CLASS);
const FIND_CASE_ICON_HTML = lucideIcon(CaseSensitive, FIND_ICON_CLASS);
const FIND_CLOSE_ICON_HTML = lucideIcon(X, FIND_ICON_CLASS);
const OUTLINE_ICON_HTML = lucideIcon(TableOfContents, TOOLBAR_ICON_CLASS);
// The outline button while the panel shows: a page with the outline's column,
// and its lines, on the side the panel is on. (Not Lucide's panel-left: that's
// the contents pane's button.)
const OUTLINE_SIDE_ICON = (side: MdzipOutlinePosition): LucideIconNode => {
  const divider = side === 'left' ? 11 : 13;
  const [from, to] = side === 'left' ? [5.5, 8.5] : [15.5, 18.5];
  return [
    ['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }],
    ['path', { d: `M${divider} 3v18` }],
    ...[8, 12, 16].map((y): [string, Record<string, number | string>] => ['path', { d: `M${from} ${y}h${to - from}` }])
  ];
};
const OUTLINE_LEFT_ICON_HTML = lucideIcon(OUTLINE_SIDE_ICON('left'), `${TOOLBAR_ICON_CLASS} outline-side-icon`);
const OUTLINE_RIGHT_ICON_HTML = lucideIcon(OUTLINE_SIDE_ICON('right'), `${TOOLBAR_ICON_CLASS} outline-side-icon`);
const WHITESPACE_ICON_HTML = lucideIcon(Pilcrow, TOOLBAR_ICON_CLASS);
const FORMAT_JSON_ICON_HTML = lucideIcon(Braces, TOOLBAR_ICON_CLASS);
const ZOOM_ICON_HTML = lucideIcon(ZoomIn, TOOLBAR_ICON_CLASS);
const DARK_THEME_ICON_HTML = lucideIcon(Moon, TOOLBAR_ICON_CLASS);
const LIGHT_THEME_ICON_HTML = lucideIcon(Sun, TOOLBAR_ICON_CLASS);
const SYSTEM_THEME_ICON_HTML = lucideIcon(Monitor, TOOLBAR_ICON_CLASS);
const PAGE_WIDTH_NARROW_ICON_HTML = lucideIcon(PAGE_WIDTH_NARROW_ICON, TOOLBAR_ICON_CLASS);
const PAGE_WIDTH_DEFAULT_ICON_HTML = lucideIcon(PAGE_WIDTH_DEFAULT_ICON, TOOLBAR_ICON_CLASS);
const PAGE_WIDTH_WIDE_ICON_HTML = lucideIcon(PAGE_WIDTH_WIDE_ICON, TOOLBAR_ICON_CLASS);
const PAGE_WIDTH_FULL_ICON_HTML = lucideIcon(PAGE_WIDTH_FULL_ICON, TOOLBAR_ICON_CLASS);
const FORMAT_ICON_CLASS = 'format-icon';
const BOLD_ICON_HTML = lucideIcon(Bold, FORMAT_ICON_CLASS);
const ITALIC_ICON_HTML = lucideIcon(Italic, FORMAT_ICON_CLASS);
const STRIKE_ICON_HTML = lucideIcon(Strikethrough, FORMAT_ICON_CLASS);
const HEADING_ICON_HTML = lucideIcon(Heading1, FORMAT_ICON_CLASS);
const BULLET_LIST_ICON_HTML = lucideIcon(List, FORMAT_ICON_CLASS);
const ORDERED_LIST_ICON_HTML = lucideIcon(ListOrdered, FORMAT_ICON_CLASS);
const CODE_ICON_HTML = lucideIcon(Code, FORMAT_ICON_CLASS);
const QUOTE_ICON_HTML = lucideIcon(Quote, FORMAT_ICON_CLASS);
const LINE_BREAK_ICON_HTML = lucideIcon(CornerDownLeft, FORMAT_ICON_CLASS);
const LINK_ICON_HTML = lucideIcon(Link, FORMAT_ICON_CLASS);
const IMAGE_FORMAT_ICON_HTML = lucideIcon(ImagePlus, FORMAT_ICON_CLASS);
const CHEVRON_ICON_HTML = lucideIcon(ChevronDown, 'format-chevron');
const INFO_ICON_HTML = lucideIcon(Info, 'document-info-icon');
const CODE_BLOCK_ICON_CLASS = 'mdzip-code-block-icon';
const CODE_BLOCK_COPY_ICON_HTML = lucideIcon(Copy, CODE_BLOCK_ICON_CLASS);
const CODE_BLOCK_COPIED_ICON_HTML = lucideIcon(Check, CODE_BLOCK_ICON_CLASS);
const CODE_BLOCK_COLLAPSE_ICON_HTML = lucideIcon(ChevronDown, CODE_BLOCK_ICON_CLASS);
// Below this, collapsing (240px / ~12 visible lines) would have no visible
// effect, so the collapse button isn't shown at all rather than appearing to
// do nothing when clicked.
const CODE_BLOCK_COLLAPSIBLE_MIN_LINES = 15;
// Blocks taller than this start collapsed; still manually expandable either way.
const CODE_BLOCK_AUTO_COLLAPSE_LINES = 25;

// Leading icons for context-menu items (Obsidian-style icon column).
const MENU_ICON_CLASS = 'nav-menu-icon';
const MENU_CUT_ICON_HTML = lucideIcon(Scissors, MENU_ICON_CLASS);
const MENU_COPY_ICON_HTML = lucideIcon(Copy, MENU_ICON_CLASS);
const MENU_PASTE_ICON_HTML = lucideIcon(ClipboardPaste, MENU_ICON_CLASS);
const MENU_PASTE_PLAIN_ICON_HTML = lucideIcon(ClipboardType, MENU_ICON_CLASS);
const MENU_SELECT_ALL_ICON_HTML = lucideIcon(TextSelect, MENU_ICON_CLASS);
const MENU_SPELLCHECK_ICON_HTML = lucideIcon(SpellCheck, MENU_ICON_CLASS);
const MENU_BOLD_ICON_HTML = lucideIcon(Bold, MENU_ICON_CLASS);
const MENU_ITALIC_ICON_HTML = lucideIcon(Italic, MENU_ICON_CLASS);
const MENU_STRIKE_ICON_HTML = lucideIcon(Strikethrough, MENU_ICON_CLASS);
const MENU_CODE_ICON_HTML = lucideIcon(Code, MENU_ICON_CLASS);
const MENU_CODE_BLOCK_ICON_HTML = lucideIcon(SquareCode, MENU_ICON_CLASS);
const MENU_HIGHLIGHT_ICON_HTML = lucideIcon(Highlighter, MENU_ICON_CLASS);
const MENU_BULLET_LIST_ICON_HTML = lucideIcon(List, MENU_ICON_CLASS);
const MENU_ORDERED_LIST_ICON_HTML = lucideIcon(ListOrdered, MENU_ICON_CLASS);
const MENU_QUOTE_ICON_HTML = lucideIcon(Quote, MENU_ICON_CLASS);
const MENU_LINE_BREAK_ICON_HTML = lucideIcon(CornerDownLeft, MENU_ICON_CLASS);
const MENU_IMAGE_ICON_HTML = lucideIcon(ImagePlus, MENU_ICON_CLASS);
const MENU_LINK_ICON_HTML = lucideIcon(Link, MENU_ICON_CLASS);
const MENU_CLEAR_FORMAT_ICON_HTML = lucideIcon(Eraser, MENU_ICON_CLASS);
const MENU_HEADING_PARENT_ICON_HTML = lucideIcon(Heading1, MENU_ICON_CLASS);
// Lines of plain text: ¶ is the Show whitespace button's icon.
const MENU_PARAGRAPH_ICON_HTML = lucideIcon(Text, MENU_ICON_CLASS);
const MENU_CHEVRON_ICON_HTML = lucideIcon(ChevronRight, 'nav-menu-chevron');
const MENU_HEADING_ICON_HTML: Record<MdzipHeadingLevel, string> = {
  1: lucideIcon(Heading1, MENU_ICON_CLASS),
  2: lucideIcon(Heading2, MENU_ICON_CLASS),
  3: lucideIcon(Heading3, MENU_ICON_CLASS),
  4: lucideIcon(Heading4, MENU_ICON_CLASS),
  5: lucideIcon(Heading5, MENU_ICON_CLASS),
  6: lucideIcon(Heading6, MENU_ICON_CLASS)
};
const MENU_SEPARATOR_HTML = '<div class="nav-menu-separator" role="separator"></div>';
// Matches the submenu `min-width` in the CSS; used to decide left/right flyout.
const SUBMENU_ESTIMATED_WIDTH = 190;

// Curated default for the Code Block submenu — a usable subset rather than the
// full highlight.js language set. Hosts override via `codeBlockLanguages`.
export const DEFAULT_CODE_BLOCK_LANGUAGES: readonly MdzipCodeBlockLanguage[] = [
  { id: '', label: 'Plain Text' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'tsx', label: 'TSX / JSX' },
  { id: 'html', label: 'HTML' },
  { id: 'css', label: 'CSS' },
  { id: 'json', label: 'JSON' },
  { id: 'python', label: 'Python' },
  { id: 'csharp', label: 'C#' },
  { id: 'java', label: 'Java' },
  { id: 'cpp', label: 'C++' },
  { id: 'go', label: 'Go' },
  { id: 'rust', label: 'Rust' },
  { id: 'sql', label: 'SQL' },
  { id: 'bash', label: 'Shell' },
  { id: 'yaml', label: 'YAML' },
  { id: 'markdown', label: 'Markdown' }
];

// Recursively renders a context-menu item. An item carrying `submenu` becomes a
// hover/focus flyout parent (no action of its own); everything else is an
// actionable `[data-menu-action]` button handled by the shared click delegate.
function renderContextMenuItem(item: MdzipNavMenuItem): string {
  const icon = item.icon ?? '';
  const label = `<span class="nav-menu-label">${escapeHtml(item.label)}</span>`;
  if (item.submenu) {
    const children = item.submenu
      .map((child) => (child === null ? MENU_SEPARATOR_HTML : renderContextMenuItem(child)))
      .join('');
    return '<div class="nav-menu-submenu-wrap">'
      + '<button type="button" role="menuitem" aria-haspopup="true" class="nav-menu-parent">'
      + `${icon}${label}${MENU_CHEVRON_ICON_HTML}</button>`
      + `<div class="nav-context-submenu" role="menu">${children}</div></div>`;
  }
  const shortcut = item.shortcut
    ? `<span class="nav-menu-shortcut">${escapeHtml(item.shortcut)}</span>`
    : '';
  const disabledAttrs = item.disabled ? ' disabled aria-disabled="true"' : '';
  const tooltipAttr = item.tooltip ? ` data-tooltip="${escapeHtml(item.tooltip)}"` : '';
  return `<button type="button" role="menuitem" data-menu-action="${escapeHtml(item.action)}"${disabledAttrs}${tooltipAttr}>${icon}${label}${shortcut}</button>`;
}

function renderContextMenuItems(items: Array<MdzipNavMenuItem | null>): string {
  return items
    .map((item) => (item === null ? MENU_SEPARATOR_HTML : renderContextMenuItem(item)))
    .join('');
}

export type MdzipWorkspaceLayout = 'preview' | 'source' | 'split';
export type MdzipNavigationMode = 'editor' | 'host' | 'none';
export type MdzipColorScheme = 'light' | 'dark';
/**
 * A color scheme choice: `'light'`, `'dark'`, or `'system'`, which follows the
 * operating system's setting (`prefers-color-scheme`) and updates when it changes.
 */
export type MdzipColorSchemePreference = MdzipColorScheme | 'system';
/**
 * What the color scheme menu's System choice follows, for a host with its own
 * theme (VS Code's, say) instead of the operating system's setting. See
 * {@link MdzipWorkspaceViewOptions.systemColorScheme}.
 */
export interface MdzipSystemColorScheme {
  /** The host theme's current light/dark scheme. */
  colorScheme: MdzipColorScheme;
  /** The choice's name in the menu and tooltip, e.g. `'VS Code theme'`. Default `'System setting'`. */
  label?: string;
  /**
   * Trusted SVG markup for the choice's icon, sized like the other menu icons
   * (it isn't sanitized: pass only the host's own markup). Default: a monitor.
   */
  icon?: string;
}
export type MdzipHeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type MdzipImageHydrationAnimation = 'auto' | 'initial' | 'off';
export type MdzipImageInsertMode = 'markdown' | 'ask' | 'html';
export type MdzipImageInsertOutputMode = 'markdown' | 'html';
export type MdzipImageInsertSource = 'paste' | 'drop' | 'picker';
export type MdzipImagePosition = 'inline' | 'left' | 'center' | 'right' | 'wrap-left' | 'wrap-right';
export type MdzipToolbarDensity = 'comfortable' | 'compact' | 'dense';
export type MdzipContentDensity = 'comfortable' | 'compact';
/**
 * Preview reading-column width — the toolbar's page-width menu choices, or an
 * exact pixel `number`. `'narrow'` / `'default'` / `'wide'` are 650 / 900 /
 * 1200px at 100% zoom and scale with zoom; `'full'` removes the limit, so the
 * column fills the pane. A number is used exactly and doesn't scale. Unset
 * (the default) is the same as `'default'` — see
 * {@link MdzipWorkspaceView.setPreviewMaxWidth}.
 */
export type MdzipPreviewMaxWidth = number | MdzipPreviewWidthChoice;
/** The page-width menu's choices, in menu order. */
export type MdzipPreviewWidthChoice = 'narrow' | 'default' | 'wide' | 'full';

const PREVIEW_MAX_WIDTH_ALIASES: Record<'narrow' | 'default' | 'wide', number> = {
  narrow: 650,
  default: 900,
  wide: 1200,
};

/** The CSS value for --mdzip-preview-content-max-width, or undefined for the built-in default. */
function previewMaxWidthCss(value: MdzipPreviewMaxWidth | undefined): string | undefined {
  if (value === undefined || value === 'default') return undefined;
  if (typeof value === 'number') return `${value}px`;
  if (value === 'full') return 'none';
  return `calc(${PREVIEW_MAX_WIDTH_ALIASES[value]}px * var(--mdz-zoom, 1))`;
}

const PREVIEW_WIDTH_LABELS: Record<MdzipPreviewWidthChoice, string> = {
  narrow: 'Narrow',
  default: 'Default',
  wide: 'Wide',
  full: 'Full Width'
};

const PREVIEW_WIDTH_ICONS_HTML: Record<MdzipPreviewWidthChoice, string> = {
  narrow: PAGE_WIDTH_NARROW_ICON_HTML,
  default: PAGE_WIDTH_DEFAULT_ICON_HTML,
  wide: PAGE_WIDTH_WIDE_ICON_HTML,
  full: PAGE_WIDTH_FULL_ICON_HTML
};

export interface MdzipImageInsertRequest {
  fileName: string;
  mimeType: string;
  intrinsicWidth?: number;
  intrinsicHeight?: number;
  defaultAltText: string;
  source: MdzipImageInsertSource;
}

export interface MdzipImageInsertDecision {
  mode: MdzipImageInsertOutputMode;
  altText: string;
  width?: number;
  height?: number;
  position?: MdzipImagePosition;
}

export type MdzipImageInsertHandler =
  (request: MdzipImageInsertRequest) =>
    MdzipImageInsertDecision | null | undefined | Promise<MdzipImageInsertDecision | null | undefined>;

/**
 * Parsed from the image reference (Markdown or raw HTML) currently under an
 * edit-affordance click.
 */
export interface MdzipImageEditRequest {
  src: string;
  altText: string;
  width?: number;
  height?: number;
  position?: MdzipImagePosition;
  /** Which form the image is currently written in. */
  mode: MdzipImageInsertOutputMode;
}

/**
 * Host-owned async UI for editing an existing image's alt/size/position.
 * Invoked when the user clicks an existing image's edit affordance in the
 * source editor; returning `null`/`undefined` cancels, leaving the image
 * untouched. Reuses `MdzipImageInsertDecision` as its resolution shape.
 * Fully opt-in: with no `imageEditHandler` set, no affordance ever appears
 * and clicking an image does nothing — there is no built-in fallback dialog.
 */
export type MdzipImageEditHandler =
  (request: MdzipImageEditRequest) =>
    MdzipImageInsertDecision | null | undefined | Promise<MdzipImageInsertDecision | null | undefined>;

export type MdzipEditorCommand =
  | 'bold'
  | 'italic'
  | 'strikethrough'
  | 'highlight'
  | 'paragraph'
  | `heading-${MdzipHeadingLevel}`
  | 'bullet-list'
  | 'ordered-list'
  | 'inline-code'
  | 'code-block'
  | 'blockquote'
  | 'insert-line-break'
  | 'link'
  | 'insert-image';

export type MdzipConversionAction =
  | { kind: 'navigation' }
  | { kind: 'image-picker' }
  | { kind: 'image-file'; file: File; source?: MdzipImageInsertSource };

/** An image the host already has in hand and wants the editor's insert dialog for. */
export interface MdzipConversionImage {
  bytes: Uint8Array;
  /** Defaults to a guess from `fileName`. */
  mimeType?: string;
  fileName?: string;
  /** Pre-filled alt text; defaults to "Pasted image". */
  altText?: string;
}

export interface MdzipConversionContext {
  insertMarkdown(text: string): Promise<boolean>;
  convertToMdz(): Promise<boolean>;
  /**
   * Runs the same insert flow a `.mdz` paste gets — the `imageInsertHandler`,
   * or the built-in Markdown/HTML + alt text + size + alignment dialog when
   * `imageInsertMode` is `'ask'` — for an image the host is about to link to
   * a file it wrote itself. Resolves to `null` if the user cancels (write
   * nothing). Does not consume the context; pair with {@link formatImageInsert}.
   */
  promptImageInsert(image: MdzipConversionImage): Promise<MdzipImageInsertDecision | null>;
  /**
   * Formats a decision from {@link promptImageInsert} as text for
   * {@link insertMarkdown}: `![alt](src)` or an `<img>` (padded onto its own
   * block for HTML), using the selection captured when the hook fired. `src`
   * is written as given, so URL-encode it first if it contains spaces.
   */
  formatImageInsert(src: string, decision: MdzipImageInsertDecision): string;
}

/** One file the host already collected (e.g. from a folder picker). */
export interface MdzipPackFilesInput {
  path: string;
  bytes: Uint8Array;
}

export interface MdzipPackFilesRequest {
  files: readonly MdzipPackFilesInput[];
  /** Archive-relative paths of the .md/.markdown files among `files` (length > 1 whenever this fires). */
  markdownFiles: readonly string[];
  /** Default entry point the built-in dialog preselects. */
  suggestedEntryPoint: string;
}

export interface MdzipPackFilesDecision {
  mode: 'document' | 'project';
  entryPoint: string;
}

export interface MdzipPackFilesResult {
  mode: 'document' | 'project';
  entryPoint: string;
  archiveBytes: Uint8Array;
  /** True when the view already opened the archive in memory (document mode). */
  opened: boolean;
}

export interface MdzipPackFilesContext {
  applyDecision(decision: MdzipPackFilesDecision): Promise<MdzipPackFilesResult>;
}

export interface MdzipLibraryInfo {
  name: string;
  version: string;
  repositoryUrl?: string;
  description?: string;
}

type MdzipNavMenuTarget =
  | {
      kind: 'file';
      path: string;
      orphaned: boolean;
      isMarkdown: boolean;
      isEntryPoint: boolean;
      isImage: boolean;
      isManifest: boolean;
    }
  | { kind: 'directory'; path: string }
  // Several rows of the file tree, selected together (#69).
  | { kind: 'selection'; files: string[]; folders: string[] };

const HOST_FILE_ACTION_PREFIX = 'host:';

/** The data type carrying dropped file addresses, if the drag has one. */
function droppedUriListType(dataTransfer: DataTransfer | null | undefined): string | null {
  const types = dataTransfer?.types ?? [];
  for (const type of ['application/vnd.code.uri-list', 'text/uri-list']) {
    if (types.includes(type)) return type;
  }
  return null;
}

/** URIs from a uri-list: one per line, `#` lines are comments (RFC 2483). */
function parseUriList(text: string): string[] {
  return text.split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#'));
}



function fileActionTarget(target: Extract<MdzipNavMenuTarget, { kind: 'file' }>): MdzipFileActionTarget {
  return {
    path: target.path,
    isMarkdown: target.isMarkdown,
    isImage: target.isImage,
    isManifest: target.isManifest,
    isEntryPoint: target.isEntryPoint
  };
}

interface MdzipNavMenuItem {
  action: string;
  label: string;
  /** Pre-rendered leading icon SVG (see `MENU_*_ICON_HTML`). */
  icon?: string;
  /**
   * Right-aligned hint text (e.g. `Ctrl+X`). Usually a bound keyboard
   * shortcut, but also used on `disabled` rows to point at browser-native
   * behavior we deliberately don't intercept (e.g. `Shift+Right-Click`).
   */
  shortcut?: string;
  /** Renders as a non-interactive row — informational, no click action. */
  disabled?: boolean;
  /** Hover/focus tip, shown with the editor's own tooltip (`data-tooltip`). */
  tooltip?: string;
  /** When present, the item is a flyout parent rather than an action; null entries are separators. */
  submenu?: Array<MdzipNavMenuItem | null>;
}

type MdzipNameDialogMode = 'new-file' | 'new-folder' | 'rename';

export type MdzipControlPreset =
  | 'preview'
  | 'viewer'
  | 'standalone-editor'
  | 'hosted-editor'
  | 'custom';

export interface MdzipTitleControlPolicy {
  visible?: boolean;
  editable?: boolean;
}

export interface MdzipLayoutControlPolicy {
  enabled?: boolean;
  source?: boolean;
  split?: boolean;
  preview?: boolean;
}

export interface MdzipContextMenuControlPolicy {
  enabled?: boolean;
  editor?: boolean;
  preview?: boolean;
}

export interface MdzipFormattingControlPolicy {
  enabled?: boolean;
  bold?: boolean;
  italic?: boolean;
  strikethrough?: boolean;
  headings?: boolean | MdzipHeadingLevel[];
  bulletList?: boolean;
  orderedList?: boolean;
  inlineCode?: boolean;
  codeBlock?: boolean;
  blockquote?: boolean;
  lineBreak?: boolean;
  link?: boolean;
  image?: boolean;
}

export interface MdzipControlPolicy {
  preset?: MdzipControlPreset;
  toolbar?: boolean;
  navigation?: boolean;
  title?: boolean | MdzipTitleControlPolicy;
  layout?: boolean | MdzipLayoutControlPolicy;
  formatting?: boolean | MdzipFormattingControlPolicy;
  /** Right-click context menus for the source editor and rendered preview. */
  contextMenu?: boolean | MdzipContextMenuControlPolicy;
  lineNumbers?: boolean;
  /**
   * The toolbar button (¶) that shows spaces as faint dots and tabs as
   * arrows in the source editor. On in the editor and viewer presets; the
   * marks themselves start hidden unless `showWhitespace` is set.
   */
  whitespace?: boolean;
  save?: boolean;
  zoom?: boolean;
  /** The page-width menu (Narrow, Default, Wide, Full width). */
  previewWidth?: boolean;
  colorScheme?: boolean;
  orphanActions?: boolean;
  /** Enables nav-pane file management (create, rename, delete, move, …). */
  fileActions?: boolean;
  /** Enables the find/replace toolbar button and Mod-f shortcut. */
  search?: boolean;
  /** The toolbar button that shows and hides the outline panel (see `outline`). */
  outline?: boolean;
  /**
   * Enables the preview's per-block code chrome: a language-name header, a
   * copy-to-clipboard button, and (on long enough blocks) a collapse/expand
   * toggle. Distinct from `formatting.codeBlock`, which gates the *editor*
   * toolbar's insert-code-block control — this gates rendering affordances
   * on already-rendered preview code blocks.
   */
  codeBlockTools?: boolean;
}

export interface MdzipResolvedTitleControlPolicy {
  visible: boolean;
  editable: boolean;
}

export interface MdzipResolvedLayoutControlPolicy {
  source: boolean;
  split: boolean;
  preview: boolean;
}

export interface MdzipResolvedContextMenuControlPolicy {
  editor: boolean;
  preview: boolean;
}

export interface MdzipResolvedFormattingControlPolicy {
  bold: boolean;
  italic: boolean;
  strikethrough: boolean;
  headings: MdzipHeadingLevel[];
  bulletList: boolean;
  orderedList: boolean;
  inlineCode: boolean;
  codeBlock: boolean;
  blockquote: boolean;
  lineBreak: boolean;
  link: boolean;
  image: boolean;
}

export interface MdzipResolvedControlPolicy {
  preset: MdzipControlPreset;
  toolbar: boolean;
  navigation: boolean;
  title: MdzipResolvedTitleControlPolicy;
  layout: MdzipResolvedLayoutControlPolicy;
  formatting: MdzipResolvedFormattingControlPolicy;
  contextMenu: MdzipResolvedContextMenuControlPolicy;
  lineNumbers: boolean;
  whitespace: boolean;
  save: boolean;
  zoom: boolean;
  previewWidth: boolean;
  colorScheme: boolean;
  orphanActions: boolean;
  fileActions: boolean;
  search: boolean;
  outline: boolean;
  codeBlockTools: boolean;
}

export interface MdzipWorkspaceChange {
  bytes: Uint8Array;
  snapshot: MdzipWorkspaceSnapshot;
}

export interface MdzipWorkspaceSave {
  bytes: Uint8Array;
  snapshot: MdzipWorkspaceSnapshot;
}

/** One entry in the Code Block submenu. */
export interface MdzipCodeBlockLanguage {
  /** Fence info string, e.g. `'typescript'`. Empty inserts a plain block. */
  id: string;
  /** Menu label, e.g. `'TypeScript'`. */
  label: string;
}

/**
 * Passed to {@link MdzipWorkspaceViewOptions.onLinkActivated} for every click
 * on a link in the rendered preview, before the view's own handling.
 */
export interface MdzipLinkActivatedEvent {
  /** The link's `href` attribute exactly as rendered. */
  href: string;
  /** The link's visible text, trimmed. */
  text: string;
  /** See {@link parseMdzipLink}. */
  kind: MdzipLinkKind;
  /** `kind === 'external'`. */
  isExternal: boolean;
  /** `kind === 'anchor'` — a bare `#fragment` within the current document. */
  isAnchor: boolean;
  /** The href with any `#fragment` removed (empty for a bare `#fragment`). */
  path: string;
  /** The percent-decoded `#fragment`, without the `#`; `null` when there is none. */
  anchor: string | null;
  /** Archive path of the document the link sits in. */
  sourcePath: string;
  /** Archive path of the Markdown document the link opens, for `kind: 'document'`. */
  targetPath: string | null;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  /** The underlying DOM click. */
  domEvent: MouseEvent;
  snapshot: MdzipWorkspaceSnapshot;
  /**
   * Suppresses both the view's own handling (anchor scroll, opening an
   * archive document, `onUnresolvedLinkClick`) and the browser's default
   * navigation. Must be called synchronously inside the callback.
   */
  preventDefault(): void;
  readonly defaultPrevented: boolean;
}

export type MdzipLinkTarget = '_blank' | '_self' | '_parent' | '_top';

/**
 * How external links render in the preview. Applied to the mounted preview
 * DOM, so it covers links from raw HTML and custom renderers too.
 */
export interface MdzipExternalLinkPolicy {
  /** `target` attribute for external links. Unset leaves `target` alone. */
  target?: MdzipLinkTarget;
  /**
   * `rel` attribute for external links. Defaults to `'noopener noreferrer'`
   * when `target` is `'_blank'`; otherwise unset leaves `rel` alone.
   */
  rel?: string;
  /**
   * Which links count as external. Defaults to `http:`, `https:`,
   * `mailto:` and protocol-relative (`//host`) hrefs; relative links and
   * `#fragment`s are never passed to it.
   */
  predicate?: (href: string) => boolean;
}

/** Options for {@link MdzipWorkspaceView.openPath}. */
export interface MdzipOpenPathOptions {
  /** A heading id or explicit anchor in the opened file, with or without `#`. */
  anchor?: string;
}

/** The archive file a {@link MdzipFileAction} runs on. */
export interface MdzipFileActionTarget {
  /** Archive path, e.g. `diagrams/system.drawio.svg`. */
  path: string;
  isMarkdown: boolean;
  isImage: boolean;
  isManifest: boolean;
  isEntryPoint: boolean;
}

/**
 * A host-defined item in the file tree's right-click menu for files, for
 * actions only the host can do, such as opening the file in another editor.
 * Shown in read-only workspaces too: the host decides what's allowed.
 */
export interface MdzipFileAction {
  /** Unique within the list. */
  id: string;
  /**
   * The item's text. A function names it for the file, for example "Open in
   * Word" for a `.docx` from the app the system opens it with; after the
   * answer changes, call {@link MdzipWorkspaceView.refreshFileActions}.
   */
  label: string | ((file: MdzipFileActionTarget) => string);
  /** Which files get the item. All files when omitted. */
  appliesTo?: (file: MdzipFileActionTarget) => boolean;
  /**
   * The main thing to do with a file the preview can't show: its button on
   * the file's card comes first and stands out. The menu is unchanged.
   */
  primary?: boolean;
  /**
   * What the action does, in a sentence, under the buttons on the card of a
   * file the preview can't show (for example "Opens it in Word. Each time
   * you save there, the changes come back here."). A function describes it
   * for the file. Not shown in the menu.
   */
  description?: string | ((file: MdzipFileActionTarget) => string);
  run: (file: MdzipFileActionTarget) => void | Promise<void>;
}

/** The link at the bottom of the card of a file the preview can't show; see {@link MdzipWorkspaceViewOptions.fileCardHelp}. */
export interface MdzipFileCardHelp {
  /** The link's text, such as "More about files in a document". */
  label: string;
  run: (file: MdzipFileActionTarget) => void | Promise<void>;
}

/** A host file action's text for a file. */
function fileActionLabel(action: MdzipFileAction, file: MdzipFileActionTarget): string {
  return typeof action.label === 'function' ? action.label(file) : action.label;
}

// What a file the preview can't show is, by extension, for its card.
const FILE_KIND_NAMES: Record<string, string> = {
  docx: 'Word document', doc: 'Word document', dotx: 'Word template', dot: 'Word template',
  xlsx: 'Excel workbook', xls: 'Excel workbook', pptx: 'PowerPoint presentation', ppt: 'PowerPoint presentation',
  odt: 'OpenDocument text', ods: 'OpenDocument spreadsheet', odp: 'OpenDocument presentation',
  pdf: 'PDF document', rtf: 'Rich Text document', epub: 'EPUB book', zip: 'ZIP archive',
  drawio: 'draw.io diagram', dio: 'draw.io diagram', psd: 'Photoshop image', ai: 'Illustrator file',
  mp3: 'Audio', wav: 'Audio', mp4: 'Video', mov: 'Video', webm: 'Video',
  ttf: 'Font', otf: 'Font', woff: 'Font', woff2: 'Font'
};

function fileKindName(path: string): string {
  const name = path.split('/').pop() ?? path;
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return 'File';
  const extension = name.slice(dot + 1).toLowerCase();
  return FILE_KIND_NAMES[extension] ?? `${extension.toUpperCase()} file`;
}

// hydrateImages' onSettled for image batches that don't drive onAssetsHydrated
// (later lazy chunks, Copy All's drain): no progress reported for them.
const NO_SETTLE = (): void => {};

/** How many of the preview's images have loaded; see {@link MdzipWorkspaceViewOptions.onAssetsProgress}. */
export interface MdzipAssetsProgress {
  loaded: number;
  total: number;
}

/** A file taken out of the archive: its archive path and its bytes. */
export interface MdzipExtractedFile {
  path: string;
  bytes: Uint8Array;
}

/** What the contents pane's Extract… asks the host to write; see {@link MdzipWorkspaceViewOptions.onExtractFiles}. */
export interface MdzipExtractRequest {
  /** The files, in archive order, each with its full archive path (`images/a.webp`). */
  files: MdzipExtractedFile[];
  /** What was picked: files, and folders (`''` is the whole archive). */
  selection: { files: string[]; folders: string[] };
}

export interface MdzipWorkspaceViewOptions {
  /**
   * Additional host or framework libraries to show in Document Information.
   * Framework wrappers populate this automatically.
   */
  libraries?: readonly MdzipLibraryInfo[];
  /** Optional persistent cache for lazily resolved archive assets. */
  assetCache?: MdzipAssetCache;
  controls?: MdzipControlPreset | MdzipControlPolicy;
  /**
   * Semantic toolbar sizing preset. Defaults to `'comfortable'`. Hosts can
   * still fine-tune with stable `--mdzip-toolbar-*` CSS custom properties.
   */
  toolbarDensity?: MdzipToolbarDensity;
  /**
   * Semantic editor/preview padding preset. Defaults to `'comfortable'`. Hosts
   * can still fine-tune with stable `--mdzip-*-content-padding` CSS variables.
   */
  contentDensity?: MdzipContentDensity;
  /**
   * Initial preview reading-column width: a page-width menu choice
   * (`'narrow'`, `'default'`, `'wide'`, `'full'`) or an exact pixel number.
   * Unset is `'default'`. See {@link MdzipPreviewMaxWidth}.
   */
  previewMaxWidth?: MdzipPreviewMaxWidth;
  /**
   * Opt-in: render+mount the preview in chunks near the viewport instead of
   * the whole document at once. For very large documents (e.g. a chat
   * export with thousands of message rows) this keeps first-paint cost
   * proportional to what's visible instead of the whole document's size —
   * `marked`/DOMPurify otherwise run once, synchronously, over the entire
   * rendered HTML before anything is mounted, which can block the main
   * thread for seconds on real-world large files. Defaults to `false`.
   * Only takes effect with the default marked-based renderer — a
   * host-supplied custom {@link MdzipMarkdownRenderer} has no token
   * structure to chunk by, so this option is silently ignored for it.
   */
  progressiveTextRendering?: boolean;
  /**
   * Controls the progressive preview image reveal animation. Use `'off'` in
   * live-editing hosts to prevent images from pulsing/sliding. Use `'initial'`
   * to animate the first render for a document path but snap open subsequent
   * same-document text edits. Defaults to `'auto'`.
   */
  imageHydrationAnimation?: MdzipImageHydrationAnimation;
  /**
   * Controls how inserted images become Markdown text when no host
   * `imageInsertHandler` is provided. Defaults to `'markdown'`, preserving the
   * existing no-dialog `![Pasted image](...)` behavior. Use `'ask'` for the
   * built-in Markdown/HTML sizing dialog, or `'html'` to insert a default
   * `<img>` element without prompting.
   */
  imageInsertMode?: MdzipImageInsertMode;
  /**
   * Optional host-owned async UI for image insertion. Return `null` to cancel
   * the insertion cleanly.
   */
  imageInsertHandler?: MdzipImageInsertHandler;
  /**
   * Optional host-owned async UI for editing an existing image (alt/size/
   * position), opened by clicking that image's edit affordance in the
   * source editor. Unset by default — with no handler, no affordance
   * appears at all; there is no built-in fallback dialog like
   * `imageInsertMode: 'ask'` provides for insertion.
   */
  imageEditHandler?: MdzipImageEditHandler;
  /**
   * Languages offered in the context menu's Code Block submenu. Each entry's
   * `id` becomes the fence info string (e.g. ```` ```ts ````); an empty `id`
   * inserts a plain block. Defaults to {@link DEFAULT_CODE_BLOCK_LANGUAGES}.
   */
  codeBlockLanguages?: readonly MdzipCodeBlockLanguage[];
  /**
   * Whether the editor context menu shows its disabled "Spelling Suggestions —
   * Shift+Right-Click" hint. The hint points at the host's native context
   * menu, which is the only place browser spell-check suggestions exist — so
   * it's only truthful in a host that has spell-check on and shows a native
   * menu for Shift+Right-Click (a browser, an Electron app that builds one).
   * Set `false` where that can't work, e.g. a VS Code webview: VS Code runs
   * with spell-check disabled and shows its own Cut/Copy/Paste-only menu.
   * Defaults to `true`.
   */
  showSpellingSuggestionsHint?: boolean;
  initialLayout?: MdzipWorkspaceLayout;
  /**
   * How `manifest.json` opens: `'form'` (the default) shows the document's
   * properties as a form (the View layout), `'json'` the JSON editor (Edit).
   * The manifest remembers its own layout, apart from the other files', so
   * switching between it and a document keeps each one's choice.
   */
  manifestView?: 'form' | 'json';
  /**
   * Starting color scheme. `'system'` (the default) follows the operating
   * system's light/dark setting and updates when it changes, or the host's
   * theme when `systemColorScheme` is given.
   */
  initialColorScheme?: MdzipColorSchemePreference;
  /**
   * Makes the color scheme menu's System choice follow the host's own theme
   * instead of the operating system's setting, with its own name and icon,
   * e.g. `{ colorScheme: 'dark', label: 'VS Code theme', icon: '<svg…>' }`.
   * Call {@link MdzipWorkspaceView.setSystemColorScheme} when the host theme
   * changes. Unset, System follows the operating system.
   */
  systemColorScheme?: MdzipSystemColorScheme;
  navigationMode?: MdzipNavigationMode;
  navigationButtonActive?: boolean;
  /**
   * Called with the current archive bytes after a change to its contents.
   * Not called for navigation alone (events whose `changes` are only
   * `['selection']`, e.g. opening another file): nothing in the archive
   * changed, and exporting would rebuild a workspace opened without
   * `archiveBytes` from scratch. Use `onSelectionChanged` to track the
   * current path. For the same reason it isn't called on open when
   * `openWorkspace()` gets lazy documents without `archiveBytes` — the host
   * that passed the workspace in already has those bytes.
   */
  onChanged?: (bytes: Uint8Array, snapshot: MdzipWorkspaceSnapshot) => void;
  onSaved?: (bytes: Uint8Array, snapshot: MdzipWorkspaceSnapshot) => void;
  onWorkspaceChanged?: (event: MdzipDocumentChangeEvent) => void;
  onDocumentChanged?: (event: MdzipDocumentChangeEvent) => void;
  onAssetChanged?: (event: MdzipDocumentChangeEvent) => void;
  /**
   * Fires when a change event includes the manifest.
   *
   * Registering this callback also opts in to host-delegated manifest
   * persistence: for manifest-only events (`changes` is exactly
   * `['manifest']`), the view skips the `exportBytes()`/`onChanged` path —
   * which on a workspace opened without `archiveBytes` would rebuild the
   * whole archive and resolve every lazy document — and expects the host to
   * apply the manifest change where the real archive bytes live (e.g. via
   * `MdzArchiveCore.updateFiles(bytes, [], [], { manifest })` or
   * `updateManifestTitleInArchive`). Read the new manifest from
   * `event.snapshot.workspace.manifest`. Hosts that do not register this
   * callback keep the full `onChanged` behavior for manifest edits.
   */
  onManifestChanged?: (event: MdzipDocumentChangeEvent) => void;
  onSnapshotChanged?: (snapshot: MdzipWorkspaceSnapshot) => void;
  onSelectionChanged?: (snapshot: MdzipWorkspaceSnapshot) => void;
  onDirtyChanged?: (snapshot: MdzipWorkspaceSnapshot) => void;
  onValidationChanged?: (snapshot: MdzipWorkspaceSnapshot) => void;
  onColorSchemeChanged?: (colorScheme: MdzipColorScheme) => void;
  /**
   * Fires when the user picks Light, Dark or System in the toolbar menu, with
   * that choice (`'system'` included), so a host can remember it. Unlike
   * `onColorSchemeChanged`, which reports the light/dark scheme in effect, it
   * fires even when the scheme on screen doesn't change.
   */
  onColorSchemePreferenceChanged?: (preference: MdzipColorSchemePreference) => void;
  /**
   * Fires when the user picks a width in the toolbar's page-width menu, with
   * that choice, so a host can remember it and pass it back as
   * `previewMaxWidth` next time.
   */
  onPreviewWidthChanged?: (width: MdzipPreviewWidthChoice) => void;
  /**
   * Fires when a rendered-preview link is clicked and its href doesn't
   * resolve to another Markdown document inside this archive — e.g. a
   * relative link out to the surrounding workspace/repo (`../README.md`,
   * `./docs/`), or one to a non-Markdown archive entry. The view has no
   * concept of an on-disk workspace, so it can't resolve or act on these
   * itself; registering this hook both hands the host the raw `href` (plus
   * the current snapshot, for the archive-relative `currentPath` to resolve
   * against) and suppresses the click's default navigation, which would
   * otherwise typically no-op or misbehave inside an embedded webview/host.
   * A plain external URL (`https:`, `mailto:`, etc.) or bare `#fragment`
   * never reaches this — those are left to whatever the host/browser
   * already does with them. Unset by default, preserving the pre-existing
   * behavior of doing nothing for any link that isn't archive-internal.
   */
  onUnresolvedLinkClick?: (href: string, snapshot: MdzipWorkspaceSnapshot) => void;
  /**
   * Fires for every click on a link in the rendered preview — anchors,
   * archive documents, relative and external links alike — before the
   * view's own handling. Call `event.preventDefault()` to take over the
   * navigation: the view then does nothing further (no anchor scroll, no
   * document open, no `onUnresolvedLinkClick`) and the browser's default
   * navigation is suppressed. Leaving it unprevented keeps the existing
   * behavior. Lets hosts route links themselves (e.g. a repository doc
   * browser selecting `../design/foo.md` in its own tree) without
   * intercepting preview DOM.
   */
  onLinkActivated?: (event: MdzipLinkActivatedEvent) => void;
  /**
   * Rendering policy for external links (e.g. open in a new tab with safe
   * `rel` attributes). Unset leaves external links exactly as rendered.
   * Change at runtime with {@link MdzipWorkspaceView.setExternalLinks}.
   */
  externalLinks?: MdzipExternalLinkPolicy;
  /**
   * Shows an archive SVG image that contains links as inline SVG instead of
   * an `<img>`, so its links can be clicked (an SVG loaded as an image is a
   * flat picture). The SVG is cleaned first: no scripts or event handlers,
   * nothing loaded from outside the archive, and its styles and ids stay in
   * its own shadow root. Its links go through the same handling as other
   * preview links. SVGs without links stay images. Defaults to `true`.
   */
  inlineSvgLinks?: boolean;
  /**
   * Loads every archive image in the preview as soon as it mounts, instead
   * of only those near the visible part of the preview. For a preview
   * nobody scrolls, such as an off-screen copy rendered for printing or a
   * PDF: without it, images far down a long document never load, so
   * {@link onAssetsHydrated} never fires. Use with
   * `progressiveTextRendering: false` so all the text is mounted too.
   * Defaults to `false`. Read when the view is created.
   */
  eagerImages?: boolean;
  /**
   * Extra items for the file tree's right-click menu on files, run by the
   * host (for example "Open in VS Code Editor"). See {@link MdzipFileAction}.
   */
  hostFileActions?: readonly MdzipFileAction[];
  /**
   * A line for the card shown in place of a file the preview can't show (a
   * Word document, say), for what the host knows about it: for example
   * "Open in Word: changes come back each time you save there." Null for
   * none. After the answer changes, call
   * {@link MdzipWorkspaceView.refreshFileActions}.
   */
  fileNote?: (file: MdzipFileActionTarget) => string | null;
  /**
   * A link at the bottom of that card, to the host's help on files in a
   * document (what the buttons do, which apps open what). None when omitted.
   */
  fileCardHelp?: MdzipFileCardHelp;
  /**
   * Finds a video outside the archive, for hosts that can read files next to
   * the `.mdz` (a desktop app). `path` is relative to the folder that holds
   * the `.mdz` (`film.mp4`, `../videos/reel.mp4`), from a `src` or link that
   * climbs above the archive root (spec §9.4). Return the file's location and
   * a `load()` that gives a URL the player can stream it from, or null when
   * there's no such video. The player names the location and calls `load()`
   * only once the reader allows it (spec §9.6). Without this option, such a
   * video shows a card saying it's outside the document.
   */
  resolveOutsideVideo?: (path: string, snapshot: MdzipWorkspaceSnapshot) => Promise<MdzipOutsideVideo | null>;
  /**
   * Writes files taken out of the archive (#69), for hosts that can write to
   * disk themselves, such as a desktop app. With it, the contents pane's
   * menu offers **Extract…** for a file, a folder or several selected rows,
   * and calls this with their bytes: show a folder picker (or, for one file,
   * a save dialog), keep the paths below the folder chosen, and ask before
   * replacing files. Without it (a web page), one file is offered as
   * **Download**, and folders or several files as **Download as ZIP**, plus
   * **Extract to Folder…** where the browser can write to a folder
   * (`showDirectoryPicker`). The archive itself is unchanged either way.
   */
  onExtractFiles?: (request: MdzipExtractRequest) => void | Promise<void>;
  /**
   * Reads files dropped as addresses rather than contents, so they can be
   * added to the archive. Some hosts only pass a dragged file's URI: VS Code,
   * for a file dragged from its own Explorer, gives the webview a
   * `text/uri-list`. Called with those URIs; return each readable file's name
   * and bytes (skip folders and anything unreadable). Without it, such drops
   * are ignored and only drops that carry the files themselves are added.
   */
  resolveDroppedUris?: (uris: string[]) => Promise<Array<{ name: string; bytes: Uint8Array }>>;
  /**
   * Fires when the preview HTML for the current selection has been mounted
   * into the DOM (image `src`s already resolved to their session URLs).
   * Lets hosts reveal or animate preview content without observing private
   * editor DOM or guessing at timing. Not fired when an entry renderer
   * claims the pane or when the active path has no preview.
   */
  onPreviewRendered?: (snapshot: MdzipWorkspaceSnapshot) => void;
  /**
   * Fires after {@link onPreviewRendered} once every `<img>` in the mounted
   * preview has finished loading (or errored) — i.e. the preview and its
   * images are visually ready. Fires immediately after render when the
   * preview contains no images. See also {@link MdzipWorkspaceView.whenRendered}.
   */
  onAssetsHydrated?: (snapshot: MdzipWorkspaceSnapshot) => void;
  /**
   * Reports the images {@link onAssetsHydrated} waits for as they load:
   * `{ loaded: 0, total }` when loading starts, then after each image, ending
   * with `loaded === total` just before `onAssetsHydrated`. Not called when
   * there are none. For a host's progress bar, as when printing.
   */
  onAssetsProgress?: (progress: MdzipAssetsProgress) => void;
  onFailed?: (error: unknown) => void;
  /**
   * Lets the host take over the markdown→MDZ conversion flow (triggered by the
   * nav button, the Insert Image control, or an image paste on a plain `.md`
   * source). Return or resolve `true` to suppress the built-in conversion
   * dialog — the host owns the flow from there. Return `false` (or omit the
   * callback) to keep the built-in dialog. If the callback throws or rejects,
   * the error is reported via `onFailed` and the built-in dialog is shown.
   */
  onConversionRequested?: (
    action: MdzipConversionAction,
    context: MdzipConversionContext
  ) => boolean | Promise<boolean>;
  /**
   * Lets the host take over the folder→.mdz packing decision (Document vs.
   * Project mode and entry-point choice) surfaced by
   * {@link MdzipWorkspaceView.packFilesAsWorkspace} when the collected files
   * contain more than one Markdown file. Resolve `true` to suppress the
   * built-in dialog — the host owns the flow and performs the pack itself via
   * `context.applyDecision(...)`. Resolve `false` (or omit) to keep the
   * built-in dialog. If the callback throws or rejects, the error is reported
   * via `onFailed` and the built-in dialog is shown. Not consulted for the
   * zero/one-Markdown fast path, which always packs Document mode immediately.
   */
  onPackRequested?: (
    request: MdzipPackFilesRequest,
    context: MdzipPackFilesContext
  ) => boolean | Promise<boolean>;
  /**
   * Replaces the default markdown renderer. Output is sanitized by the
   * pipeline unless the renderer declares `sanitizesOutput`. May render
   * asynchronously; stale results are dropped when the selection moves on.
   */
  markdownRenderer?: MdzipMarkdownRenderer;
  /**
   * Composable extensions over the markdown pipeline (transformMarkdown,
   * transformHtml, mount). Sanitization stays in the pipeline.
   */
  markdownExtensions?: readonly MdzipMarkdownRenderExtension[];
  /**
   * Entry renderers that can claim the full pane stack for selected archive
   * entries. First match by descending priority wins; built-in rendering is
   * the fallback. Handles are destroyed on selection change and destroy().
   */
  entryRenderers?: readonly MdzipEntryRenderer[];
  /**
   * Controls how a leading `---`-delimited YAML front matter block renders
   * in the preview — display (table/raw), the collapsible expander, and its
   * label. Unlike `markdownExtensions` (which is entirely opt-in), front
   * matter handling is always registered; this only configures it. See
   * {@link MdzipFrontMatterOptions}.
   */
  frontMatter?: MdzipFrontMatterOptions;
  /**
   * The outline panel: a table of contents from the document's headings,
   * beside the preview, which marks the section being read and jumps to a
   * section on click. `true` opens it at start; an object also configures
   * it. It shows while the preview of a Markdown document is visible (View
   * or Split layout). The toolbar button (`controls.outline`) shows and hides it.
   */
  outline?: boolean | MdzipOutlineViewOptions;
  /** Called when the outline panel is shown or hidden from the toolbar, so a host can remember the choice. */
  onOutlineVisibilityChanged?: (visible: boolean) => void;
  /** Called when the toolbar button moves the outline panel to the other side, so a host can remember the choice. */
  onOutlinePositionChanged?: (position: MdzipOutlinePosition) => void;
  /** Called when the reader finishes dragging the outline panel to a new width (pixels), so a host can remember it. */
  onOutlineWidthChanged?: (width: number) => void;
  /**
   * Show spaces (as faint dots) and tabs (as arrows) in the source editor at
   * start. Default `false`. The toolbar button (`controls.whitespace`) and
   * `setWhitespaceVisible()` switch it.
   */
  showWhitespace?: boolean;
  /** Called when whitespace is shown or hidden from the toolbar, so a host can remember the choice. */
  onWhitespaceVisibilityChanged?: (visible: boolean) => void;
  /**
   * Show the status line under the editor while a `.json` file is open
   * ("Valid manifest", or the first error). Default `true`. Problems are
   * underlined in the text either way; a host that draws its own indicator
   * can turn this off and use `onJsonValidityChanged`.
   */
  jsonStatus?: boolean;
  /**
   * Called (debounced, as you type) with the validity of the open `.json`
   * file, and with `null` when another kind of file is opened. While the
   * archive's `manifest.json` has an error (`validity.canSave === false`),
   * saving fails with `MdzipManifestInvalidError`.
   */
  onJsonValidityChanged?: (validity: MdzipJsonValidity | null, path: string | null) => void;
}

/** Options for {@link MdzipWorkspaceView.scrollToAnchor}. */
export interface MdzipScrollToAnchorOptions {
  /** Scroll smoothly instead of jumping (skipped under `prefers-reduced-motion`). Default false. */
  smooth?: boolean;
}

export interface MdzipOutlineViewOptions {
  /** Open the panel at start. Default `false`. */
  visible?: boolean;
  /** Heading levels to list. Default `[1, 2, 3]`. */
  levels?: readonly number[];
  /** Show deeper levels only under the current section. Default `true`. */
  collapse?: boolean;
  /** Accessible name and title of the panel. Default "Outline". */
  label?: string;
  /** Which side of the document the panel goes on. Default `'right'`. */
  position?: MdzipOutlinePosition;
  /**
   * Width in pixels at start (the reader can drag the panel's edge). Default
   * 240, or `--mdzip-outline-pane-width` when the host's styles set it.
   */
  width?: number;
}

/** Which side of the document the outline panel goes on. */
export type MdzipOutlinePosition = 'left' | 'right';

/** Options accepted by {@link MdzipWorkspaceView.setRenderingOptions}. */
export interface MdzipRenderingOptions {
  /** Pass `null` to restore the default renderer. */
  markdownRenderer?: MdzipMarkdownRenderer | null;
  markdownExtensions?: readonly MdzipMarkdownRenderExtension[];
  entryRenderers?: readonly MdzipEntryRenderer[];
  frontMatter?: MdzipFrontMatterOptions;
}

const ALL_HEADINGS: MdzipHeadingLevel[] = [1, 2, 3, 4, 5, 6];
const ALL_LAYOUT_CONTROLS: MdzipResolvedLayoutControlPolicy = {
  source: true,
  split: true,
  preview: true
};
const ALL_CONTEXT_MENU_CONTROLS: MdzipResolvedContextMenuControlPolicy = {
  editor: true,
  preview: true
};
const ALL_FORMATTING_CONTROLS: MdzipResolvedFormattingControlPolicy = {
  bold: true,
  italic: true,
  strikethrough: true,
  headings: ALL_HEADINGS,
  bulletList: true,
  orderedList: true,
  inlineCode: true,
  codeBlock: true,
  blockquote: true,
  lineBreak: true,
  link: true,
  image: true
};
const NO_FORMATTING_CONTROLS: MdzipResolvedFormattingControlPolicy = {
  bold: false,
  italic: false,
  strikethrough: false,
  headings: [],
  bulletList: false,
  orderedList: false,
  inlineCode: false,
  codeBlock: false,
  blockquote: false,
  lineBreak: false,
  link: false,
  image: false
};

const CONTROL_PRESETS: Record<Exclude<MdzipControlPreset, 'custom'>, MdzipResolvedControlPolicy> = {
  preview: {
    preset: 'preview',
    toolbar: false,
    navigation: false,
    title: { visible: false, editable: false },
    layout: { source: false, split: false, preview: false },
    formatting: { ...NO_FORMATTING_CONTROLS },
    contextMenu: { ...ALL_CONTEXT_MENU_CONTROLS },
    lineNumbers: false,
    whitespace: false,
    save: false,
    zoom: false,
    previewWidth: false,
    colorScheme: false,
    orphanActions: false,
    fileActions: false,
    search: false,
    outline: false,
    codeBlockTools: true
  },
  viewer: {
    preset: 'viewer',
    toolbar: true,
    navigation: true,
    title: { visible: true, editable: false },
    layout: { ...ALL_LAYOUT_CONTROLS },
    formatting: { ...NO_FORMATTING_CONTROLS },
    contextMenu: { ...ALL_CONTEXT_MENU_CONTROLS },
    lineNumbers: true,
    whitespace: true,
    save: false,
    zoom: true,
    previewWidth: true,
    colorScheme: true,
    orphanActions: false,
    fileActions: false,
    search: true,
    outline: true,
    codeBlockTools: true
  },
  'standalone-editor': {
    preset: 'standalone-editor',
    toolbar: true,
    navigation: true,
    title: { visible: true, editable: true },
    layout: { ...ALL_LAYOUT_CONTROLS },
    formatting: { ...ALL_FORMATTING_CONTROLS },
    contextMenu: { ...ALL_CONTEXT_MENU_CONTROLS },
    lineNumbers: true,
    whitespace: true,
    save: true,
    zoom: true,
    previewWidth: true,
    colorScheme: true,
    orphanActions: true,
    fileActions: true,
    search: true,
    outline: true,
    codeBlockTools: true
  },
  'hosted-editor': {
    preset: 'hosted-editor',
    toolbar: true,
    navigation: true,
    title: { visible: true, editable: true },
    layout: { ...ALL_LAYOUT_CONTROLS },
    formatting: { ...ALL_FORMATTING_CONTROLS },
    contextMenu: { ...ALL_CONTEXT_MENU_CONTROLS },
    lineNumbers: true,
    whitespace: true,
    save: false,
    zoom: true,
    previewWidth: true,
    colorScheme: true,
    orphanActions: true,
    fileActions: true,
    search: true,
    outline: true,
    codeBlockTools: true
  }
};

export function resolveMdzipControlPolicy(
  controls: MdzipControlPreset | MdzipControlPolicy | undefined
): MdzipResolvedControlPolicy {
  if (!controls) {
    return cloneResolvedControlPolicy(CONTROL_PRESETS['standalone-editor']);
  }

  if (typeof controls === 'string') {
    if (controls === 'custom') {
      return {
        ...cloneResolvedControlPolicy(CONTROL_PRESETS['standalone-editor']),
        preset: 'custom'
      };
    }
    return cloneResolvedControlPolicy(CONTROL_PRESETS[controls]);
  }

  const preset = controls.preset ?? 'custom';
  const base = preset === 'custom'
    ? CONTROL_PRESETS['standalone-editor']
    : CONTROL_PRESETS[preset];

  return {
    ...cloneResolvedControlPolicy(base),
    ...controls,
    preset,
    title: resolveTitleControls(base.title, controls.title),
    layout: resolveLayoutControls(base.layout, controls.layout),
    formatting: resolveFormattingControls(base.formatting, controls.formatting),
    contextMenu: resolveContextMenuControls(base.contextMenu, controls.contextMenu)
  };
}

function defaultLayoutForPolicy(policy: MdzipResolvedControlPolicy): MdzipWorkspaceLayout {
  const preferred = policy.preset === 'viewer'
    ? ['preview', 'split', 'source'] as const
    : ['split', 'source', 'preview'] as const;
  return preferred.find(layout => policy.layout[layout]) ?? 'preview';
}

function cloneResolvedControlPolicy(policy: MdzipResolvedControlPolicy): MdzipResolvedControlPolicy {
  return {
    ...policy,
    title: { ...policy.title },
    layout: { ...policy.layout },
    formatting: {
      ...policy.formatting,
      headings: [...policy.formatting.headings]
    },
    contextMenu: { ...policy.contextMenu }
  };
}

function resolveTitleControls(
  base: MdzipResolvedTitleControlPolicy,
  override: boolean | MdzipTitleControlPolicy | undefined
): MdzipResolvedTitleControlPolicy {
  if (typeof override === 'boolean') {
    return { visible: override, editable: override && base.editable };
  }
  return { ...base, ...override };
}

function resolveLayoutControls(
  base: MdzipResolvedLayoutControlPolicy,
  override: boolean | MdzipLayoutControlPolicy | undefined
): MdzipResolvedLayoutControlPolicy {
  if (typeof override === 'boolean') {
    return { source: override, split: override, preview: override };
  }
  if (!override) {
    return { ...base };
  }
  const { enabled, ...controls } = override;
  const resolvedBase = enabled === false
    ? { source: false, split: false, preview: false }
    : enabled === true
      ? { ...ALL_LAYOUT_CONTROLS }
      : base;
  return { ...resolvedBase, ...controls };
}

function resolveContextMenuControls(
  base: MdzipResolvedContextMenuControlPolicy,
  override: boolean | MdzipContextMenuControlPolicy | undefined
): MdzipResolvedContextMenuControlPolicy {
  if (typeof override === 'boolean') {
    return { editor: override, preview: override };
  }
  if (!override) {
    return { ...base };
  }
  const { enabled, ...controls } = override;
  const resolvedBase = enabled === false
    ? { editor: false, preview: false }
    : enabled === true
      ? { ...ALL_CONTEXT_MENU_CONTROLS }
      : base;
  return { ...resolvedBase, ...controls };
}

function resolveFormattingControls(
  base: MdzipResolvedFormattingControlPolicy,
  override: boolean | MdzipFormattingControlPolicy | undefined
): MdzipResolvedFormattingControlPolicy {
  if (typeof override === 'boolean') {
    return override
      ? { ...ALL_FORMATTING_CONTROLS, headings: [...ALL_HEADINGS] }
      : { ...NO_FORMATTING_CONTROLS, headings: [] };
  }
  const { enabled, headings, ...controls } = override ?? {};
  const resolvedBase = enabled === false
    ? NO_FORMATTING_CONTROLS
    : enabled === true
      ? ALL_FORMATTING_CONTROLS
      : base;
  return {
    ...resolvedBase,
    ...controls,
    headings: headings === undefined
      ? [...resolvedBase.headings]
      : headings === true
        ? [...ALL_HEADINGS]
        : headings === false
          ? []
          : [...new Set(headings)].filter(
            (level): level is MdzipHeadingLevel => ALL_HEADINGS.includes(level)
          ).sort()
  };
}

function normalizeToolbarDensity(value: MdzipToolbarDensity | undefined): MdzipToolbarDensity {
  return value === 'compact' || value === 'dense' ? value : 'comfortable';
}

function normalizeContentDensity(value: MdzipContentDensity | undefined): MdzipContentDensity {
  return value === 'compact' ? value : 'comfortable';
}

const mdzipEditorTheme = EditorView.theme({
  // Shown whitespace (controls.whitespace): small dots and arrows in the
  // muted text color, so they stay in the background in light and dark.
  '.cm-highlightSpace': {
    backgroundImage: 'radial-gradient(circle at 50% 55%, var(--mdzip-muted-foreground-color, #999) 11%, transparent 13%)',
    opacity: '0.7'
  },
  '.cm-highlightTab': {
    backgroundImage: 'none',
    position: 'relative',
    opacity: '0.7'
  },
  '.cm-highlightTab::before': {
    content: '"→"',
    position: 'absolute',
    left: '0',
    color: 'var(--mdzip-muted-foreground-color, #999)',
    pointerEvents: 'none'
  },
  '&': {
    height: '100%',
    fontSize: 'calc(16px * var(--mdz-zoom, 1))',
    fontFamily: '"Cascadia Code", Consolas, monospace',
    fontVariantLigatures: 'none',
    fontFeatureSettings: '"liga" 0, "calt" 0',
    background: 'var(--mdzip-editor-background-color)',
  },
  '.cm-scroller': {
    lineHeight: '1.5',
    overflow: 'auto',
  },
  '.cm-content': {
    padding: 'var(--mdzip-editor-content-padding, var(--mdzip-density-editor-content-padding, 36px 48px 36px 16px))',
    caretColor: 'var(--mdzip-editor-cursor-color)',
    overflowWrap: 'anywhere',
    wordBreak: 'normal',
  },
  '.cm-gutters': {
    background: 'transparent',
    border: 'none',
    color: 'var(--mdzip-line-number-foreground-color)',
    fontFamily: '"Cascadia Code", Consolas, monospace',
    fontSize: '0.85em',
    // CodeMirror force-sets each gutter element's height to match its
    // content line's rendered height, but a unitless/inherited line-height
    // resolves against the gutter's own (smaller) font-size — leaving the
    // number shorter than its box and rendering top-aligned instead of
    // matching the content line's baseline. Pin it to the same absolute
    // line-height as the content (fontSize '&' * the '.cm-scroller' 1.5
    // multiplier) so both sit centered in equal-height boxes.
    lineHeight: 'calc(16px * var(--mdz-zoom, 1) * 1.5)',
    opacity: '0.65',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    padding: '0 8px 0 4px',
  },
  '&.cm-focused .cm-cursor': {
    borderLeftColor: 'var(--mdzip-editor-cursor-color)',
  },
  '&.cm-focused .cm-selectionBackground': {
    background: 'var(--mdzip-hover-background-color)',
  },
  '.cm-selectionBackground': {
    background: 'var(--mdzip-selection-background-color)',
  },
  '.cm-activeLine': {
    background: 'transparent',
  },
  '.cm-activeLineGutter': {
    background: 'transparent',
  },
  '.mdzip-hard-break-marker': {
    color: 'var(--mdzip-muted-foreground-color)',
    opacity: '0.65',
  },
  '.mdzip-image-edit-affordance': {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '20px',
    height: '20px',
    marginLeft: '2px',
    padding: '0',
    verticalAlign: 'middle',
    border: 'none',
    borderRadius: '4px',
    background: 'var(--mdzip-widget-background-color)',
    color: 'var(--mdzip-muted-foreground-color)',
    cursor: 'pointer',
  },
  '.mdzip-image-edit-affordance:hover': {
    background: 'var(--mdzip-control-hover-background-color)',
    color: 'var(--mdzip-control-foreground-color)',
  },
  '.mdzip-image-edit-affordance-icon': {
    width: '13px',
    height: '13px',
  },
  '.cm-panels': {
    background: 'var(--mdzip-widget-background-color)',
    color: 'var(--mdzip-editor-foreground-color)',
    zIndex: '2',
  },
  '.cm-panels.cm-panels-top': {
    borderBottom: '1px solid var(--mdzip-border-color)',
  },
  '.cm-search': {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 14px',
    fontSize: '13px',
  },
  // CodeMirror separates the find and replace rows with a bare <br>; in a
  // flex container that collapses to zero width instead of breaking the
  // line, so force it to take the full row.
  '.cm-search br': {
    flexBasis: '100%',
    height: '0',
  },
  '.cm-search label': {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    color: 'var(--mdzip-muted-foreground-color)',
  },
  '.cm-search input[type="checkbox"]': {
    width: '14px',
    height: '14px',
    accentColor: 'var(--mdzip-accent-color)',
  },
  '.cm-textfield': {
    background: 'var(--mdzip-editor-background-color)',
    color: 'var(--mdzip-editor-foreground-color)',
    border: '1px solid var(--mdzip-border-color)',
    borderRadius: '5px',
    padding: '5px 9px',
    fontSize: 'inherit',
    width: '220px',
  },
  '.cm-textfield:focus-visible': {
    outline: '1px solid var(--mdzip-focus-outline-color)',
    outlineOffset: '-1px',
  },
  '.cm-button': {
    background: 'var(--mdzip-widget-background-color)',
    backgroundImage: 'none',
    color: 'var(--mdzip-control-foreground-color)',
    border: '1px solid var(--mdzip-border-color)',
    borderRadius: '5px',
    padding: '5px 12px',
    fontSize: 'inherit',
    cursor: 'pointer',
  },
  '.cm-button:hover': {
    background: 'var(--mdzip-control-hover-background-color)',
  },
  '.cm-searchMatch': {
    backgroundColor: 'rgba(255, 214, 0, 0.35)',
  },
  '.cm-searchMatch-selected': {
    backgroundColor: 'var(--mdzip-accent-color)',
    color: 'var(--mdzip-accent-foreground-color)',
  },
});

const mdzipMarkdownHighlight = HighlightStyle.define([
  { tag: [tags.heading1, tags.heading2, tags.heading3, tags.heading4, tags.heading5, tags.heading6],
    color: 'var(--mdzip-syntax-heading-color)', fontWeight: 'bold' },
  { tag: tags.processingInstruction, color: 'var(--mdzip-syntax-mark-color)', fontWeight: 'bold' },
  { tag: tags.strong, color: 'var(--mdzip-syntax-strong-color)', fontWeight: 'bold' },
  { tag: tags.emphasis, color: 'var(--mdzip-syntax-emphasis-color)', fontStyle: 'italic' },
  { tag: tags.strikethrough, color: 'var(--mdzip-syntax-strikethrough-color)', textDecoration: 'line-through' },
  { tag: tags.link, color: 'var(--mdzip-syntax-link-color)' },
  { tag: tags.url, color: 'var(--mdzip-syntax-url-color)' },
  { tag: tags.monospace, color: 'var(--mdzip-syntax-code-color)' },
  { tag: tags.quote, color: 'var(--mdzip-syntax-quote-color)' },
  { tag: tags.contentSeparator, color: 'var(--mdzip-syntax-rule-color)' },
  { tag: tags.atom, color: 'var(--mdzip-syntax-atom-color)' },
]);

// JSON entries (#68), in the same palette as the Markdown style above.
const mdzipJsonHighlight = HighlightStyle.define([
  { tag: tags.propertyName, color: 'var(--mdzip-syntax-json-property-color)' },
  { tag: tags.string, color: 'var(--mdzip-syntax-json-string-color)' },
  { tag: tags.number, color: 'var(--mdzip-syntax-json-number-color)' },
  { tag: [tags.bool, tags.null], color: 'var(--mdzip-syntax-json-atom-color)' },
]);

const hardBreakMarkerMatcher = new MatchDecorator({
  regexp: /<br\s*\/?>/gi,
  decoration: Decoration.mark({ class: 'mdzip-hard-break-marker' })
});

const hardBreakMarkerHighlight = ViewPlugin.fromClass(class {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = hardBreakMarkerMatcher.createDeco(view);
  }

  update(update: ViewUpdate): void {
    if (update.docChanged || update.viewportChanged) {
      this.decorations = hardBreakMarkerMatcher.updateDeco(update, this.decorations);
    }
  }
}, {
  decorations: value => value.decorations
});

// Matches raw HTML tags other than <br> (which hardBreakMarkerMatcher already
// covers) so authors can visually distinguish raw HTML from Markdown prose.
// Excludes autolinks like <https://example.com> — those have no space before
// '>' and no closing '/', so the tag-name-only branch requires the char after
// the name to be '>' directly, which a URL's ':' never satisfies.
const htmlTagMarkerMatcher = new MatchDecorator({
  regexp: /<\/?(?!br\b)[a-zA-Z][a-zA-Z0-9-]*(?:\s[^<>]*)?\/?>/gi,
  // spellcheck="false" on the wrapping span opts this range out of the
  // container-wide spellcheck attribute — tag/attribute names (img, src,
  // align, citation, ...) aren't prose and shouldn't get underlined.
  decoration: Decoration.mark({ class: 'mdzip-hard-break-marker', attributes: { spellcheck: 'false' } })
});

const htmlTagMarkerHighlight = ViewPlugin.fromClass(class {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = htmlTagMarkerMatcher.createDeco(view);
  }

  update(update: ViewUpdate): void {
    if (update.docChanged || update.viewportChanged) {
      this.decorations = htmlTagMarkerMatcher.updateDeco(update, this.decorations);
    }
  }
}, {
  decorations: value => value.decorations
});

// Fenced/indented code blocks, inline code spans, and link/image URLs aren't
// prose — the browser's spellchecker has no dictionary for shell syntax or
// filenames, so it just underlines everything. Syntax-tree node ranges (not
// a MatchDecorator regexp) are required here because MatchDecorator only
// matches within a single line, and fenced code blocks span many.
const NO_SPELLCHECK_NODE_NAMES = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'URL']);
const noSpellcheckMark = Decoration.mark({ attributes: { spellcheck: 'false' } });

function buildNoSpellcheckDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter: (node) => {
        if (NO_SPELLCHECK_NODE_NAMES.has(node.name)) {
          builder.add(node.from, node.to, noSpellcheckMark);
          return false;
        }
        return true;
      }
    });
  }
  return builder.finish();
}

const noSpellcheckHighlight = ViewPlugin.fromClass(class {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = buildNoSpellcheckDecorations(view);
  }

  update(update: ViewUpdate): void {
    if (update.docChanged || update.viewportChanged || syntaxTree(update.state) !== syntaxTree(update.startState)) {
      this.decorations = buildNoSpellcheckDecorations(update.view);
    }
  }
}, {
  decorations: value => value.decorations
});

// Click-to-edit affordance for existing image references. Populated
// on-click (not continuously, since the trigger is click not hover) via a
// StateEffect dispatched from the editor's `click` domEventHandler in
// createCmEditor. Fully inert unless a host imageEditHandler is set — see
// that click handler's own gate.
const IMAGE_EDIT_AFFORDANCE_CLICK_EVENT = 'mdzip-image-edit-affordance-click';
/** Holds an archive image's original `src` in the preview, whose `src` becomes a blob: URL. */
const PREVIEW_IMAGE_SOURCE_ATTRIBUTE = 'data-mdzip-source';
// Holds an archive-relative image source between parsing the preview HTML and
// the image pass (collectPendingImages), so the browser never sees it as a
// `src` and never requests it from the host page's server (#61).
const PREVIEW_IMAGE_PENDING_ATTRIBUTE = 'data-mdzip-pending-src';
// External, protocol-relative, data, blob and fragment URLs: left as they are.
const NON_ARCHIVE_IMAGE_SOURCE_RE = /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i;
// A raw draw.io diagram (.drawio, .dio). The preview can't draw these yet (#59),
// so an image pointing at one shows a placeholder card instead of a broken
// image. `.drawio.svg` and `.drawio.png` end in .svg/.png and stay images.
const DRAWIO_PATH_RE = /\.(?:drawio|dio)$/i;
const DRAWIO_PLACEHOLDER_CLASS = 'mdzip-drawio-placeholder';
// In place of a file the preview can't show (mountFileCard).
const FILE_CARD_CLASS = 'mdzip-file-card';
// Preview chrome the editor adds around rendered content: removed, or
// unwrapped (children kept), when the selection is copied as HTML.
const PREVIEW_CHROME_REMOVE_SELECTOR = [
  '.mdzip-code-block-header',
  '.mdzip-chunk-sentinel',
  '[data-mdzip-image-edit-affordance]',
  `.${VIDEO_BAR_CLASS}`,
  `.${VIDEO_FRAME_CLASS}-card`
].join(',');
// Subtrees left out of a plain-text copy: the chrome above, plus markup whose
// text isn't document text (a drawn diagram's SVG carries its stylesheet, the
// draw.io placeholder's explanation is the editor's, not the document's).
const PLAIN_TEXT_SKIP_SELECTOR = `${PREVIEW_CHROME_REMOVE_SELECTOR},style,script,template,svg,button,video,.${DRAWIO_PLACEHOLDER_CLASS}`;

/**
 * The text of rendered preview markup for a plain-text copy: the document's
 * own text, without style or script contents, drawn diagrams or the editor's
 * chrome. A formula is its Markdown (`$x$`). Walks the DOM (no clone), so
 * it's cheap on a large live preview.
 */
function previewPlainText(root: Element): string {
  const parts: string[] = [];
  // NodeFilter: SHOW_ELEMENT | SHOW_TEXT; FILTER_ACCEPT 1, REJECT 2 (skips the subtree), SKIP 3.
  const walker = root.ownerDocument.createTreeWalker(root, 0x1 | 0x4, {
    acceptNode: (node) => {
      if (node.nodeType !== 1) {
        return 1;
      }
      if ((node as Element).matches(MATH_SELECTOR)) {
        // Nodes are visited in order, so this lands between the texts around it.
        parts.push(mathMarkdown(node as Element));
        return 2;
      }
      return (node as Element).matches(PLAIN_TEXT_SKIP_SELECTOR) ? 2 : 3;
    }
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    parts.push((node as Text).data);
  }
  return parts.join('');
}

const PLAIN_TEXT_TOOLTIP = 'Text only, for Notepad or a code editor';
const FORMATTED_TEXT_TOOLTIP = 'Headings, styles and images, for Word, Google Docs or email';

const PREVIEW_CHROME_UNWRAP_SELECTOR = [
  '.mdzip-chunk',
  '.mdzip-code-block',
  '.mdzip-code-block-body',
  '.mdzip-image-slot',
  `.${VIDEO_FRAME_CLASS}`
].join(',');

const imageEditAffordanceEffect = StateEffect.define<{ from: number; to: number } | null>();

class ImageEditAffordanceWidget extends WidgetType {
  constructor(readonly from: number, readonly to: number) {
    super();
  }

  eq(other: ImageEditAffordanceWidget): boolean {
    return other.from === this.from && other.to === this.to;
  }

  toDOM(): HTMLElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mdzip-image-edit-affordance';
    btn.setAttribute('aria-label', 'Edit image');
    btn.setAttribute('data-mdzip-image-edit-affordance', '');
    btn.innerHTML = IMAGE_EDIT_AFFORDANCE_ICON_HTML;
    // Buttons are natively focusable; without this, clicking one moves DOM
    // focus onto it and blurs the CodeMirror content — which would clear
    // (and remove from the DOM) this very widget via the blur handler below
    // before its own click event has a chance to fire.
    btn.addEventListener('mousedown', (event) => event.preventDefault());
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      btn.dispatchEvent(new CustomEvent(IMAGE_EDIT_AFFORDANCE_CLICK_EVENT, {
        bubbles: true,
        detail: { from: this.from, to: this.to }
      }));
    });
    return btn;
  }
}

function imageEditAffordanceDeco(from: number, to: number): DecorationSet {
  return Decoration.set([Decoration.widget({ widget: new ImageEditAffordanceWidget(from, to), side: 1 }).range(to)]);
}

const imageEditAffordanceField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    value = value.map(tr.changes);
    if (tr.docChanged) {
      value = Decoration.none;
    }
    for (const effect of tr.effects) {
      if (effect.is(imageEditAffordanceEffect)) {
        value = effect.value ? imageEditAffordanceDeco(effect.value.from, effect.value.to) : Decoration.none;
      }
    }
    return value;
  },
  provide: (field) => EditorView.decorations.from(field)
});

function injectStyles(doc: Document): void {
  const existing = doc.querySelector<HTMLStyleElement>(`style[${STYLE_ATTR}]`);
  if (existing) {
    existing.textContent = WORKSPACE_CSS;
    return;
  }
  const style = doc.createElement('style');
  style.setAttribute(STYLE_ATTR, '');
  style.textContent = WORKSPACE_CSS;
  (doc.head ?? doc.documentElement).appendChild(style);
}

/**
 * Sets a control's tooltip after startup. prepareTooltips() turns `title` into
 * `data-tooltip` only once, so a later `title` would show a stale tooltip.
 */
function setTooltip(element: HTMLElement, text: string): void {
  element.dataset['tooltip'] = text;
  element.removeAttribute('title');
}

function lucideIcon(icon: LucideIconNode, className: string): string {
  const classAttr = className ? ` class="${escapeHtml(className)}"` : '';
  const children = icon
    .map(([tag, attrs]) => `<${tag}${attributesToHtml(attrs)} />`)
    .join('');
  return `<svg${classAttr} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${children}</svg>`;
}

function attributesToHtml(attrs: Record<string, string | number | undefined>): string {
  return Object.entries(attrs)
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
    .map(([key, value]) => ` ${key}="${escapeHtml(String(value))}"`)
    .join('');
}

interface NavRenderOptions {
  // Selected rows: `f:<path>` for files, `d:<path>` for folders.
  selected: ReadonlySet<string>;
  // Folders the reader closed.
  collapsed: ReadonlySet<string>;
  allowOrphanActions: boolean;
  allowFileActions: boolean;
  /**
   * Files are draggable whenever the workspace is editable — dropping on the
   * editor inserts a markdown link, which only needs edit access, not
   * `fileActions`. Tree-internal moves are still gated by `fileActions` at
   * drop time.
   */
  allowDrag: boolean;
  pendingFolders: ReadonlySet<string>;
}

// The selection key of the tree row at or around `element`: `f:<path>` for
// a file, `d:<path>` for a folder's own row (its summary), else null.
function navRowKey(element: Element | null): string | null {
  if (!element) {
    return null;
  }
  const file = element.closest('[data-nav-path]');
  if (file) {
    return `f:${file.getAttribute('data-nav-path') ?? ''}`;
  }
  const summary = element.closest('details[data-nav-dir] > summary');
  if (summary) {
    return `d:${summary.parentElement?.getAttribute('data-nav-dir') ?? ''}`;
  }
  return null;
}

// Renders the per-row indent/guide cells: one fixed-width cell per ancestor
// depth. An ancestor column draws a continuous vertical rail when that folder
// still has siblings below it (so the spine keeps going), otherwise it is
// blank. The final cell connects to this row with an elbow (└, last child) or a
// tee (├). Painting per row at the row's own height means the guides never
// overshoot an expanded last subfolder the way a single container rail did.
function renderNavGuides(trail: readonly boolean[], isLast: boolean): string {
  const cells = trail.map(
    (continues) => `<span class="nav-indent${continues ? ' nav-indent-rail' : ''}"></span>`
  );
  cells.push(
    `<span class="nav-indent nav-indent-connector${isLast ? '' : ' nav-indent-continues'}"></span>`
  );
  return cells.join('');
}

function renderNavNode(
  node: MdzipNavNode,
  state: MdzipWorkspaceSnapshot,
  options: NavRenderOptions,
  // Per-ancestor flags: whether each ancestor column still has a sibling below
  // it (so its rail continues through this row). One entry per guide column
  // above the immediate connector.
  trail: readonly boolean[] = [],
  // Whether this node is the last among its siblings (elbow vs tee connector).
  isLast = true,
  // Nesting depth; depth 0 (root entries) draws no guides.
  depth = 0
): string {
  const guides = depth === 0 ? '' : renderNavGuides(trail, isLast);
  if (node.entry) {
    const isCurrent = node.entry.path === state.currentPath;
    const isOrphaned = isOrphanedMdzipAsset(node.entry, state);
    const isEntryPoint = node.entry.path === state.content.entryPoint;
    const isManifest = isMdzipManifestPath(node.entry.path);
    const iconKind = mdzipEntryIconKind(node.entry);
    const safePath = escapeHtml(node.entry.path);
    const safeName = escapeHtml(node.name);
    const title = isOrphaned
      ? `${safePath} - not referenced by the entry markdown`
      : isEntryPoint
      ? `${safePath} — entry point`
      : safePath;
    const classes = [
      'nav-file',
      options.selected.has(`f:${node.entry.path}`) ? 'nav-selected' : '',
      isCurrent ? 'current-entry' : '',
      isOrphaned ? 'orphaned-asset' : '',
      isEntryPoint ? 'entry-point' : ''
    ].filter(Boolean).join(' ');
    const iconHtml = node.entry.isMarkdown
      ? MARKDOWN_ICON_HTML
      : isManifest
      ? MANIFEST_ICON_HTML
      : isImageFile(node.entry.path)
      ? IMAGE_ICON_HTML
      : FILE_ICON_HTML;
    const orphanBtnHtml = isOrphaned && options.allowOrphanActions ? `
      <span class="nav-orphan-button" role="button" tabindex="0"
        title="Orphaned asset" aria-label="Orphaned asset actions"
        data-orphan-path="${safePath}">
        ${ORPHAN_ICON_HTML}
      </span>` : '';
    const draggable = options.allowDrag && !isManifest;
    return `<button type="button" class="${classes}" title="${title}"
      data-nav-path="${safePath}" data-orphan="${isOrphaned ? 'true' : ''}"${draggable ? ' draggable="true"' : ''}>
      ${guides}<span class="nav-caret"></span>
      <span class="nav-file-icon ${iconKind}">${iconHtml}</span>
      ${orphanBtnHtml}
      <span class="nav-label">${safeName}</span>
    </button>`;
  }
  const childTrail = depth === 0 ? [] : [...trail, !isLast];
  const children = node.children
    .map((child, index) =>
      renderNavNode(child, state, options, childTrail, index === node.children.length - 1, depth + 1))
    .join('');
  const pending = options.pendingFolders.has(node.path);
  const open = options.collapsed.has(node.path) ? '' : ' open';
  const selected = options.selected.has(`d:${node.path}`) ? ' class="nav-selected"' : '';
  return `<details class="nav-directory${pending ? ' pending-folder' : ''}"${open} data-nav-dir="${escapeHtml(node.path)}">
    <summary${selected}${pending ? ` title="${escapeHtml(node.path)} — not saved until it contains a file"` : ''}>
      ${guides}<span class="nav-caret" aria-hidden="true"></span>
      <span class="nav-folder-icon closed">${FOLDER_CLOSED_ICON_HTML}</span>
      <span class="nav-folder-icon open">${FOLDER_OPEN_ICON_HTML}</span>
      <span class="nav-label">${escapeHtml(node.name)}</span>
    </summary>
    <div class="nav-directory-children">${children}</div>
  </details>`;
}

// Inserts view-local pending (not yet saved) folders into the nav tree so they
// can be browsed and targeted before any file exists inside them.
function mergePendingFolders(nodes: MdzipNavNode[], pendingPaths: ReadonlySet<string>): MdzipNavNode[] {
  if (pendingPaths.size === 0) {
    return nodes;
  }
  const result = nodes.map(cloneNavNode);
  for (const path of pendingPaths) {
    let children = result;
    let prefix = '';
    for (const segment of path.split('/').filter(Boolean)) {
      prefix = prefix ? `${prefix}/${segment}` : segment;
      // Folders that differ only in case are different folders (spec 1.2.0 §5.4.1).
      let dir = children.find((n) => !n.entry && n.path === prefix);
      if (!dir) {
        dir = { name: segment, path: prefix, children: [] };
        children.push(dir);
        children.sort(navNodeOrder);
      }
      children = dir.children;
    }
  }
  return result;
}

function cloneNavNode(node: MdzipNavNode): MdzipNavNode {
  return { ...node, children: node.children.map(cloneNavNode) };
}

function navNodeOrder(a: MdzipNavNode, b: MdzipNavNode): number {
  if (a.entry && !b.entry) return -1;
  if (!a.entry && b.entry) return 1;
  return a.name.localeCompare(b.name);
}

interface MdzipPreviewMemo {
  path: string;
  pathType: MdzipPathType;
  text: string;
  colorScheme: MdzipColorScheme;
}

// One chunk's mounted state, keyed by its source text (`chunkSourceKey`) so a
// same-document text edit can tell which chunks are unaffected. `root`/`html`
// are null until the chunk is actually mounted (it may still be waiting in
// the lazy-load tail under progressive rendering). `handles` are that
// chunk's own extension/code-block-control handles — kept separate from the
// view's flat `previewHandles` array so an unaffected chunk's handles are
// never destroyed when a sibling chunk is replaced.
interface MdzipChunkRecord {
  key: string;
  tokens: readonly Token[];
  root: HTMLElement | null;
  html: string | null;
  handles: MdzipRenderHandle[];
}

// Browsers apply raw HTML width/height attributes as presentational sizing
// hints, but the preview's `img { height: auto }` rule (for responsive
// scaling) overrides that hint via the normal CSS cascade — so an author's
// `<img height="300">` was silently ignored. Re-applying numeric, unitless
// width/height attributes as inline pixel styles restores that sizing
// without touching an author-supplied inline style.
function applyRawHtmlImageSizeAttributes(image: HTMLImageElement): void {
  const width = image.getAttribute('width');
  if (width && /^\d+$/.test(width) && !image.style.width) {
    image.style.width = `calc(${width}px * var(--mdz-zoom, 1))`;
  }
  const height = image.getAttribute('height');
  if (height && /^\d+$/.test(height) && !image.style.height) {
    image.style.height = `calc(${height}px * var(--mdz-zoom, 1))`;
  }
}

// Maps the legacy raw HTML `align="left"|"right"` attribute (or the editor's
// own wrap classes) to a layout direction, for images that skip archive
// hydration — external, data, and fragment sources — and so never get a slot.
function rawHtmlImageAlignClass(image: HTMLImageElement): 'mdzip-image-left' | 'mdzip-image-right' | null {
  const align = image.getAttribute('align')?.toLowerCase();
  if (align === 'left' || image.classList.contains('mdzip-image-wrap-left')) {
    return 'mdzip-image-left';
  }
  if (align === 'right' || image.classList.contains('mdzip-image-wrap-right')) {
    return 'mdzip-image-right';
  }
  return null;
}

export class MdzipWorkspaceView {
  private workspace: MdzipWorkspaceService | null = null;
  private assetSession: MdzipAssetSession | null = null;
  private unsub: (() => void) | null = null;
  private readonly options: MdzipWorkspaceViewOptions;
  private controlPolicy: MdzipResolvedControlPolicy;
  private readonly navigationMode: MdzipNavigationMode;
  private imageHydrationAnimation: MdzipImageHydrationAnimation;
  private readonly progressiveTextRendering: boolean;
  private toolbarDensity: MdzipToolbarDensity;
  private contentDensity: MdzipContentDensity;
  private previewMaxWidth: MdzipPreviewMaxWidth | undefined;

  private layout: MdzipWorkspaceLayout = 'split';
  private navVisible = true;
  private zoom = 1;
  private zoomOpen = false;
  private themeMenuOpen = false;
  private widthMenuOpen = false;
  /** Choice whose icon the page-width button shows, so render() only swaps it on change. */
  private widthMenuIconChoice: MdzipPreviewWidthChoice | null = null;
  /** Choice whose icon the theme menu button shows, so render() only swaps it on change. */
  private themeMenuIconPreference: MdzipColorSchemePreference | null = null;
  private colorSchemePreference: MdzipColorSchemePreference = 'system';
  private readonly systemColorSchemeQuery: MediaQueryList | null;
  /** The host theme System follows instead of the OS setting (see setSystemColorScheme). */
  private systemColorSource: MdzipSystemColorScheme | null = null;
  /** The System item's label and icon last rendered, so render() only rewrites them on change. */
  private systemItemKey: string | null = null;
  /** Re-resolves the scheme when the OS setting changes while 'system' is chosen. */
  private readonly onSystemColorSchemeChange = (): void => {
    if (this.colorSchemePreference !== 'system' || this.systemColorSource || this.destroyed) {
      return;
    }
    const next = this.resolveColorScheme('system');
    if (next !== this.colorScheme) {
      this.colorScheme = next;
      this.render();
    }
  };
  private colorScheme: MdzipColorScheme;
  private titleDialogOpen = false;
  private metadataDialogOpen = false;
  private titleDraft = '';
  private conversionAction: MdzipConversionAction | null = null;
  private imageInsertDialogState: {
    request: MdzipImageInsertRequest;
    resolve: (decision: MdzipImageInsertDecision | null) => void;
  } | null = null;
  // Promise-based, like imageInsertDialogState — packFilesAsWorkspace is an
  // explicit awaited call building a brand-new archive from an
  // already-captured file list, so (unlike conversionAction's fire-and-forget
  // trigger) there's no "currently open document" to race against and no
  // de-dupe/staleness guard is needed.
  private packFilesDialogState: {
    request: MdzipPackFilesRequest;
    files: readonly MdzipPackFilesInput[];
    resolve: (decision: MdzipPackFilesDecision | null) => void;
  } | null = null;
  // Tracks an in-progress progressive (chunked) preview render so Copy All
  // can force-drain whatever's left unmounted. `cursor` is how many of
  // `records` are mounted so far; null once everything's mounted (or when
  // progressive rendering isn't active at all) — that's Copy All's signal
  // to skip the dialog and copy instantly. `sentinelHandle` is the
  // scroll-driven continuation's IntersectionObserver, if one is currently
  // armed; Copy All tears it down before manually draining so the two don't
  // race and double-mount the same chunk.
  //
  // Each record carries its own mounted DOM root and extension/code-block
  // handles (rather than those living only in the flat `previewHandles`
  // array below) so that a same-document text edit can reconcile against the
  // *previous* render's records: chunks whose `chunkSourceKey` didn't change
  // keep their existing `root`/`handles` untouched — see
  // `applyChunkReconciliation`.
  private chunkedRenderState: {
    records: MdzipChunkRecord[];
    cursor: number;
    context: MdzipMarkdownRenderContext;
    generation: number;
    animateImageHydration: boolean;
    sentinelHandle: MdzipRenderHandle | null;
    // True while an edit-triggered batch mount (the initial cold-start batch,
    // or a reconciliation's replacement middle range) is in flight for this
    // generation — as opposed to a scroll-triggered sentinel continuation,
    // which mounts an independent, non-overlapping range and is safe to run
    // concurrently. `reconcileEligible` (updatePreview) requires this to be
    // false: reconciling against a `cursor` that doesn't yet reflect an
    // in-flight mount's real progress could destroy/re-mount a range that
    // overlaps what's still being appended, leaving orphaned duplicate DOM
    // behind (the appending mount's own generation guard stops it from
    // adding *more* once superseded, but never retroactively removes what it
    // already appended in earlier loop iterations of the same call). Falling
    // back to a full reset when this is true is always correct — replaceChildren()
    // wipes out any such orphaned nodes unconditionally.
    mounting: boolean;
  } | null = null;
  // Per-generation memo of renderChunk's raw HTML output, keyed by chunk
  // index, shared between the DOM-mount path (renderAndMountChunkBatch) and
  // Copy All with Images (renderFullDocumentHtml) so whichever renders a
  // given chunk first is the only one that pays for it. A chunk's HTML is
  // written at most once per generation, never recomputed-and-compared: the
  // shipped mermaid extension mints each diagram's SVG id from a counter
  // that lives on the extension instance for the view's whole lifetime, so
  // re-rendering the same chunk twice yields different-but-valid output —
  // only a genuine write-once cache is safe to share across call sites.
  // Deliberately a separate field from chunkedRenderState (not nested in
  // it): that becomes null as soon as every chunk is mounted, but this
  // needs to stay alive for the whole generation, including after mounting
  // finishes — an idle, fully-mounted document is exactly when Copy All
  // should get full reuse.
  private chunkHtmlCache: { generation: number; html: Map<number, string> } | null = null;
  // Promise-based like packFilesDialogState, but there's no caller awaiting
  // a decision here — `abort` is Copy All's own cancellation switch, wired
  // to the dialog's Cancel button. `label` distinguishes Copy All's single
  // "Rendering the full document" phase from Copy All with Images' two
  // phases ("Rendering the document" then "Embedding images").
  private copyRenderDialogState: { done: number; total: number; label: string; abort: AbortController } | null = null;
  // Third state sharing the same dialog element as copyRenderDialogState
  // (all three are mutually exclusive) — set once rendering/embedding
  // finishes for a copy that showed the progress dialog. The clipboard
  // write itself is deliberately *not* fired automatically: the async
  // Clipboard API requires a recent user gesture, and by the time a
  // multi-second (sometimes multi-minute) prepare phase finishes, the
  // gesture that triggered Copy All has expired — Chrome rejects the write
  // with "blocked due to lack of user activation". Waiting for the user to
  // click the dialog's own Copy button gives the write a fresh gesture to
  // run inside. `perform` does the actual write when that happens.
  private copyReadyState: { perform: () => Promise<{ message: string } | { error: string } | null> } | null = null;
  // Set once a copy that showed the progress dialog finishes (a rejection
  // included — see `copyReadyState` above for why that write happens from
  // a button click, not automatically), so the completion message stays up
  // until the user dismisses it, rather than a fleeting toast easy to miss
  // after a long wait.
  private copyRenderDoneState: { message: string } | null = null;
  private navPaneWidth = 280;
  private splitRatio = 0.5;
  private resizing = false;
  // Shared overlay menu state. One menu is open at a time, so a single field
  // drives both the nav-pane file menu and the editor selection menu; `kind`
  // selects which item-builder and action-handler run. The editor variant
  // captures the selection range at open time because clicking a menu item can
  // move focus/selection before the action reads it.
  private contextMenuState:
    | { kind: 'nav'; target: MdzipNavMenuTarget; x: number; y: number }
    | { kind: 'editor'; from: number; to: number; x: number; y: number }
    | { kind: 'preview'; text: string; html: string; x: number; y: number }
    | null = null;
  private nameDialogState: {
    mode: MdzipNameDialogMode;
    dir: string;
    oldPath: string;
    value: string;
    error: string;
  } | null = null;
  private deleteDialogState: { path: string } | null = null;
  // Selected rows of the file tree (#69): `f:<path>` / `d:<path>`, in the
  // order picked, and the row a Shift+click range starts from.
  private navSelection: string[] = [];
  private navSelectionAnchor: string | null = null;
  // Folders the reader closed, kept across the tree's redraws.
  private readonly navCollapsed = new Set<string>();
  // A yes/no question in the editor's own dialog (see askConfirm()).
  private confirmDialogState: { title: string; text: string; confirm: string; resolve: (ok: boolean) => void } | null = null;
  private readonly pendingNewFolders = new Set<string>();
  private pendingReplacePath: string | null = null;
  private conversionHookPending = false;
  private conversionDocumentGeneration = 0;
  // Monotonic token bumped on every openArchive/openWorkspace call. The async
  // parse for a superseded call must not win the race and overwrite the latest
  // input, so each call captures its token and discards its result once a newer
  // open has started.
  private openGeneration = 0;
  private dragSourcePath: string | null = null;
  private dragOverElement: HTMLElement | null = null;
  private tooltipState: { text: string; x: number; y: number } | null = null;
  private tooltipShowTimer: ReturnType<typeof setTimeout> | null = null;
  private tooltipHideTimer: ReturnType<typeof setTimeout> | null = null;
  private copyToastHideTimer: ReturnType<typeof setTimeout> | null = null;
  // Not readonly: tests override these to keep the "clipboard write hangs
  // forever" case fast rather than actually waiting out the real production
  // timeouts.
  private clipboardWriteTimeoutMs = 30000;
  private clipboardFallbackWriteTimeoutMs = 15000;

  private cmEditor: EditorView | null = null;
  private readonly readOnlyCompartment = new Compartment();
  private readonly lineNumbersCompartment = new Compartment();
  private readonly whitespaceCompartment = new Compartment();
  private readonly searchCompartment = new Compartment();
  private readonly languageCompartment = new Compartment();
  private readonly historyCompartment = new Compartment();
  // The workspace's currentFileLoads for the text in cmEditor.
  private cmFileLoads = 0;
  private cmLanguage: 'markdown' | 'json' = 'markdown';
  private jsonValidity: MdzipJsonValidity | null = null;
  private jsonValidityPath: string | null = null;
  private updatingCm = false;
  private syncing = false;
  // Last value this class itself wrote to each pane's scrollTop, used to
  // recognize and ignore the echoed 'scroll' event that write produces (see
  // syncScrollFromPreview/syncScrollToPreview).
  private lastSyncedEditorScrollTop: number | null = null;
  private lastSyncedPreviewScrollTop: number | null = null;
  // See splitScrollBlocks().
  private splitBlockCache: {
    doc: unknown;
    records: unknown;
    cursor: number;
    blocks: { offsets: number[]; elements: Element[] } | null;
  } | null = null;
  // Timestamp of the most recent updatePreview() call (edit-driven or
  // otherwise). A content change that alters a mounted element's rendered
  // height (a chunk reconcile re-rendering a mermaid diagram, an image
  // finishing decode, CodeMirror re-measuring line heights after the edit
  // that triggered it) can cause a 'scroll' event with no explicit write
  // behind it — the browser's own scroll anchoring, or CodeMirror's internal
  // viewport/anchor recalculation, adjusting scrollTop on its own to keep
  // content visually pinned. That's indistinguishable from a real user
  // scroll to the listeners below, so within a brief window after a content
  // change we treat scroll events as noise from settling layout rather than
  // sync-worthy user intent — otherwise this class's own ratio-based writes
  // (raw pixel values that don't correspond to any document position
  // CodeMirror has actually measured) can themselves destabilize
  // CodeMirror's virtualized viewport measurement mid-settle.
  private lastContentChangeTime = 0;
  private static readonly SCROLL_SYNC_SETTLE_MS = 250;
  // Timestamp of the most recent genuine user-input gesture (wheel, touch,
  // mousedown — including a scrollbar-thumb drag, which lands on the same
  // element — or a key press) on each pane. Content-change-adjacent 'scroll'
  // events (see lastContentChangeTime above) turned out to be one of several
  // distinct ways a non-user-driven scroll can fire: native CSS scroll
  // anchoring reacting to an unrelated element's height changing — a chunk
  // reconcile, an image decode, or (confirmed live) an image/mermaid reveal
  // transition finishing several seconds after the edit that triggered it —
  // can smoothly drive scrollTop, frame by frame, all the way to a pane's
  // absolute end, entirely decoupled from any edit and well outside any
  // settle window. Rather than continuing to special-case each newly
  // discovered non-user cause after the fact, sync is now gated on positive
  // evidence of real user intent: a 'scroll' event is only treated as
  // sync-worthy if a genuine input gesture on that same pane happened very
  // recently. Everything else — anchoring, our own reconcile restores,
  // CodeMirror's internal viewport correction — is left alone by definition.
  private lastEditorGestureTime = 0;
  private lastPreviewGestureTime = 0;
  private static readonly SCROLL_SYNC_GESTURE_WINDOW_MS = 500;
  // Every preview re-render — whether reconciled or a full cold-start reset
  // (mountChunkedPreview unconditionally does `elPreviewContent.
  // replaceChildren()`) — has a real window where the preview is shorter
  // than before (old DOM torn down, replacement mounted asynchronously: a
  // chunk reconcile, a full reset, mermaid's async completion). If the
  // current scroll position no longer fits that transient shrink, the
  // browser clamps scrollTop to what does fit and never un-clamps once the
  // replacement's DOM restores the true height. Captured once per
  // updatePreview() call (before anything moves), restored in
  // firePreviewRendered — the one point every rendering path (reconcile,
  // cold-start, progressive, eager, mermaid-triggered or not) already calls
  // once its content is back in the DOM.
  private pendingPreviewScrollRestore: { scrollTop: number; generation: number } | null = null;
  // A #fragment from a link into another document (`other.md#heading`), held
  // until that document's preview has mounted so there is a heading to scroll
  // to. Consumed by firePreviewRendered.
  private pendingAnchorFragment: string | null = null;
  // The previewGeneration whose preview last mounted (or was claimed by an
  // entry renderer); scrollToAnchor() waits until it catches up.
  private previewMountedGeneration = -1;
  private previewMountWaiters: Array<() => void> = [];
  // True while onPreviewRendered runs — see scrollToAnchor().
  private firingPreviewRendered = false;
  private destroyed = false;
  /** Counts preview Ctrl+C copies, so a late image upgrade never overwrites a newer copy. */
  private previewCopyId = 0;
  /** The preview Ctrl+A selection's boundaries; Ctrl+C copies the whole document while it's unchanged. */
  private previewSelectAll: { start: Node; startOffset: number; end: Node; endOffset: number } | null = null;
  // After an anchor scroll, content above the target can still change height
  // (images loading or easing open, a diagram rendering) and push it out of
  // view. This holds the target at the pane's top edge until the user
  // scrolls either pane or the preview re-renders.
  // requestAnimationFrame handle of a smooth scroll to an anchor (see glidePreviewTo).
  private previewGlide: number | null = null;
  private anchorPin: ResizeObserver | null = null;
  // Each link's own target/rel from before the external-link policy touched
  // it, so a policy change can restore them before re-applying.
  private externalLinkOriginals = new WeakMap<Element, { target: string | null; rel: string | null }>();
  // Guards syncScrollToPreviewBottom against overlapping drains: set to the
  // chunkedRenderState generation currently being force-drained, null when
  // none is in flight. A second bottom-edge sync that arrives mid-drain
  // (e.g. repeated wheel events once the editor is already pinned at max
  // scrollTop) just no-ops — the in-flight call already owns finishing the
  // job for that generation.
  private bottomDrainGeneration: number | null = null;
  // Non-null while the scroll-to-bottom catch-up toast is showing (past its
  // debounce) — see syncScrollToPreviewBottom.
  private scrollCatchUpState: { done: number; total: number } | null = null;

  private markdownRenderer?: MdzipMarkdownRenderer;
  private markdownExtensions: readonly MdzipMarkdownRenderExtension[] = [];
  private frontMatterOptions: MdzipFrontMatterOptions = {};
  private entryRenderers: readonly MdzipEntryRenderer[] = [];
  private renderingService = new MdzipRenderingService();
  // Preview render memo: the preview pipeline only re-runs when one of these
  // inputs actually changed, so unrelated snapshot renders (dialogs, nav,
  // layout toggles) never reset preview DOM or re-run extension mounts.
  private previewMemo: MdzipPreviewMemo | null = null;
  private previewGeneration = 0;
  private previewAbort: AbortController | null = null;
  /** Aborts an in-flight in-place re-theme (see rethemePreview). */
  private rethemeAbort: AbortController | null = null;
  private previewHandles: MdzipRenderHandle[] = [];
  // Whether the latest preview generation has finished mounting and hydrating
  // its images; drives `whenRendered()` and gates the hydration callback.
  private previewHydrated = false;
  private renderedWaiters: Array<() => void> = [];
  private entryState: {
    key: string;
    renderer: MdzipEntryRenderer;
    handle: MdzipEntryRenderHandle | null;
    abort: AbortController;
    lastColorScheme: MdzipColorScheme;
    lastManifest: unknown;
  } | null = null;
  // Negative match cache: with only non-matching renderers registered,
  // matches() does not re-run on every snapshot render of the same entry.
  private entryMatchMissKey: string | null = null;
  private entryGeneration = 0;

  private readonly elRoot: HTMLElement;
  private readonly elDocumentStrip: HTMLElement;
  private readonly elToolbar: HTMLElement;
  private readonly elToolbarLeft: HTMLElement;
  private readonly elLayoutControls: HTMLElement;
  private readonly elToolbarControls: HTMLElement;
  private readonly elNavBtn: HTMLButtonElement;
  private readonly elTitleBtn: HTMLButtonElement;
  private readonly elDocumentInfoBtn: HTMLButtonElement;
  private readonly elPreviewBtn: HTMLButtonElement;
  private readonly elSplitBtn: HTMLButtonElement;
  private readonly elSourceBtn: HTMLButtonElement;
  private readonly elSourceIcon: HTMLElement;
  private readonly elSaveBtn: HTMLButtonElement;
  private readonly elSearchBtn: HTMLButtonElement;
  // The find bar over the preview (#62); see openFind().
  private readonly elFind: HTMLElement;
  private readonly elFindInput: HTMLInputElement;
  private readonly elFindCount: HTMLElement;
  private readonly elFindCase: HTMLButtonElement;
  private readonly elFindPrevious: HTMLButtonElement;
  private readonly elFindNext: HTMLButtonElement;
  private readonly elFindClose: HTMLButtonElement;
  private findOpen = false;
  private findMatchCase = false;
  private findState: {
    matches: Array<{ chunk: number; ordinal: number; start: number; end: number }>;
    current: number;
    // Some chunk's text isn't known yet (not drawn, not indexed).
    pending: boolean;
    texts: Array<FindText | null>;
  } | null = null;
  // Each drawn chunk's text with its nodes, until something in it changes.
  private findDomTexts = new WeakMap<Element, FindText>();
  // Every chunk's text by its source key, drawn or not, for counting.
  private readonly findTextCache = new Map<string, string>();
  private findObserver: MutationObserver | null = null;
  private findRefreshQueued = false;
  private findIndexing = false;
  // Goes to the first match once typing pauses, when it isn't drawn yet.
  private findRevealTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly elOutlineBtn: HTMLButtonElement;
  private readonly elOutlinePane: HTMLElement;
  private readonly elOutlineResizer: HTMLElement;
  private outlinePosition: MdzipOutlinePosition = 'right';
  // Null until set by the option or a drag: the style sheet's width applies.
  private outlineWidth: number | null = null;
  private outlineVisible = false;
  // The outline button's clicks, one after another (see animateOutlineChange).
  private outlineButtonTurn: Promise<void> = Promise.resolve();
  private outlineButtonPending = 0;
  private whitespaceVisible = false;
  // Which parts of the edit toolbar the last render showed (renderFormattingControls).
  private formattingShown = false;
  // The manifest keeps its own layout (form by default); the other files'
  // layout waits in documentLayout while it's open.
  private manifestLayout: MdzipWorkspaceLayout = 'preview';
  private documentLayout: MdzipWorkspaceLayout = 'preview';
  private layoutIsManifest = false;
  private manifestForm: MdzipManifestForm | null = null;
  private whitespaceControlShown = false;
  private formatJsonShown = false;
  private readonly elWhitespaceBtn: HTMLButtonElement;
  private readonly elFormatJsonBtn: HTMLButtonElement;
  private outlineOptions: MdzipOutlineViewOptions = {};
  private outline: MdzipHeadingOutline | null = null;
  private outlineGeneration = -1;
  private readonly elZoomBtn: HTMLButtonElement;
  private readonly elWidthControls: HTMLElement;
  private readonly elWidthMenuBtn: HTMLButtonElement;
  private readonly elWidthMenuIcon: HTMLElement;
  private readonly elWidthPopover: HTMLElement;
  private readonly elThemeControls: HTMLElement;
  private readonly elDarkThemeBtn: HTMLButtonElement;
  private readonly elThemeMenuBtn: HTMLButtonElement;
  private readonly elThemeMenuIcon: HTMLElement;
  private readonly elThemePopover: HTMLElement;
  private readonly elSystemThemeBtn: HTMLButtonElement;
  private readonly elLightThemeBtn: HTMLButtonElement;
  private readonly elZoomPopover: HTMLElement;
  private readonly elZoomLevel: HTMLElement;
  private readonly elWorkspaceShell: HTMLElement;
  private readonly elNavPane: HTMLElement;
  private readonly elNavResizer: HTMLElement;
  private readonly elNavTree: HTMLElement;
  private readonly elPaneStack: HTMLElement;
  private readonly elEditPane: HTMLElement;
  private readonly elEditToolbar: HTMLElement;
  private readonly elImageInput: HTMLInputElement;
  private readonly elEditorHost: HTMLElement;
  private readonly elJsonStatus: HTMLElement;
  private readonly elSplitResizer: HTMLElement;
  private readonly elPreviewPane: HTMLElement;
  private readonly elPreviewContent: HTMLElement;
  private readonly elEntryPane: HTMLElement;
  private readonly elTitleDialog: HTMLElement;
  private readonly elTitleInput: HTMLInputElement;
  private readonly elTitleValidation: HTMLElement;
  private readonly elTitleSaveBtn: HTMLButtonElement;
  private readonly elTitleResetBtn: HTMLButtonElement;
  private readonly elMetadataDialog: HTMLElement;
  private readonly elMetadataList: HTMLElement;
  private readonly elLibraryList: HTMLElement;
  private readonly elConversionDialog: HTMLElement;
  private readonly elConversionConfirmBtn: HTMLButtonElement;
  private readonly elImageInsertDialog: HTMLElement;
  private readonly elImageInsertModeMarkdown: HTMLInputElement;
  private readonly elImageInsertModeHtml: HTMLInputElement;
  private readonly elImageInsertAltInput: HTMLInputElement;
  private readonly elImageInsertSizeModeSelect: HTMLSelectElement;
  private readonly elImageInsertSizeValueInput: HTMLInputElement;
  private readonly elImageInsertPositionSelect: HTMLSelectElement;
  private readonly elImageInsertConfirmBtn: HTMLButtonElement;
  private readonly elPackFilesDialog: HTMLElement;
  private readonly elPackFilesModeDocument: HTMLInputElement;
  private readonly elPackFilesModeProject: HTMLInputElement;
  private readonly elPackFilesEntrySelect: HTMLSelectElement;
  private readonly elPackFilesConfirmBtn: HTMLButtonElement;
  private readonly elCopyRenderDialog: HTMLElement;
  private readonly elCopyRenderHeading: HTMLElement;
  private readonly elCopyRenderProgressSection: HTMLElement;
  private readonly elCopyRenderProgressBar: HTMLElement;
  private readonly elCopyRenderProgressText: HTMLElement;
  private readonly elCopyRenderReadyText: HTMLElement;
  private readonly elCopyRenderDoneText: HTMLElement;
  private readonly elCopyRenderCancelBtn: HTMLButtonElement;
  private readonly elCopyRenderReadyCancelBtn: HTMLButtonElement;
  private readonly elCopyRenderConfirmBtn: HTMLButtonElement;
  private readonly elCopyRenderDismissBtn: HTMLButtonElement;
  private readonly elNavMenu: HTMLElement;
  private readonly elNameDialog: HTMLElement;
  private readonly elNameDialogHeading: HTMLElement;
  private readonly elNameInput: HTMLInputElement;
  private readonly elNameValidation: HTMLElement;
  private readonly elNameConfirmBtn: HTMLButtonElement;
  private readonly elDeleteDialog: HTMLElement;
  private readonly elConfirmDialog: HTMLElement;
  private readonly elConfirmDialogTitle: HTMLElement;
  private readonly elConfirmDialogText: HTMLElement;
  private readonly elConfirmDialogOk: HTMLButtonElement;
  private readonly elDeleteDialogText: HTMLElement;
  private readonly elDeleteConfirmBtn: HTMLButtonElement;
  private readonly elReplaceInput: HTMLInputElement;
  private readonly elAddFilesInput: HTMLInputElement;
  private pendingAddFilesDir: string | null = null;
  private readonly elTooltip: HTMLElement;
  private readonly elCopyToast: HTMLElement;
  private readonly elEmptyState: HTMLElement;

  public constructor(container: HTMLElement, options: MdzipWorkspaceViewOptions = {}) {
    this.options = options;
    this.controlPolicy = resolveMdzipControlPolicy(options.controls);
    this.navigationMode = options.navigationMode ?? 'editor';
    this.imageHydrationAnimation = options.imageHydrationAnimation ?? 'auto';
    this.progressiveTextRendering = options.progressiveTextRendering ?? false;
    this.toolbarDensity = options.toolbarDensity ?? 'comfortable';
    this.contentDensity = options.contentDensity ?? 'comfortable';
    this.previewMaxWidth = options.previewMaxWidth;
    this.layout = options.initialLayout ?? defaultLayoutForPolicy(this.controlPolicy);
    this.systemColorSchemeQuery = container.ownerDocument.defaultView?.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
    this.systemColorSchemeQuery?.addEventListener?.('change', this.onSystemColorSchemeChange);
    this.systemColorSource = options.systemColorScheme ?? null;
    this.colorSchemePreference = options.initialColorScheme ?? 'system';
    this.colorScheme = this.resolveColorScheme(this.colorSchemePreference);
    this.navVisible = options.navigationButtonActive ?? this.navVisible;
    this.outlineOptions = typeof options.outline === 'object' ? options.outline : {};
    this.outlineVisible = typeof options.outline === 'object' ? options.outline.visible ?? false : options.outline ?? false;
    this.outlinePosition = this.outlineOptions.position === 'left' ? 'left' : 'right';
    this.outlineWidth = typeof this.outlineOptions.width === 'number' && this.outlineOptions.width > 0
      ? Math.round(this.outlineOptions.width)
      : null;
    this.whitespaceVisible = options.showWhitespace ?? false;
    this.manifestLayout = options.manifestView === 'json' ? 'source' : 'preview';
    this.markdownRenderer = options.markdownRenderer;
    this.markdownExtensions = options.markdownExtensions ?? [];
    this.frontMatterOptions = options.frontMatter ?? {};
    this.entryRenderers = options.entryRenderers ?? [];
    this.renderingService = new MdzipRenderingService(
      this.markdownRenderer ?? defaultSafeMarkdownRenderer,
      this.pipelineMarkdownExtensions()
    );
    injectStyles(container.ownerDocument);
    container.replaceChildren();
    container.innerHTML = SHELL_HTML;

    const q = <T extends HTMLElement>(sel: string): T =>
      container.querySelector<T>(sel) as T;

    this.elRoot = q('.mdzip-root');
    this.applyDensityClasses();
    this.elDocumentStrip = q('[data-ref="document-strip"]');
    this.elToolbar = q('[data-ref="toolbar"]');
    this.elToolbarLeft = q('.toolbar-left');
    this.elLayoutControls = q('[data-ref="layout-controls"]');
    this.elToolbarControls = q('[data-ref="toolbar-controls"]');
    this.elNavBtn = q('[data-ref="nav-btn"]');
    this.elTitleBtn = q('[data-ref="title-btn"]');
    this.elDocumentInfoBtn = q('[data-ref="document-info-btn"]');
    this.elPreviewBtn = q('[data-ref="preview-btn"]');
    this.elSplitBtn = q('[data-ref="split-btn"]');
    this.elSourceBtn = q('[data-ref="source-btn"]');
    this.elSourceIcon = q('[data-ref="source-icon"]');
    this.elSaveBtn = q('[data-ref="save-btn"]');
    this.elSearchBtn = q('[data-ref="search-btn"]');
    this.elFind = q('[data-ref="preview-find"]');
    this.elFindInput = q('[data-ref="preview-find-input"]');
    this.elFindCount = q('[data-ref="preview-find-count"]');
    this.elFindCase = q('[data-ref="preview-find-case"]');
    this.elFindPrevious = q('[data-ref="preview-find-previous"]');
    this.elFindNext = q('[data-ref="preview-find-next"]');
    this.elFindClose = q('[data-ref="preview-find-close"]');
    this.elOutlineBtn = q('[data-ref="outline-btn"]');
    this.elWhitespaceBtn = q('[data-ref="whitespace-btn"]');
    this.elFormatJsonBtn = q('[data-ref="format-json-btn"]');
    this.elOutlinePane = q('[data-ref="outline-pane"]');
    this.elOutlineResizer = q('[data-ref="outline-resizer"]');
    this.elZoomBtn = q('[data-ref="zoom-btn"]');
    this.elWidthControls = q('[data-ref="width-controls"]');
    this.elWidthMenuBtn = q('[data-ref="width-menu-btn"]');
    this.elWidthMenuIcon = q('[data-ref="width-menu-icon"]');
    this.elWidthPopover = q('[data-ref="width-popover"]');
    this.elThemeControls = q('[data-ref="theme-controls"]');
    this.elDarkThemeBtn = q('[data-ref="dark-theme-btn"]');
    this.elThemeMenuBtn = q('[data-ref="theme-menu-btn"]');
    this.elThemeMenuIcon = q('[data-ref="theme-menu-icon"]');
    this.elThemePopover = q('[data-ref="theme-popover"]');
    this.elSystemThemeBtn = q('[data-ref="system-theme-btn"]');
    this.elLightThemeBtn = q('[data-ref="light-theme-btn"]');
    this.elZoomPopover = q('[data-ref="zoom-popover"]');
    this.elZoomLevel = q('[data-ref="zoom-level"]');
    this.elWorkspaceShell = q('[data-ref="workspace-shell"]');
    this.elNavPane = q('[data-ref="nav-pane"]');
    this.elNavResizer = q('[data-ref="nav-resizer"]');
    this.elNavTree = q('[data-ref="nav-tree"]');
    this.elPaneStack = q('[data-ref="pane-stack"]');
    this.elEditPane = q('[data-ref="edit-pane"]');
    this.elEditToolbar = q('[data-ref="edit-toolbar"]');
    this.elImageInput = q('[data-ref="image-input"]');
    this.elEditorHost = q('[data-ref="editor-host"]');
    this.elJsonStatus = q('[data-ref="json-status"]');
    this.elSplitResizer = q('[data-ref="split-resizer"]');
    this.elPreviewPane = q('[data-ref="preview-pane"]');
    this.elPreviewContent = q('[data-ref="preview-content"]');
    this.elEntryPane = q('[data-ref="entry-pane"]');
    this.elTitleDialog = q('[data-ref="title-dialog"]');
    this.elTitleInput = q('[data-ref="title-input"]');
    this.elTitleValidation = q('[data-ref="title-validation"]');
    this.elTitleSaveBtn = q('[data-ref="title-save-btn"]');
    this.elTitleResetBtn = q('[data-ref="title-reset-btn"]');
    this.elMetadataDialog = q('[data-ref="metadata-dialog"]');
    this.elMetadataList = q('[data-ref="metadata-list"]');
    this.elLibraryList = q('[data-ref="library-list"]');
    this.elConversionDialog = q('[data-ref="conversion-dialog"]');
    this.elConversionConfirmBtn = q('[data-ref="conversion-confirm-btn"]');
    this.elImageInsertDialog = q('[data-ref="image-insert-dialog"]');
    this.elImageInsertModeMarkdown = q('[data-ref="image-insert-mode-markdown"]');
    this.elImageInsertModeHtml = q('[data-ref="image-insert-mode-html"]');
    this.elImageInsertAltInput = q('[data-ref="image-insert-alt"]');
    this.elImageInsertSizeModeSelect = q('[data-ref="image-insert-size-mode"]');
    this.elImageInsertSizeValueInput = q('[data-ref="image-insert-size-value"]');
    this.elImageInsertPositionSelect = q('[data-ref="image-insert-position"]');
    this.elImageInsertConfirmBtn = q('[data-ref="image-insert-confirm-btn"]');
    this.elPackFilesDialog = q('[data-ref="pack-files-dialog"]');
    this.elPackFilesModeDocument = q('[data-ref="pack-files-mode-document"]');
    this.elPackFilesModeProject = q('[data-ref="pack-files-mode-project"]');
    this.elPackFilesEntrySelect = q('[data-ref="pack-files-entry"]');
    this.elPackFilesConfirmBtn = q('[data-ref="pack-files-confirm-btn"]');
    this.elCopyRenderDialog = q('[data-ref="copy-render-dialog"]');
    this.elCopyRenderHeading = q('[data-ref="copy-render-heading"]');
    this.elCopyRenderProgressSection = q('[data-ref="copy-render-progress-section"]');
    this.elCopyRenderProgressBar = q('[data-ref="copy-render-progress-bar"]');
    this.elCopyRenderProgressText = q('[data-ref="copy-render-progress-text"]');
    this.elCopyRenderReadyText = q('[data-ref="copy-render-ready-text"]');
    this.elCopyRenderDoneText = q('[data-ref="copy-render-done-text"]');
    this.elCopyRenderCancelBtn = q('[data-ref="copy-render-cancel-btn"]');
    this.elCopyRenderReadyCancelBtn = q('[data-ref="copy-render-ready-cancel-btn"]');
    this.elCopyRenderConfirmBtn = q('[data-ref="copy-render-confirm-btn"]');
    this.elCopyRenderDismissBtn = q('[data-ref="copy-render-dismiss-btn"]');
    this.elNavMenu = q('[data-ref="nav-menu"]');
    this.elNameDialog = q('[data-ref="name-dialog"]');
    this.elNameDialogHeading = q('[data-ref="name-dialog-heading"]');
    this.elNameInput = q('[data-ref="name-input"]');
    this.elNameValidation = q('[data-ref="name-validation"]');
    this.elNameConfirmBtn = q('[data-ref="name-confirm-btn"]');
    this.elDeleteDialog = q('[data-ref="delete-dialog"]');
    this.elConfirmDialog = q('[data-ref="confirm-dialog"]');
    this.elConfirmDialogTitle = q('[data-ref="confirm-dialog-title"]');
    this.elConfirmDialogText = q('[data-ref="confirm-dialog-text"]');
    this.elConfirmDialogOk = q('[data-ref="confirm-dialog-ok"]');
    this.elDeleteDialogText = q('[data-ref="delete-dialog-text"]');
    this.elDeleteConfirmBtn = q('[data-ref="delete-confirm-btn"]');
    this.elReplaceInput = q('[data-ref="replace-input"]');
    this.elAddFilesInput = q('[data-ref="add-files-input"]');
    this.elTooltip = q('[data-ref="tooltip"]');
    this.elCopyToast = q('[data-ref="copy-toast"]');
    this.elEmptyState = q('[data-ref="empty-state"]');

    this.prepareTooltips();
    this.attachEvents();
    this.render();
  }

  /**
   * Opens an `.mdz` archive or Markdown file from raw bytes.
   *
   * Parses the ZIP and resolves all assets in the browser. For large archives
   * this can take several seconds. Prefer {@link openWorkspace} when the host
   * has already parsed the archive on the native side.
   */
  public async open(bytes: Uint8Array, options: MdzipWorkspaceOpenOptions = {}): Promise<void> {
    await this.openArchive(bytes, options);
  }

  public async openArchive(bytes: Uint8Array, options: MdzipWorkspaceOpenOptions = {}): Promise<void> {
    const generation = ++this.openGeneration;
    this.unsub?.();
    this.resetRenderingState();
    this.cmEditor?.destroy();
    this.cmEditor = null;
    this.workspace?.dispose();
    this.workspace = null;
    this.replaceAssetSession(null);
    this.conversionDocumentGeneration += 1;

    try {
      const ws = await MdzipWorkspaceService.open(bytes, options);
      if (generation !== this.openGeneration) {
        // A newer open() started while this parse was in flight; discard this
        // stale result so the latest input remains authoritative.
        return;
      }
      this.workspace = ws;
      this.replaceAssetSession(new MdzipAssetSession(
        ws,
        ws.snapshot().workspace.assets,
        this.elRoot.ownerDocument,
        {
          cache: this.options.assetCache,
          sourceId: () => mdzipArchiveSourceId(bytes),
          onFailed: this.options.onFailed
        }
      ));
      const snap = ws.snapshot();
      if (snap.sourceFormat === 'markdown') {
        this.navVisible = false;
      }
      this.layout = this.validLayoutForSnapshot(
        this.options.initialLayout ?? defaultLayoutForPolicy(this.controlPolicy),
        snap
      );
      await this.ensureCmEditor();
      if (generation !== this.openGeneration) {
        return;
      }
      this.unsub = ws.subscribe((event) => {
        if (event.changes.includes('asset')) {
          this.replaceAssetSession(new MdzipAssetSession(
            ws,
            event.snapshot.workspace.assets,
            this.elRoot.ownerDocument,
            {
              cache: this.options.assetCache,
              sourceId: () => mdzipArchiveSourceId(event.snapshot.archiveBytes),
              onFailed: this.options.onFailed
            }
          ));
        }
        if (event.changes.includes('workspace') || event.changes.includes('document')) {
          this.conversionDocumentGeneration += 1;
        }
        this.render();
        void this.notifyChanged(event);
      });
      this.render();
      void this.notifyChanged(this.initialWorkspaceEvent(ws.snapshot()));
    } catch (error) {
      if (generation !== this.openGeneration) {
        return;
      }
      this.options.onFailed?.(error);
    }
  }

  /**
   * Opens a pre-parsed `MdzWorkspace` without rebuilding the archive.
   *
   * Use this when the host (e.g. a VS Code extension) has already called
   * `MdzipWorkspaceService.open()` on the native side and can pass the workspace
   * object directly. Significantly faster than {@link open} for large archives
   * because no ZIP parsing or asset decompression occurs in the browser.
   *
   * Assets must expose either `readDataUri` or `readBytes` so that subsequent
   * ZIP rebuilds (e.g. on paste or asset removal) can read their bytes.
   * Since 1.2.7, non-entry-point documents are lazy when the workspace was
   * opened with `includeLazyDocumentReaders`: `text` is `''`, `isLazy` is
   * `true`, and the content is only reachable via the `readText()` closure.
   * Fields present at runtime but absent from the TypeScript interface —
   * `validation`, `orphanedAssets`, and `asset.kind` — must be preserved on the
   * workspace object or operations that depend on them will fail.
   *
   * WARNING: `readText`, `readBytes`, and `readDataUri` are closures and do
   * not survive serialization boundaries such as `postMessage` to a webview.
   * Hosts that serialize the workspace must materialize them first — resolve
   * `readText()` into `text` for each document and `readDataUri()` into a data
   * field for each asset — or rehydrate the reader functions on the far side.
   * A document that arrives with `isLazy: true`, empty `text`, and no
   * `readText` makes opening or archive rebuilds throw
   * `ERR_LAZY_TEXT_UNAVAILABLE` instead of silently producing an empty file.
   */
  public async openWorkspace(workspace: MdzWorkspace, options: MdzipWorkspaceOpenOptions = {}): Promise<void> {
    const generation = ++this.openGeneration;
    this.unsub?.();
    this.resetRenderingState();
    this.cmEditor?.destroy();
    this.cmEditor = null;
    this.workspace?.dispose();
    this.workspace = null;
    this.replaceAssetSession(null);
    this.conversionDocumentGeneration += 1;

    try {
      const ws = await MdzipWorkspaceService.openWorkspace(workspace, options);
      if (generation !== this.openGeneration) {
        // A newer open started while this parse was in flight; discard it.
        return;
      }
      this.workspace = ws;
      this.replaceAssetSession(new MdzipAssetSession(
        ws,
        ws.snapshot().workspace.assets,
        this.elRoot.ownerDocument,
        {
          cache: this.options.assetCache,
          sourceId: options.assetSourceId
            ?? (options.archiveBytes ? () => mdzipArchiveSourceId(options.archiveBytes as Uint8Array) : undefined),
          onFailed: this.options.onFailed
        }
      ));
      const snap = ws.snapshot();
      this.layout = this.validLayoutForSnapshot(
        this.options.initialLayout ?? defaultLayoutForPolicy(this.controlPolicy),
        snap
      );
      await this.ensureCmEditor();
      if (generation !== this.openGeneration) {
        return;
      }
      this.unsub = ws.subscribe((event) => {
        if (event.changes.includes('asset')) {
          this.replaceAssetSession(new MdzipAssetSession(
            ws,
            event.snapshot.workspace.assets,
            this.elRoot.ownerDocument,
            {
              cache: this.options.assetCache,
              sourceId: event.snapshot.archiveBytes.length
                ? () => mdzipArchiveSourceId(event.snapshot.archiveBytes)
                : undefined,
              onFailed: this.options.onFailed
            }
          ));
        }
        if (event.changes.includes('workspace') || event.changes.includes('document')) {
          this.conversionDocumentGeneration += 1;
        }
        this.render();
        void this.notifyChanged(event);
      });
      this.render();
      // A lazy workspace handed over without archiveBytes can only be exported
      // by rebuilding it, reading every lazy document first — and the host that
      // passed it in already holds those bytes. Skip reporting them on open.
      const initialBytesNeedRebuild = !options.archiveBytes?.length
        && workspace.documents.some((document) => document.isLazy);
      void this.notifyChanged(this.initialWorkspaceEvent(ws.snapshot()), { reportBytes: !initialBytesNeedRebuild });
    } catch (error) {
      if (generation !== this.openGeneration) {
        return;
      }
      this.options.onFailed?.(error);
    }
  }

  public async flush(): Promise<MdzipEditorSnapshot | null> {
    return this.workspace?.flush() ?? null;
  }

  public async serialize(): Promise<Blob | null> {
    return this.workspace?.serialize() ?? null;
  }

  public async getCurrentSnapshot(): Promise<MdzipEditorSnapshot | null> {
    return this.workspace?.getCurrentSnapshot() ?? null;
  }

  public markPersisted(): void {
    this.workspace?.markPersisted();
  }

  public async addAsset(archivePath: string, fileBytes: Uint8Array): Promise<void> {
    await this.workspace?.addAsset(archivePath, fileBytes);
  }

  public async replaceAsset(archivePath: string, fileBytes: Uint8Array): Promise<boolean> {
    return this.workspace?.replaceAsset(archivePath, fileBytes) ?? false;
  }

  public async removeAsset(
    archivePath: string,
    options?: MdzipRemoveAssetOptions
  ): Promise<boolean> {
    return this.workspace?.removeAsset(archivePath, options) ?? false;
  }

  public async removeFile(archivePath: string): Promise<boolean> {
    return this.workspace?.removeFile(archivePath) ?? false;
  }

  public async renameFile(oldPath: string, newPath: string): Promise<boolean> {
    return this.workspace?.renameFile(oldPath, newPath) ?? false;
  }

  public async setEntryPoint(archivePath: string): Promise<boolean> {
    return this.workspace?.setEntryPoint(archivePath) ?? false;
  }

  public async setCoverImage(archivePath: string | null): Promise<boolean> {
    return this.workspace?.setCoverImage(archivePath) ?? false;
  }

  public listAssets(): MdzWorkspaceAsset[] {
    return this.workspace?.listAssets() ?? [];
  }

  public canExecuteCommand(command: MdzipEditorCommand): boolean {
    // Availability is currently uniform across commands; the parameter is
    // kept so per-command policies stay a non-breaking change.
    void command;
    const snapshot = this.workspace?.snapshot();
    if (!snapshot || snapshot.mode === 'read-only'
      || snapshot.currentPathType !== 'markdown') {
      return false;
    }
    return true;
  }

  public async executeCommand(command: MdzipEditorCommand, file?: File): Promise<boolean> {
    await this.ensureCmEditor(true);
    if (!this.canExecuteCommand(command)) {
      return false;
    }
    if (command === 'insert-image') {
      if (this.workspace?.sourceFormat === 'markdown') {
        this.requestMdzConversion(file
          ? { kind: 'image-file', file, source: 'picker' }
          : { kind: 'image-picker' });
        return true;
      }
      if (file) {
        await this.insertImageFile(file, 'picker');
      } else {
        this.elImageInput.click();
      }
      return true;
    }
    this.applyMarkdownFormat(command);
    return true;
  }

  // Backs the editor's formatting keybindings (Mod-b/i/k/e). Returns false when
  // the command can't run (read-only, non-markdown) so the key passes through.
  private runFormatShortcut(command: Exclude<MdzipEditorCommand, 'insert-image'>): boolean {
    if (!this.canExecuteCommand(command)) {
      return false;
    }
    this.applyMarkdownFormat(command);
    return true;
  }

  /**
   * Opens find for the current document. In the View layout it's a find
   * bar over the preview that searches the rendered text, the whole
   * document including parts not drawn yet, and leaves the layout as it is.
   * In Edit and Split it's CodeMirror's find/replace panel. Works in
   * read-only (Viewer) hosts too. When the preview belongs to an entry
   * renderer, switches to split/source for the panel.
   */
  public async openSearch(): Promise<boolean> {
    if (!this.controlPolicy.search) {
      return false;
    }
    const snapshot = this.workspace?.snapshot();
    if (!snapshot || snapshot.currentPathType !== 'markdown') {
      return false;
    }
    if (this.findApplies(snapshot)) {
      this.openFind();
      return true;
    }
    if (this.layout === 'preview') {
      const nextLayout = this.controlPolicy.layout.split
        ? 'split'
        : this.controlPolicy.layout.source ? 'source' : null;
      if (!nextLayout) {
        return false;
      }
      await this.setLayout(nextLayout);
    }
    const editor = await this.ensureCmEditor(true);
    if (!editor) {
      return false;
    }
    editor.focus();
    return openSearchPanel(editor);
  }

  public closeSearch(): boolean {
    if (this.findOpen) {
      return this.closeFind();
    }
    return this.cmEditor ? closeSearchPanel(this.cmEditor) : false;
  }

  /** Whether the find bar is open over the preview. */
  public get isFindOpen(): boolean {
    return this.findOpen;
  }

  // --- Find in the preview (#62) ---------------------------------------------------

  private findApplies(snapshot = this.workspace?.snapshot()): boolean {
    return !!snapshot && this.controlPolicy.search && this.layout === 'preview'
      && snapshot.currentPathType === 'markdown' && !this.entryState;
  }

  private openFind(): void {
    const doc = this.elRoot.ownerDocument;
    // Like a browser: a short selection in the document becomes the query.
    const selection = doc.getSelection?.();
    if (selection && selection.rangeCount && selection.anchorNode && this.elPreviewContent.contains(selection.anchorNode)) {
      const selected = selection.toString().trim();
      if (selected && selected.length <= 200 && !/\n/.test(selected)) {
        this.elFindInput.value = selected;
      }
    }
    this.findOpen = true;
    this.elFind.hidden = false;
    this.elSearchBtn.classList.add('active');
    this.elFindInput.focus();
    this.elFindInput.select();
    if (!this.findObserver && typeof MutationObserver !== 'undefined') {
      this.findObserver = new MutationObserver((records) => {
        for (const record of records) {
          const target = record.target.nodeType === 1 ? record.target as Element : record.target.parentElement;
          const root = target?.closest('.mdzip-chunk') ?? this.elPreviewContent;
          this.findDomTexts.delete(root);
        }
        this.scheduleFindRefresh();
      });
      this.findObserver.observe(this.elPreviewContent, { childList: true, subtree: true, characterData: true });
    }
    this.refreshFind('viewport');
    this.revealFindMatchSoon();
  }

  // When the current match is in a chunk not drawn yet, draws it and goes
  // there once typing pauses (the next keystroke starts the wait again).
  private revealFindMatchSoon(): void {
    if (this.findRevealTimer !== null) {
      clearTimeout(this.findRevealTimer);
    }
    this.findRevealTimer = setTimeout(() => {
      this.findRevealTimer = null;
      void this.moveFind(0);
    }, 300);
  }

  private closeFind(restoreFocus = true): boolean {
    if (!this.findOpen) {
      return false;
    }
    const doc = this.elRoot.ownerDocument;
    const hadFocus = this.elFind.contains(doc.activeElement);
    this.findOpen = false;
    if (this.findRevealTimer !== null) {
      clearTimeout(this.findRevealTimer);
      this.findRevealTimer = null;
    }
    this.elFind.hidden = true;
    this.elSearchBtn.classList.remove('active');
    this.findState = null;
    this.findObserver?.disconnect();
    this.findObserver = null;
    this.findDomTexts = new WeakMap();
    setFindHighlights(doc, this, [], null);
    if (restoreFocus && hadFocus) {
      this.elPreviewPane.focus({ preventScroll: true });
    }
    return true;
  }

  private scheduleFindRefresh(): void {
    if (this.findRefreshQueued) {
      return;
    }
    this.findRefreshQueued = true;
    requestAnimationFrame(() => {
      this.findRefreshQueued = false;
      this.refreshFind('keep');
    });
  }

  // The chunks of the document, drawn or not. Without chunks (a custom
  // renderer), the whole preview is one.
  private findChunks(): Array<{ key: string | null; root: Element | null; index: number }> {
    const state = this.chunkedRenderState;
    if (!state) {
      return [{ key: null, root: this.elPreviewContent, index: 0 }];
    }
    return state.records.map((record, index) => ({
      key: record.key,
      root: record.root && record.root.isConnected ? record.root : null,
      index
    }));
  }

  /**
   * Matches the query against every chunk's text and repaints. `viewport`
   * (a new query) makes the first match at or below the top of the pane
   * current and scrolls to it; `keep` (the document changed under the bar)
   * keeps the current match.
   */
  private refreshFind(mode: 'viewport' | 'keep', scroll = mode === 'viewport'): void {
    if (!this.findOpen || this.destroyed) {
      return;
    }
    const previous = this.findState;
    const pattern = findPattern(this.elFindInput.value, this.findMatchCase);
    const matches: Array<{ chunk: number; ordinal: number; start: number; end: number }> = [];
    const texts: Array<FindText | null> = [];
    let pending = false;
    const chunks = this.findChunks();
    if (pattern) {
      for (const chunk of chunks) {
        let dom: FindText | null = null;
        let text: string | undefined;
        if (chunk.root) {
          dom = this.findDomTexts.get(chunk.root) ?? null;
          if (!dom) {
            dom = collectFindText(chunk.root);
            this.findDomTexts.set(chunk.root, dom);
          }
          text = dom.text;
          if (chunk.key !== null) {
            this.findTextCache.set(chunk.key, text);
          }
        } else if (chunk.key !== null) {
          text = this.findTextCache.get(chunk.key);
        }
        texts.push(dom);
        if (text === undefined) {
          pending = true;
          continue;
        }
        let ordinal = 0;
        for (const [start, end] of findMatches(text, pattern)) {
          matches.push({ chunk: chunk.index, ordinal: ordinal++, start, end });
        }
      }
    }
    let current = -1;
    if (matches.length) {
      const was = mode === 'keep' && previous && previous.current >= 0 ? previous.matches[previous.current] : null;
      if (was) {
        current = matches.findIndex((match) => match.chunk === was.chunk && match.ordinal === was.ordinal);
        if (current < 0) {
          current = Math.min(previous!.current, matches.length - 1);
        }
      } else {
        current = this.firstFindMatchInView(matches, chunks, texts);
        // A first match (perhaps found by the background count): show it,
        // drawing its chunk first when it isn't yet.
        scroll = true;
        if (!texts[matches[current].chunk]) {
          this.revealFindMatchSoon();
        }
      }
    }
    this.findState = { matches, current, pending, texts };
    this.paintFind(scroll);
    if (pending) {
      this.indexFindChunks();
    }
  }

  // The first match at or below the top of the preview pane, or the first.
  private firstFindMatchInView(
    matches: Array<{ chunk: number; start: number; end: number }>,
    chunks: Array<{ root: Element | null }>,
    texts: Array<FindText | null>
  ): number {
    const paneTop = this.elPreviewPane.getBoundingClientRect().top;
    let skipped = -1;
    for (let i = 0; i < matches.length; i += 1) {
      const match = matches[i];
      const root = chunks[match.chunk]?.root;
      const dom = texts[match.chunk];
      if (!root || !dom) {
        // Not drawn yet: below what is.
        return i;
      }
      if (match.chunk === skipped) {
        continue;
      }
      if (root.getBoundingClientRect().bottom < paneTop) {
        skipped = match.chunk;
        continue;
      }
      const range = findRange(dom, match.start, match.end);
      if (!range || typeof range.getBoundingClientRect !== 'function' || range.getBoundingClientRect().top >= paneTop - 1) {
        return i;
      }
    }
    return 0;
  }

  // Highlights the matches near the current one (all of them, up to a
  // thousand) and the current one, and updates the count.
  private paintFind(scroll: boolean): void {
    const state = this.findState;
    const all: Range[] = [];
    let currentRange: Range | null = null;
    if (state && state.current >= 0) {
      const from = Math.max(0, state.current - 500);
      const to = Math.min(state.matches.length, state.current + 500);
      for (let i = from; i < to; i += 1) {
        const match = state.matches[i];
        const dom = state.texts[match.chunk];
        const range = dom ? findRange(dom, match.start, match.end) : null;
        if (!range) {
          continue;
        }
        if (i === state.current) {
          currentRange = range;
        } else {
          all.push(range);
        }
      }
    }
    setFindHighlights(this.elRoot.ownerDocument, this, all, currentRange);
    const query = this.elFindInput.value.trim();
    const total = state?.matches.length ?? 0;
    let label = '';
    if (query && state) {
      if (!total) {
        label = state.pending ? 'Searching…' : 'No results';
      } else {
        label = `${state.current + 1} of ${total}${state.pending ? '+' : ''}`;
      }
    }
    this.elFindCount.textContent = label;
    this.elFind.classList.toggle('no-results', !!query && !!state && !total && !state.pending);
    this.elFindPrevious.disabled = total === 0;
    this.elFindNext.disabled = total === 0;
    if (scroll && currentRange) {
      this.scrollFindRangeIntoView(currentRange);
    }
  }

  private scrollFindRangeIntoView(range: Range): void {
    if (typeof range.getBoundingClientRect !== 'function') {
      return;
    }
    const pane = this.elPreviewPane;
    const rect = range.getBoundingClientRect();
    const paneRect = pane.getBoundingClientRect();
    // Below the find bar, above the bottom edge.
    if (rect.top >= paneRect.top + this.elFind.offsetHeight + 16 && rect.bottom <= paneRect.bottom - 16) {
      return;
    }
    this.releaseAnchorPin();
    pane.scrollTop += rect.top - paneRect.top - pane.clientHeight / 3;
  }

  /**
   * Goes to the next (1) or previous (-1) match, drawing its chunk first
   * when it isn't yet. A current match that hasn't been shown (its chunk
   * isn't drawn) is gone to first, not skipped; 0 only does that.
   */
  private async moveFind(delta: 1 | -1 | 0): Promise<void> {
    const state = this.findState;
    if (!this.findOpen || !state || !state.matches.length) {
      return;
    }
    const total = state.matches.length;
    const unseen = state.current >= 0 && !state.texts[state.matches[state.current].chunk];
    if (!unseen) {
      if (delta === 0) {
        return;
      }
      const from = state.current < 0 ? (delta > 0 ? -1 : 0) : state.current;
      state.current = (from + delta + total) % total;
    }
    const match = state.matches[state.current];
    if (!state.texts[match.chunk]) {
      await this.mountChunksThrough(match.chunk);
      this.findDomTexts = new WeakMap();
      this.refreshFind('keep', true);
      return;
    }
    this.paintFind(true);
  }

  // Draws the chunks up to and including `index`, as scrollToAnchor() does.
  private async mountChunksThrough(index: number): Promise<void> {
    const pending = this.chunkedRenderState;
    if (!pending || pending.cursor > index) {
      return;
    }
    await this.drainRemainingChunks(pending, () => {}, new AbortController().signal, index);
    const remaining = this.chunkedRenderState;
    if (remaining && remaining.generation === pending.generation && !remaining.sentinelHandle
      && remaining.cursor < remaining.records.length) {
      this.armChunkSentinel(remaining.records, remaining.cursor, remaining.context, remaining.generation, remaining.animateImageHydration);
    }
  }

  /**
   * Finds the text of chunks not drawn yet, a few at a time between frames,
   * so the count covers the whole document: each chunk's HTML (cached, or
   * rendered) in a detached fragment, read the same way as the preview.
   */
  private indexFindChunks(): void {
    const state = this.chunkedRenderState;
    if (this.findIndexing || !state) {
      return;
    }
    this.findIndexing = true;
    const records = state.records;
    const generation = state.generation;
    const live = new Set(records.map((record) => record.key));
    for (const key of Array.from(this.findTextCache.keys())) {
      if (!live.has(key)) {
        this.findTextCache.delete(key);
      }
    }
    const run = async () => {
      let batchStart = performance.now();
      for (let i = 0; i < records.length; i += 1) {
        if (!this.findOpen || this.destroyed || this.chunkedRenderState?.records !== records) {
          return;
        }
        const record = records[i];
        if ((record.root && record.root.isConnected) || this.findTextCache.has(record.key)) {
          continue;
        }
        let html = record.html
          ?? (this.chunkHtmlCache?.generation === generation ? this.chunkHtmlCache.html.get(i) : undefined);
        if (html === undefined) {
          const result = this.renderingService.renderChunk(record.tokens, state.context, { index: i, markBlocks: true });
          html = typeof result === 'string' ? result : await result;
        }
        this.findTextCache.set(record.key, collectFindText(this.inertPreviewFragment(html)).text);
        if (performance.now() - batchStart > 12) {
          this.refreshFind('keep', false);
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          batchStart = performance.now();
        }
      }
    };
    void run()
      .catch((error) => {
        if ((error as { name?: string } | null)?.name !== 'AbortError') {
          this.options.onFailed?.(error);
        }
      })
      .finally(() => {
        this.findIndexing = false;
        if (this.findOpen && !this.destroyed && this.chunkedRenderState?.records === records) {
          this.refreshFind('keep', false);
        }
      });
  }

  public async convertToMdz(): Promise<boolean> {
    if (!this.workspace || this.workspace.mode === 'read-only') {
      return false;
    }
    try {
      const converted = await this.workspace.convertToMdz();
      this.render();
      return converted;
    } catch (error) {
      this.options.onFailed?.(error);
      return false;
    }
  }

  public focus(): void {
    this.cmEditor?.focus();
  }

  public destroy(): void {
    this.closeFind(false);
    this.systemColorSchemeQuery?.removeEventListener?.('change', this.onSystemColorSchemeChange);
    this.conversionDocumentGeneration += 1;
    this.resolveImageInsertDialog(null);
    this.resolvePackFilesDialog(null);
    try {
      this.unsub?.();
    } catch {
      // Ignore subscription cleanup errors
    }
    this.resetPreviewState();
    this.replaceAssetSession(null);
    this.teardownEntryRenderer();
    this.outline?.destroy();
    this.outline = null;
    // Release any whenRendered() waiters so their promises do not hang.
    this.flushRenderedWaiters();
    this.destroyed = true;
    this.markPreviewMounted();
    this.releaseAnchorPin();
    try {
      this.workspace?.dispose();
    } catch {
      // Ignore worker teardown errors
    }
    try {
      this.cmEditor?.destroy();
    } catch {
      // Ignore CodeMirror cleanup errors
    }
    try {
      this.elRoot?.remove();
    } catch {
      // Ignore DOM cleanup errors
    }
  }

  /**
   * Replaces the rendering configuration without recreating the view (and
   * therefore without re-opening the workspace). Wrappers call this when
   * renderer props change; the cost is one preview re-render and entry
   * renderer re-match.
   */
  public setRenderingOptions(options: MdzipRenderingOptions): void {
    if ('markdownRenderer' in options) {
      this.markdownRenderer = options.markdownRenderer ?? undefined;
    }
    if (options.markdownExtensions) {
      this.markdownExtensions = options.markdownExtensions;
    }
    if (options.frontMatter) {
      this.frontMatterOptions = options.frontMatter;
    }
    if (options.entryRenderers) {
      this.entryRenderers = options.entryRenderers;
    }
    this.renderingService = new MdzipRenderingService(
      this.markdownRenderer ?? defaultSafeMarkdownRenderer,
      this.pipelineMarkdownExtensions()
    );
    this.resetPreviewState();
    this.teardownEntryRenderer();
    this.entryMatchMissKey = null;
    this.render();
  }

  /**
   * The extensions actually handed to `MdzipRenderingService`: the front
   * matter extension first (always on — see `frontMatterOptions`), then
   * whatever extensions the host passed via `markdownExtensions`. A fresh
   * front matter extension instance is created each time this runs (view
   * construction, `setRenderingOptions`), which is fine — its per-render
   * state lives in a `WeakMap` keyed by the render context, not on the
   * extension instance across renders.
   */
  private pipelineMarkdownExtensions(): readonly MdzipMarkdownRenderExtension[] {
    return [mdzipFrontMatterExtension(this.frontMatterOptions), ...this.markdownExtensions];
  }

  /**
   * Chunking options combining every registered extension's
   * {@link MdzipMarkdownRenderExtension.shouldIsolateChunk} — see that doc
   * comment for why a token an extension owns needs its own chunk regardless
   * of the size budget — with the same treatment built in for any token that
   * embeds an image ({@link tokenEmbedsImage}'s doc comment), plus a forced
   * chunk boundary at every heading ({@link tokenIsHeading}'s doc comment)
   * so unrelated sections never share a chunk.
   */
  private chunkOptions(): MdzipChunkOptions {
    const extensions = this.pipelineMarkdownExtensions();
    return {
      shouldIsolate: (token) => tokenEmbedsImage(token) || extensions.some((ext) => ext.shouldIsolateChunk?.(token)),
      shouldStartChunk: tokenIsHeading
    };
  }

  /**
   * Replaces the view control policy without recreating the workspace or
   * CodeMirror editor. In particular, `lineNumbers` is reconfigured through a
   * CodeMirror compartment so text, selection, focus, scroll, and undo history
   * stay intact.
   */
  public setControls(controls: MdzipControlPreset | MdzipControlPolicy | undefined): void {
    const next = resolveMdzipControlPolicy(controls);
    const lineNumbersChanged = next.lineNumbers !== this.controlPolicy.lineNumbers;
    const searchChanged = next.search !== this.controlPolicy.search;
    // codeBlockTools chrome is only attached when the preview HTML actually
    // re-mounts (mountPreviewHtml/mountProgressivePreview), which updatePreview()
    // skips via its memo when nothing document-facing changed. Unlike
    // lineNumbers/search (live CodeMirror compartment reconfigures), there's
    // no live DOM toggle for already-rendered code blocks, so the memo has to
    // be busted to pick up the new policy — same reason
    // setImageHydrationAnimation calls resetPreviewState() below.
    const codeBlockToolsChanged = next.codeBlockTools !== this.controlPolicy.codeBlockTools;
    this.controlPolicy = next;
    if (lineNumbersChanged && this.cmEditor) {
      this.cmEditor.dispatch({
        effects: this.lineNumbersCompartment.reconfigure(
          next.lineNumbers ? lineNumbers() : []
        )
      });
    }
    if (searchChanged && this.cmEditor) {
      if (!next.search) {
        closeSearchPanel(this.cmEditor);
      }
      this.cmEditor.dispatch({
        effects: this.searchCompartment.reconfigure(
          next.search ? [search({ top: true }), keymap.of(searchKeymap)] : []
        )
      });
    }
    if (codeBlockToolsChanged) {
      this.resetPreviewState();
    }
    const snapshot = this.workspace?.snapshot();
    if (snapshot) {
      this.layout = this.validLayoutForSnapshot(this.layout, snapshot);
    }
    this.render();
  }

  public setImageHydrationAnimation(animation: MdzipImageHydrationAnimation | undefined): void {
    const next = animation ?? 'auto';
    if (next === this.imageHydrationAnimation) {
      return;
    }
    this.imageHydrationAnimation = next;
    this.resetPreviewState();
    this.render();
  }

  public setDensityOptions(options: Pick<MdzipWorkspaceViewOptions, 'toolbarDensity' | 'contentDensity'>): void {
    const nextToolbarDensity = normalizeToolbarDensity(options.toolbarDensity);
    const nextContentDensity = normalizeContentDensity(options.contentDensity);
    if (nextToolbarDensity === this.toolbarDensity && nextContentDensity === this.contentDensity) {
      return;
    }
    this.toolbarDensity = nextToolbarDensity;
    this.contentDensity = nextContentDensity;
    this.applyDensityClasses();
  }

  /**
   * Sets the preview reading-column width, as the toolbar's page-width menu
   * does: `'narrow'`, `'default'`, `'wide'` (all scale with zoom) or `'full'`.
   * A number is an exact pixel width that doesn't scale with zoom, and leaves
   * no menu item checked. `undefined` is `'default'` (see
   * {@link MdzipPreviewMaxWidth}).
   */
  public setPreviewMaxWidth(value: MdzipPreviewMaxWidth | undefined): void {
    if (value === this.previewMaxWidth) {
      return;
    }
    this.previewMaxWidth = value;
    this.render();
  }

  public setImageInsertOptions(
    options: Pick<MdzipWorkspaceViewOptions, 'imageInsertMode' | 'imageInsertHandler'>
  ): void {
    this.options.imageInsertMode = options.imageInsertMode;
    this.options.imageInsertHandler = options.imageInsertHandler;
  }

  public setImageEditOptions(options: Pick<MdzipWorkspaceViewOptions, 'imageEditHandler'>): void {
    this.options.imageEditHandler = options.imageEditHandler;
  }

  /**
   * Replaces the external-link rendering policy and re-applies it to the
   * links already in the preview, without re-rendering. `undefined` restores
   * every link's own `target`/`rel`.
   */
  public setExternalLinks(policy: MdzipExternalLinkPolicy | undefined): void {
    this.options.externalLinks = policy;
    this.applyExternalLinkPolicy(this.elPreviewContent);
  }

  private applyExternalLinkPolicy(root: ParentNode): void {
    for (const host of Array.from(root.querySelectorAll('.mdzip-inline-svg'))) {
      if (host.shadowRoot) this.applyExternalLinkPolicy(host.shadowRoot);
    }
    const policy = this.options.externalLinks;
    for (const link of Array.from(root.querySelectorAll('a[href]'))) {
      const original = this.externalLinkOriginals.get(link);
      if (original) {
        this.externalLinkOriginals.delete(link);
        restoreAttribute(link, 'target', original.target);
        restoreAttribute(link, 'rel', original.rel);
      }
      if (!policy) {
        continue;
      }
      const rel = policy.rel ?? (policy.target === '_blank' ? 'noopener noreferrer' : undefined);
      if (policy.target === undefined && rel === undefined) {
        continue;
      }
      const href = link.getAttribute('href') ?? '';
      if (!isMdzipExternalLink(href)) {
        continue;
      }
      let external = false;
      try {
        external = policy.predicate ? policy.predicate(href) : isMdzipDefaultPolicyExternalLink(href);
      } catch (error) {
        this.options.onFailed?.(error);
      }
      if (!external) {
        continue;
      }
      this.externalLinkOriginals.set(link, { target: link.getAttribute('target'), rel: link.getAttribute('rel') });
      if (policy.target !== undefined) {
        link.setAttribute('target', policy.target);
      }
      if (rel !== undefined) {
        link.setAttribute('rel', rel);
      }
    }
  }

  private applyDensityClasses(): void {
    this.elRoot.classList.remove(
      'toolbar-density-comfortable',
      'toolbar-density-compact',
      'toolbar-density-dense',
      'content-density-comfortable',
      'content-density-compact'
    );
    this.elRoot.classList.add(`toolbar-density-${this.toolbarDensity}`);
    this.elRoot.classList.add(`content-density-${this.contentDensity}`);
  }

  /**
   * Tears down all custom rendering state: aborts in-flight renders, destroys
   * mounted extension and entry renderer handles, and clears memo caches.
   * Used when the workspace is replaced or the view is destroyed.
   */
  private resetRenderingState(): void {
    this.resetPreviewState();
    this.teardownEntryRenderer();
    this.entryMatchMissKey = null;
  }

  private replaceAssetSession(session: MdzipAssetSession | null): void {
    this.assetSession?.destroy();
    this.assetSession = session;
    this.resetPreviewState();
  }

  private resetPreviewState(): void {
    this.previewAbort?.abort();
    this.previewAbort = null;
    this.rethemeAbort?.abort();
    this.rethemeAbort = null;
    this.previewGeneration += 1;
    this.destroyPreviewHandles();
    this.previewMemo = null;
  }

  private destroyPreviewHandles(): void {
    const handles = this.previewHandles;
    this.previewHandles = [];
    for (const handle of handles) {
      try {
        handle.destroy();
      } catch (error) {
        this.options.onFailed?.(error);
      }
    }
    // Per-chunk handles live on their own records (see MdzipChunkRecord), not
    // in the flat array above — a full reset must still destroy every one of
    // them, the same as it always destroyed everything in previewHandles.
    for (const record of this.chunkedRenderState?.records ?? []) {
      for (const handle of record.handles) {
        try {
          handle.destroy();
        } catch (error) {
          this.options.onFailed?.(error);
        }
      }
    }
    // A new render generation invalidates any in-progress chunk draining —
    // Copy All's own abort check unwinds it and hides the dialog. It also
    // invalidates a "ready to copy" or "done" dialog left over from a
    // previous document: `copyReadyState.perform` closes over that
    // document's already-built HTML/text, and clicking Copy against a
    // now-superseded document would silently copy the wrong content.
    this.chunkedRenderState = null;
    this.chunkHtmlCache = null;
    this.copyRenderDialogState?.abort.abort();
    this.copyReadyState = null;
    this.copyRenderDoneState = null;
  }

  /** True when `this.previewMemo` — and by extension `this.previewGeneration` — still represents `snapshot`: nothing that feeds the preview (path, pathType, text, colorScheme) has changed since it was last rendered. */
  private previewMemoMatchesSnapshot(snapshot: MdzipWorkspaceSnapshot): boolean {
    const memo = this.previewMemo;
    return !!memo
      && memo.path === snapshot.currentPath
      && memo.pathType === snapshot.currentPathType
      && memo.text === snapshot.currentText
      && memo.colorScheme === this.colorScheme;
  }

  /**
   * True when only the color scheme changed since `memo`, and the preview can
   * be kept: the default renderer (whose HTML doesn't depend on the scheme),
   * every extension that transforms or mounts content can re-theme in place,
   * and the current render has finished mounting (otherwise its chunks were
   * rendered, or are still rendering, with the old scheme).
   */
  private canRethemePreviewInPlace(memo: MdzipPreviewMemo, snapshot: MdzipWorkspaceSnapshot): boolean {
    return memo.colorScheme !== this.colorScheme
      && memo.path === snapshot.currentPath
      && memo.pathType === snapshot.currentPathType
      && memo.text === snapshot.currentText
      && this.renderingService.supportsChunking
      && this.previewMountedGeneration === this.previewGeneration
      && !this.chunkedRenderState?.mounting
      && this.markdownExtensions.every((extension) =>
        !!extension.updateColorScheme
        || !(extension.transformMarkdown || extension.transformHtml || extension.finishHtml || extension.mount));
  }

  /**
   * Applies a scheme-only change without re-rendering: the root's theme class
   * (set in render()) re-colors the DOM; chunks not mounted yet will render
   * with the new scheme; cached chunk HTML (which may hold old-scheme diagram
   * SVG) is dropped; and each extension re-themes its mounted output.
   */
  private rethemePreview(snapshot: MdzipWorkspaceSnapshot, memo: MdzipPreviewMemo): void {
    memo.colorScheme = this.colorScheme;
    if (this.chunkedRenderState) {
      this.chunkedRenderState.context = { ...this.chunkedRenderState.context, colorScheme: this.colorScheme };
    }
    this.chunkHtmlCache = null;
    if (snapshot.currentPathType !== 'markdown') {
      return;
    }
    this.rethemeAbort?.abort();
    const abort = new AbortController();
    this.rethemeAbort = abort;
    const context = this.createMarkdownContext(snapshot, abort.signal);
    const generation = this.previewGeneration;
    const report = (error: unknown): void => {
      if (generation === this.previewGeneration && !abort.signal.aborted) {
        this.options.onFailed?.(error);
      }
    };
    for (const extension of this.markdownExtensions) {
      if (!extension.updateColorScheme) {
        continue;
      }
      try {
        const result = extension.updateColorScheme(this.elPreviewContent, context);
        if (isThenable(result)) {
          void Promise.resolve(result).catch(report);
        }
      } catch (error) {
        report(error);
      }
    }
  }

  private updatePreview(snapshot: MdzipWorkspaceSnapshot, entryClaimed: boolean): void {
    this.lastContentChangeTime = performance.now();
    // Captured before anything below can move it — see
    // `pendingPreviewScrollRestore`'s doc comment.
    const previewScrollTopBeforeUpdate = this.elPreviewPane.scrollTop;
    if (entryClaimed) {
      // The entry renderer owns the pane stack; release preview resources so
      // a later fallback re-renders from scratch.
      if (this.previewMemo || this.previewHandles.length > 0 || this.previewAbort) {
        this.resetPreviewState();
        this.elPreviewContent.replaceChildren();
      }
      // There is no built-in preview to wait for; release any waiters.
      this.previewHydrated = true;
      this.flushRenderedWaiters();
      this.markPreviewMounted();
      return;
    }

    const memo = this.previewMemo;
    if (this.previewMemoMatchesSnapshot(snapshot)) {
      // Nothing that feeds the preview changed; keep the existing DOM and any
      // mounted extension handles.
      return;
    }
    if (memo && this.canRethemePreviewInPlace(memo, snapshot)) {
      // Only the color scheme changed: CSS re-colors the existing DOM, and
      // extensions re-theme their own output, so nothing moves.
      this.rethemePreview(snapshot, memo);
      return;
    }

    const animateImageHydration = this.shouldAnimateImageHydration(memo, snapshot);

    // A same-document, text-only edit with an existing chunked structure can
    // be reconciled against (only the chunks whose source actually changed
    // get touched) instead of torn down and rebuilt from scratch. Every
    // other case — first render, a path/pathType/colorScheme change, a
    // non-default renderer, a prior explicit reset that already cleared
    // chunkedRenderState, or an edit-triggered batch mount still in flight
    // for the current generation (`mounting` — see its doc comment: its
    // `cursor` doesn't yet reflect where that mount actually is, so
    // reconciling against it risks orphaned duplicate DOM) — falls through
    // to today's full reset + cold start, unchanged.
    const reconcileEligible =
      !!memo
      && memo.path === snapshot.currentPath
      && memo.pathType === snapshot.currentPathType
      && memo.colorScheme === this.colorScheme
      && snapshot.currentPathType === 'markdown'
      && this.renderingService.supportsChunking
      && !!this.chunkedRenderState
      && this.chunkedRenderState.generation === this.previewGeneration
      && !this.chunkedRenderState.mounting;
    const priorChunkedState = reconcileEligible ? this.chunkedRenderState : null;

    this.previewAbort?.abort();
    this.previewAbort = null;
    this.rethemeAbort?.abort();
    this.rethemeAbort = null;
    if (!priorChunkedState) {
      this.destroyPreviewHandles();
    }
    const generation = ++this.previewGeneration;
    this.pendingPreviewScrollRestore = { scrollTop: previewScrollTopBeforeUpdate, generation };
    this.previewHydrated = false;
    this.previewMemo = {
      path: snapshot.currentPath,
      pathType: snapshot.currentPathType,
      text: snapshot.currentText,
      colorScheme: this.colorScheme
    };

    if (snapshot.currentPathType !== 'markdown') {
      if (snapshot.currentPathType === 'image' && this.assetSession) {
        const abort = new AbortController();
        this.previewAbort = abort;
        void this.assetSession.resolve(snapshot.currentPath, snapshot.currentPath).then((src) => {
          if (generation !== this.previewGeneration || abort.signal.aborted) return;
          this.elPreviewContent.innerHTML = src
            ? `<div class="asset-preview-wrap"><img class="asset-preview-image" src="${escapeHtml(src)}" alt="${escapeHtml(snapshot.currentPath)}"></div>`
            : renderMdzipPreviewHtml(snapshot);
          this.firePreviewRendered(snapshot, generation);
          this.fireAssetsHydrated(snapshot, generation);
        }).catch((error) => this.options.onFailed?.(error));
      } else if (snapshot.currentPathType === 'binary' && this.assetSession && isMdzipVideoPath(snapshot.currentPath)) {
        this.manifestForm = null;
        this.mountVideoFilePreview(snapshot, generation);
      } else if (DRAWIO_PATH_RE.test(snapshot.currentPath)) {
        // A raw draw.io file opened from the contents pane: in View, the
        // same card an image of it gets (its XML is no use to a reader).
        // Edit still shows the XML.
        this.manifestForm = null;
        const doc = this.elPreviewContent.ownerDocument;
        const wrap = doc.createElement('div');
        wrap.className = 'asset-preview-wrap';
        const image = doc.createElement('img');
        wrap.append(image);
        this.elPreviewContent.replaceChildren(wrap);
        this.mountDrawioPlaceholder(image, snapshot.currentPath, true);
        this.firePreviewRendered(snapshot, generation);
        this.fireAssetsHydrated(snapshot, generation);
      } else if (this.isManifestFormPath(snapshot)) {
        this.mountManifestForm(snapshot);
        this.firePreviewRendered(snapshot, generation);
        this.fireAssetsHydrated(snapshot, generation);
      } else if (snapshot.currentPathType === 'binary') {
        this.manifestForm = null;
        this.mountFileCard(snapshot);
        this.firePreviewRendered(snapshot, generation);
        this.fireAssetsHydrated(snapshot, generation);
      } else {
        this.manifestForm = null;
        this.elPreviewContent.innerHTML = renderMdzipPreviewHtml(snapshot);
        this.firePreviewRendered(snapshot, generation);
        this.fireAssetsHydrated(snapshot, generation);
      }
      return;
    }

    const abort = new AbortController();
    this.previewAbort = abort;
    const context = this.createMarkdownContext(snapshot, abort.signal);

    if (this.renderingService.supportsChunking) {
      if (priorChunkedState) {
        this.reconcileChunkedPreview(snapshot, context, generation, animateImageHydration, priorChunkedState);
      } else {
        this.renderChunkedPreview(snapshot, context, generation, animateImageHydration);
      }
      return;
    }

    let result: string | Promise<string>;
    try {
      result = this.renderingService.renderMarkdown(snapshot.currentText, context);
    } catch (error) {
      this.options.onFailed?.(error);
      this.elPreviewContent.innerHTML = renderMdzipPreviewHtml(snapshot);
      this.firePreviewRendered(snapshot, generation);
      this.fireAssetsHydrated(snapshot, generation);
      return;
    }

    if (typeof result === 'string') {
      // Sync fast path: no microtask hop when every pipeline stage is sync.
      this.applyPreviewHtml(result, snapshot, context, generation, animateImageHydration);
      return;
    }

    void result.then((html) => {
      if (generation !== this.previewGeneration || abort.signal.aborted) {
        return; // Stale: the selection or content moved on while rendering.
      }
      this.applyPreviewHtml(html, snapshot, context, generation, animateImageHydration);
    }).catch((error) => {
      if (generation !== this.previewGeneration || abort.signal.aborted) {
        return;
      }
      if ((error as { name?: string } | null)?.name !== 'AbortError') {
        this.options.onFailed?.(error);
      }
    });
  }

  private applyPreviewHtml(
    html: string,
    snapshot: MdzipWorkspaceSnapshot,
    context: MdzipMarkdownRenderContext,
    generation: number,
    animateImageHydration: boolean
  ): void {
    // When the preview references archive images, mount the text immediately
    // and hydrate each image progressively (reserving layout space from its
    // sniffed intrinsic size), rather than blocking the whole preview on image
    // resolution. Archive videos go this way too: their sources have to be
    // held back before the HTML reaches the live document. Other markdown
    // mounts synchronously.
    if (this.assetSession && /<(?:img|video)\b/i.test(html)) {
      this.mountProgressivePreview(html, snapshot, context, generation, animateImageHydration);
      return;
    }
    this.mountPreviewHtml(html, snapshot, context, generation);
  }

  private shouldAnimateImageHydration(
    previousMemo: MdzipPreviewMemo | null,
    snapshot: MdzipWorkspaceSnapshot
  ): boolean {
    if (this.imageHydrationAnimation === 'off') {
      return false;
    }
    if (this.imageHydrationAnimation === 'auto') {
      return true;
    }
    return !previousMemo
      || previousMemo.path !== snapshot.currentPath
      || previousMemo.pathType !== snapshot.currentPathType;
  }

  private mountPreviewHtml(
    html: string,
    snapshot: MdzipWorkspaceSnapshot,
    context: MdzipMarkdownRenderContext,
    generation: number
  ): void {
    this.elPreviewContent.innerHTML = html;
    this.mountPreviewExtensions(context, generation);
    const codeBlockHandle = this.mountCodeBlockControls();
    if (codeBlockHandle) {
      this.previewHandles.push(codeBlockHandle);
    }
    this.applyExternalLinkPolicy(this.elPreviewContent);
    // No archive images to resolve on this path: the preview is ready now.
    this.firePreviewRendered(snapshot, generation);
    this.fireAssetsHydrated(snapshot, generation);
  }

  /**
   * Mounts the rendered text immediately with image placeholders, then swaps
   * each archive image in as it resolves. `onPreviewRendered` fires once the
   * text is in the DOM; `onAssetsHydrated` fires once every referenced image
   * has resolved and had its final `src` assigned (or there are none).
   */
  private mountProgressivePreview(
    html: string,
    snapshot: MdzipWorkspaceSnapshot,
    context: MdzipMarkdownRenderContext,
    generation: number,
    animateImageHydration: boolean
  ): void {
    this.elPreviewContent.replaceChildren(this.inertPreviewFragment(html));
    // Cheap pass over every <img> happens before extensions/code-block
    // controls mount, same relative order as always — see
    // collectPendingImages for why it's split from the (expensive) slot
    // creation that follows.
    const pending = this.collectPendingImages([this.elPreviewContent], context, generation, animateImageHydration);
    this.mountPreviewExtensions(context, generation);
    const codeBlockHandle = this.mountCodeBlockControls();
    if (codeBlockHandle) {
      this.previewHandles.push(codeBlockHandle);
    }
    this.applyExternalLinkPolicy(this.elPreviewContent);
    this.firePreviewRendered(snapshot, generation);
    this.hydrateImages(pending, context, generation, animateImageHydration, () => {
      this.fireAssetsHydrated(snapshot, generation);
    });
  }

  /**
   * Cheap, attribute-only pass over every `<img>` under `roots`: no DOM tree
   * mutation. Archive-relative sources (already moved off `src` by
   * {@link inertPreviewFragment}, so the browser never requested them) are
   * returned for {@link hydrateImages};
   * external/data/fragment sources are left untouched (just get their align
   * class, if any — they never get a slot). Returns `[]` without touching
   * anything when there's no asset session to resolve archive images
   * against, matching `mountPreviewHtml`'s no-op image handling.
   *
   * An image this session has *already* resolved once (e.g. it was already
   * on screen before an edit elsewhere caused its chunk to remount) is
   * applied immediately here via `resolveKnownImage` — no slot, no loading
   * class, no `hydrateImages`/`IntersectionObserver` round trip — instead of
   * being handed to the async placeholder-then-swap path meant for an image
   * that's genuinely being resolved for the first time. Skipping that path
   * for a re-mount of an already-known image is what actually avoids the
   * visible flash; still going through it (even instantly) briefly blanks
   * the image, since a fresh `<img>` element never carries over its
   * predecessor's already-resolved `src`.
   */
  /**
   * Parses preview HTML without loading anything: a `<template>`'s content is
   * inert, whereas `innerHTML` on any element of a live document (attached or
   * not) starts fetching every `<img src>` at once, resolved against the host
   * page's URL. Archive-relative sources move to a holding attribute for
   * {@link collectPendingImages}; with no asset session to resolve them
   * against, they're left as they are (that pass then skips them too).
   */
  private inertPreviewFragment(html: string): DocumentFragment {
    const template = this.elPreviewContent.ownerDocument.createElement('template');
    template.innerHTML = html;
    if (this.assetSession) {
      for (const image of Array.from(template.content.querySelectorAll<HTMLImageElement>('img[src]'))) {
        const source = image.getAttribute('src');
        if (!source || NON_ARCHIVE_IMAGE_SOURCE_RE.test(source)) continue;
        image.setAttribute(PREVIEW_IMAGE_PENDING_ATTRIBUTE, source);
        image.removeAttribute('src');
      }
      holdPreviewMediaSources(template.content);
    }
    return template.content;
  }

  private inlineSvgLinksEnabled(): boolean {
    return this.options.inlineSvgLinks !== false;
  }

  /**
   * Replaces `image` with a shadow-root host holding a copy of the cleaned
   * `svg` (see `svg-inline.ts`). The host carries the image's alt text,
   * size, alignment and source path, so the layout matches the `<img>`.
   */
  private mountInlineSvg(image: HTMLImageElement, svg: SVGSVGElement): HTMLElement {
    const doc = this.elPreviewContent.ownerDocument;
    const host = doc.createElement('span');
    host.className = 'mdzip-inline-svg';
    for (const name of [PREVIEW_IMAGE_SOURCE_ATTRIBUTE, 'title']) {
      const value = image.getAttribute(name);
      if (value !== null) host.setAttribute(name, value);
    }
    for (const className of Array.from(image.classList)) {
      if (className !== 'mdzip-image-loading') host.classList.add(className);
    }
    const alignClass = rawHtmlImageAlignClass(image);
    if (alignClass) host.classList.add(alignClass);
    const alt = image.getAttribute('alt');
    host.setAttribute('role', 'group');
    if (alt) host.setAttribute('aria-label', alt);
    const width = image.getAttribute('width');
    if (width && /^\d+(\.\d+)?$/.test(width)) host.style.width = `${width}px`;
    else if (width) host.style.width = width;
    const shadow = host.attachShadow({ mode: 'open' });
    const style = doc.createElement('style');
    style.textContent = INLINE_SVG_SHADOW_CSS + (host.style.width ? 'svg{width:100%}' : '');
    shadow.append(style, svg.cloneNode(true));
    this.applyExternalLinkPolicy(shadow);
    image.replaceWith(host);
    return host;
  }

  /**
   * In place of a file the preview can't show (a Word document, a ZIP): a
   * card naming it and what it is, with a button for each host file action
   * that applies to it (the `primary` one first, such as "Open in Word"),
   * then Extract… (or Download) and, in an editable document, Replace….
   */
  private mountFileCard(snapshot: MdzipWorkspaceSnapshot): void {
    const doc = this.elPreviewContent.ownerDocument;
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const path = snapshot.currentPath;
    const fileName = path.split('/').pop() ?? path;
    const target: MdzipFileActionTarget = { path, isMarkdown: false, isImage: false, isManifest: false, isEntryPoint: false };

    const card = el('div', FILE_CARD_CLASS);
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', fileName);
    const icon = el('span', `${FILE_CARD_CLASS}-icon`);
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = '<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">'
      + '<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z"/><path d="M14 2.5V8h5.5"/></svg>';

    const body = el('div', `${FILE_CARD_CLASS}-body`);
    body.append(
      el('strong', `${FILE_CARD_CLASS}-title`, fileName),
      el('span', `${FILE_CARD_CLASS}-file`, `${fileKindName(path)} · ${path}`),
      el('span', `${FILE_CARD_CLASS}-text`, "The preview can't show this kind of file.")
    );
    const note = this.options.fileNote?.(target) ?? null;
    if (note) {
      const noteEl = el('span', `${FILE_CARD_CLASS}-note`, note);
      noteEl.setAttribute('role', 'status');
      body.append(noteEl);
    }

    const row = el('div', `${FILE_CARD_CLASS}-actions`);
    // What each button does, listed under them in the same order.
    const explained: Array<[string, string]> = [];
    const addButton = (label: string, run: () => unknown, primary = false, action = '', description = ''): void => {
      if (description) explained.push([label, description]);
      const button = el('button', `${FILE_CARD_CLASS}-action${primary ? ` ${FILE_CARD_CLASS}-primary` : ''}`, label);
      button.type = 'button';
      if (action) button.dataset['fileCardAction'] = action;
      button.addEventListener('click', () => {
        void Promise.resolve()
          .then(run)
          .catch((error) => this.options.onFailed?.(error));
      });
      row.append(button);
    };
    const hostActions = (this.options.hostFileActions ?? [])
      .filter((item) => item.appliesTo?.(target) ?? true)
      .sort((a, b) => Number(!!b.primary) - Number(!!a.primary));
    for (const action of hostActions) {
      const description = typeof action.description === 'function' ? action.description(target) : (action.description ?? '');
      addButton(fileActionLabel(action, target), () => action.run(target), !!action.primary, `${HOST_FILE_ACTION_PREFIX}${action.id}`, description);
    }
    const navTarget: Extract<MdzipNavMenuTarget, { kind: 'file' }> = { kind: 'file', orphaned: false, ...target };
    for (const item of this.extractMenuItems('one', false)) {
      addButton(item.label, () => item.action === 'download'
        ? this.downloadArchiveFile(path)
        : this.extractNavTarget(navTarget, item.action), false, item.action, item.action === 'download'
        ? "Downloads a copy of the file. The document isn't changed."
        : "Saves a copy of the file outside the document, to open or change in another app. The document isn't changed.");
    }
    if (this.allowFileActions(snapshot)) {
      addButton('Replace…', () => {
        this.pendingReplacePath = path;
        this.elReplaceInput.click();
      }, false, 'replace', `Puts a file you choose in its place, still named ${fileName}. Save the document to keep it.`);
    }
    body.append(row);

    if (explained.length) {
      const list = el('ul', `${FILE_CARD_CLASS}-explain`);
      for (const [label, description] of explained) {
        const item = el('li', '');
        item.append(el('strong', '', label), doc.createTextNode(` ${description}`));
        list.append(item);
      }
      body.append(list);
    }

    const help = this.options.fileCardHelp;
    if (help) {
      const link = el('button', `${FILE_CARD_CLASS}-help`, help.label);
      link.type = 'button';
      link.addEventListener('click', () => {
        void Promise.resolve()
          .then(() => help.run(target))
          .catch((error) => this.options.onFailed?.(error));
      });
      body.append(link);
    }

    card.append(icon, body);
    this.elPreviewContent.replaceChildren(card);
  }

  /**
   * Asks the host's file actions and {@link MdzipWorkspaceViewOptions.fileNote}
   * again, for the card of a file the preview can't show: call it when a
   * label or note would now be different (the file was opened in another
   * app, or the app that opens it is now known). The contents pane's menu
   * asks each time it opens.
   */
  refreshFileActions(): void {
    const snapshot = this.workspace?.snapshot();
    if (snapshot?.currentPathType === 'binary' && this.elPreviewContent.querySelector(`.${FILE_CARD_CLASS}`)) {
      this.mountFileCard(snapshot);
    }
  }

  /**
   * Replaces an image of a raw draw.io diagram (`.drawio`, `.dio`) with a card
   * saying what it is, why the preview can't draw it yet (#59) and how to show
   * it anyway, plus a button for each host file action that applies to it
   * (VS Code's "Open in VS Code Editor" opens it in Draw.io Integration). The
   * card keeps the image's source and alt text, so copying restores the image.
   */
  private mountDrawioPlaceholder(image: HTMLImageElement, path: string, openedFile = false): HTMLElement {
    const doc = this.elPreviewContent.ownerDocument;
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const card = el('span', DRAWIO_PLACEHOLDER_CLASS);
    card.setAttribute('role', 'note');
    card.setAttribute(PREVIEW_IMAGE_SOURCE_ATTRIBUTE, image.getAttribute(PREVIEW_IMAGE_SOURCE_ATTRIBUTE) ?? path);
    const alt = image.getAttribute('alt')?.trim() ?? '';
    if (alt) card.setAttribute('data-mdzip-alt', alt);
    const fileName = path.split('/').pop() ?? path;

    const icon = el('span', `${DRAWIO_PLACEHOLDER_CLASS}-icon`);
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">'
      + '<rect x="8.5" y="2.5" width="7" height="5" rx="1"/><rect x="2.5" y="16.5" width="7" height="5" rx="1"/>'
      + '<rect x="14.5" y="16.5" width="7" height="5" rx="1"/><path d="M12 7.5v4.5M6 16.5V12h12v4.5"/></svg>';

    const body = el('span', `${DRAWIO_PLACEHOLDER_CLASS}-body`);
    body.append(
      el('strong', `${DRAWIO_PLACEHOLDER_CLASS}-title`, alt || fileName),
      el('span', `${DRAWIO_PLACEHOLDER_CLASS}-file`, `draw.io diagram · ${path}`)
    );
    const why = el('span', `${DRAWIO_PLACEHOLDER_CLASS}-text`);
    if (openedFile) {
      // The file itself, opened from the contents pane (not an image of it).
      why.append(
        doc.createTextNode('This preview can\'t draw '),
        el('code', '', '.drawio'),
        doc.createTextNode(' files yet. Open it in draw.io to see and edit the diagram. To show it in a document, save it from draw.io as an editable SVG ('),
        el('code', '', '.drawio.svg'),
        doc.createTextNode(') and use that file for the image.')
      );
    } else {
      why.append(
        doc.createTextNode('This preview can\'t draw '),
        el('code', '', '.drawio'),
        doc.createTextNode(' files yet. To show the diagram here, save it from draw.io as an editable SVG ('),
        el('code', '', '.drawio.svg'),
        doc.createTextNode(') and use that file for the image instead. You can still open this file in draw.io to see and edit it.')
      );
    }
    body.append(why);

    const target: MdzipFileActionTarget = { path, isMarkdown: false, isImage: false, isManifest: false, isEntryPoint: false };
    const actions = (this.options.hostFileActions ?? []).filter((item) => item.appliesTo?.(target) ?? true);
    if (actions.length) {
      const row = el('span', `${DRAWIO_PLACEHOLDER_CLASS}-actions`);
      for (const action of actions) {
        const button = el('button', `${DRAWIO_PLACEHOLDER_CLASS}-action`, fileActionLabel(action, target));
        button.type = 'button';
        button.addEventListener('click', () => {
          void Promise.resolve()
            .then(() => action.run(target))
            .catch((error) => this.options.onFailed?.(error));
        });
        row.append(button);
      }
      body.append(row);
      // The same actions are on the file's right-click menu in the contents
      // pane, when this host shows one.
      if (this.controlPolicy.navigation) {
        const hint = el('span', `${DRAWIO_PLACEHOLDER_CLASS}-hint`);
        hint.append(
          doc.createTextNode('Or right-click '),
          el('code', '', fileName),
          doc.createTextNode(' in the contents pane.')
        );
        body.append(hint);
      }
    }

    card.append(icon, body);
    image.replaceWith(card);
    return card;
  }

  /**
   * Sets up the archive video players under `roots` (see `video-preview.ts`):
   * each loads as it comes near the viewport (a large one on a click), with
   * the host's file actions under it.
   */
  private mountVideos(
    roots: readonly HTMLElement[],
    context: Pick<MdzipMarkdownRenderContext, 'currentPath' | 'signal'>,
    generation: number,
    loadNow = false
  ): void {
    const session = this.assetSession;
    if (!session) {
      return;
    }
    const stop = mountPreviewVideos(roots, {
      scrollRoot: this.elPreviewPane,
      assetPath: (source) => session.assetPath(source, context.currentPath),
      assetSize: (path) => session.assetByteSize(path),
      resolveUrl: (source) => session.resolve(source, context.currentPath),
      fileActions: (path) => this.videoFileActions(path),
      outsidePath: (source) => mdzipOutsideArchivePath(source, context.currentPath) ?? undefined,
      outsideVideo: this.options.resolveOutsideVideo
        ? (path) => {
          const snapshot = this.workspace?.snapshot();
          return snapshot && this.options.resolveOutsideVideo
            ? this.options.resolveOutsideVideo(path, snapshot)
            : Promise.resolve(null);
        }
        : undefined,
      isCurrent: () => generation === this.previewGeneration && !context.signal.aborted && !this.destroyed,
      onFailed: (error) => this.options.onFailed?.(error)
    }, { loadNow });
    this.previewHandles.push({ destroy: stop });
  }

  /**
   * A video file opened from the contents pane: a player for it, loaded now
   * (opening it is asking to watch it), with the host's file actions under
   * it, or the "can't play" card when the browser can't play its format.
   */
  private mountVideoFilePreview(snapshot: MdzipWorkspaceSnapshot, generation: number): void {
    const doc = this.elPreviewContent.ownerDocument;
    const abort = new AbortController();
    this.previewAbort = abort;
    const wrap = doc.createElement('div');
    wrap.className = 'asset-preview-wrap asset-preview-video';
    const video = doc.createElement('video');
    video.controls = true;
    video.setAttribute('preload', 'metadata');
    video.setAttribute('aria-label', snapshot.currentPath.split('/').pop() ?? snapshot.currentPath);
    // The archive path itself, held back from `src` like a document's videos.
    // Encoded, since it's read as a URL: a `#` or `%` in a file name is literal.
    video.setAttribute('data-mdzip-pending-src', `/${snapshot.currentPath.split('/').map(encodeURIComponent).join('/')}`);
    wrap.append(video);
    this.elPreviewContent.replaceChildren(wrap);
    this.mountVideos([wrap], { currentPath: snapshot.currentPath, signal: abort.signal }, generation, true);
    this.firePreviewRendered(snapshot, generation);
    this.fireAssetsHydrated(snapshot, generation);
  }

  /** The host's file actions for an archive video, as the preview's buttons under it. */
  private videoFileActions(path: string): MdzipPreviewVideoAction[] {
    const target: MdzipFileActionTarget = { path, isMarkdown: false, isImage: false, isManifest: false, isEntryPoint: false };
    return (this.options.hostFileActions ?? [])
      .filter((item) => item.appliesTo?.(target) ?? true)
      .map((item) => {
        // A label may also be a function of the file in hosts built against
        // a newer editor; take either.
        const label = item.label as string | ((file: MdzipFileActionTarget) => string);
        return {
          label: typeof label === 'function' ? label(target) : label,
          run: () => item.run(target)
        };
      });
  }

  private collectPendingImages(
    roots: readonly HTMLElement[],
    context: MdzipMarkdownRenderContext,
    generation: number,
    animateImageHydration: boolean
  ): { image: HTMLImageElement; source: string }[] {
    if (!this.assetSession) {
      return [];
    }
    this.mountVideos(roots, context, generation);
    const pending: { image: HTMLImageElement; source: string }[] = [];
    for (const root of roots) {
      for (const image of Array.from(root.querySelectorAll<HTMLImageElement>('img'))) {
        applyRawHtmlImageSizeAttributes(image);
        const held = image.getAttribute(PREVIEW_IMAGE_PENDING_ATTRIBUTE);
        if (held !== null) image.removeAttribute(PREVIEW_IMAGE_PENDING_ATTRIBUTE);
        const source = held ?? image.getAttribute('src');
        // Leave external, protocol-relative, data, and fragment URLs untouched.
        if (!source || NON_ARCHIVE_IMAGE_SOURCE_RE.test(source)) {
          const alignClass = rawHtmlImageAlignClass(image);
          if (alignClass) {
            image.classList.add(alignClass);
          }
          continue;
        }
        // The src is replaced by a blob: URL; Copy as HTML restores it from here.
        image.setAttribute(PREVIEW_IMAGE_SOURCE_ATTRIBUTE, source);
        const drawioPath = this.assetSession.assetPath(source, context.currentPath);
        if (drawioPath && DRAWIO_PATH_RE.test(drawioPath)) {
          this.mountDrawioPlaceholder(image, drawioPath);
          continue;
        }
        const inlineSvg = this.inlineSvgLinksEnabled()
          ? this.assetSession.knownInlineSvg(source, context.currentPath)
          : null;
        if (inlineSvg) {
          this.mountInlineSvg(image, inlineSvg);
          continue;
        }
        const known = inlineSvg === undefined ? undefined : this.assetSession.resolveKnownImage(source, context.currentPath);
        if (known) {
          if (known.width && known.height && !image.hasAttribute('width') && !image.hasAttribute('height')) {
            image.setAttribute('width', String(known.width));
            image.setAttribute('height', String(known.height));
          }
          // No slot wrapper on this path — same direct-on-image alignment as
          // the external-URL branch above, not the slot's own align classes.
          const alignClass = rawHtmlImageAlignClass(image);
          if (alignClass) {
            image.classList.add(alignClass);
          }
          this.attachImageLoadHandlers(image, source, known.url, context, generation);
          image.setAttribute('src', known.url);
          continue;
        }
        image.removeAttribute('src');
        if (animateImageHydration) {
          image.classList.add('mdzip-image-loading');
        }
        pending.push({ image, source });
      }
    }
    return pending;
  }

  /**
   * Slot-wraps and resolves `pending` images (from {@link collectPendingImages}),
   * only decompressing/resolving ones near the viewport up front — a
   * document with a few hundred distinct embedded images would otherwise
   * decompress and blob-URL every one of them synchronously, freezing the UI
   * for as long as that takes. Falls back to eager resolution when
   * IntersectionObserver isn't available (e.g. non-browser hosts). Calls
   * `onSettled` once every image in `pending` has resolved (or immediately
   * if `pending` is empty) — callers that want a single "hydrated" signal
   * for a whole preview pass `pending` from every root at once; callers
   * mounting one chunk among several within the same generation (see
   * {@link mountChunkBatch}) pass a no-op instead, so the signal only fires
   * once, for the batch it's semantically tied to.
   */
  private hydrateImages(
    pending: readonly { image: HTMLImageElement; source: string }[],
    context: MdzipMarkdownRenderContext,
    generation: number,
    animateImageHydration: boolean,
    onSettled: () => void
  ): void {
    const session = this.assetSession;
    if (!session || pending.length === 0) {
      onSettled();
      return;
    }

    const document = this.elPreviewContent.ownerDocument;
    let remaining = pending.length;
    // Progress only for the batch that drives onAssetsHydrated (a later lazy
    // chunk's images pass a no-op onSettled; see the doc comment above).
    const reportsProgress = onSettled !== NO_SETTLE;
    const progress = (): void => {
      if (!reportsProgress || generation !== this.previewGeneration) return;
      try {
        this.options.onAssetsProgress?.({ loaded: pending.length - remaining, total: pending.length });
      } catch (error) {
        this.options.onFailed?.(error);
      }
    };
    const settle = (): void => {
      remaining -= 1;
      progress();
      if (remaining === 0) {
        onSettled();
      }
    };
    progress();
    const createImageSlot = (image: HTMLImageElement): HTMLElement => {
      const slot = document.createElement('span');
      slot.className = animateImageHydration
        ? 'mdzip-image-slot'
        : 'mdzip-image-slot mdzip-image-open mdzip-image-animation-off';
      const alignClass = rawHtmlImageAlignClass(image);
      if (alignClass === 'mdzip-image-left') {
        slot.classList.add('mdzip-image-align-left');
      } else if (alignClass === 'mdzip-image-right') {
        slot.classList.add('mdzip-image-align-right');
      }
      image.parentNode?.insertBefore(slot, image);
      slot.appendChild(image);
      return slot;
    };

    const hydrate = (image: HTMLImageElement, slot: HTMLElement, source: string): void => {
      if (this.inlineSvgLinksEnabled() && session.knownInlineSvg(source, context.currentPath) !== null) {
        void session.resolveInlineSvg(source, context.currentPath).then((svg) => {
          if (generation !== this.previewGeneration || context.signal.aborted) {
            settle();
            return;
          }
          if (!svg) {
            hydrateImage(image, slot, source);
            return;
          }
          image.classList.remove('mdzip-image-loading');
          this.mountInlineSvg(image, svg);
          this.openImageSlot(slot);
          settle();
        });
        return;
      }
      hydrateImage(image, slot, source);
    };

    const hydrateImage = (image: HTMLImageElement, slot: HTMLElement, source: string): void => {
      void session.resolveImage(source, context.currentPath).then((resolved) => {
        if (generation !== this.previewGeneration || context.signal.aborted) {
          settle();
          return;
        }
        if (!resolved) {
          image.classList.remove('mdzip-image-loading');
          this.openImageSlot(slot);
          settle();
          return;
        }
        // Size the reserved box from the sniffed dimensions so the slot eases
        // open to the image's exact height in a single slide — and the pixels
        // drop into an already-correct box with no further reflow.
        if (resolved.width && resolved.height
          && !image.hasAttribute('width') && !image.hasAttribute('height')) {
          image.setAttribute('width', String(resolved.width));
          image.setAttribute('height', String(resolved.height));
        }
        this.attachImageLoadHandlers(image, source, resolved.url, context, generation);
        image.setAttribute('src', resolved.url);
        this.openImageSlot(slot);
        settle();
      }).catch((error) => {
        if ((error as { name?: string } | null)?.name !== 'AbortError') {
          this.options.onFailed?.(error);
        }
        image.classList.remove('mdzip-image-loading');
        this.openImageSlot(slot);
        settle();
      });
    };

    const observerWindow = document.defaultView;
    if (!observerWindow?.IntersectionObserver) {
      for (const { image, source } of pending) {
        hydrate(image, createImageSlot(image), source);
      }
      return;
    }

    // eagerImages: every image now, not as it nears the visible area; still
    // a few at a time per frame, as below, so a long document stays responsive.
    if (this.options.eagerImages === true) {
      let next = 0;
      const hydrateChunk = (): void => {
        if (generation !== this.previewGeneration || context.signal.aborted) return;
        const chunkStart = observerWindow.performance.now();
        while (next < pending.length && observerWindow.performance.now() - chunkStart < 8) {
          const item = pending[next];
          next += 1;
          hydrate(item.image, createImageSlot(item.image), item.source);
        }
        if (next < pending.length) {
          observerWindow.requestAnimationFrame(hydrateChunk);
        }
      };
      hydrateChunk();
      return;
    }

    const bySlot = new Map<Element, { image: HTMLImageElement; source: string }>();
    const observer = new observerWindow.IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        const item = bySlot.get(entry.target);
        if (item) hydrate(item.image, entry.target as HTMLElement, item.source);
      }
    }, { root: this.elPreviewPane, rootMargin: '600px 0px' });
    this.previewHandles.push({ destroy: () => observer.disconnect() });

    // Slot creation + observer registration is a real DOM tree mutation per
    // image (as opposed to the cheap attribute-only pass in
    // collectPendingImages), and at thousands of occurrences (e.g. a chat
    // export where a handful of distinct avatars repeat across every row)
    // doing it all synchronously blocks the main thread for seconds.
    // Time-budget it across animation frames instead — the first chunk
    // still runs synchronously as part of this call (no yield before it),
    // so small documents (every existing test) see their slots exist
    // immediately, same as before.
    const CHUNK_BUDGET_MS = 8;
    let cursor = 0;
    const processChunk = (): void => {
      if (generation !== this.previewGeneration || context.signal.aborted) return;
      const chunkStart = observerWindow.performance.now();
      while (cursor < pending.length && observerWindow.performance.now() - chunkStart < CHUNK_BUDGET_MS) {
        const item = pending[cursor];
        cursor += 1;
        const slot = createImageSlot(item.image);
        bySlot.set(slot, item);
        observer.observe(slot);
      }
      if (cursor < pending.length) {
        observerWindow.requestAnimationFrame(processChunk);
      }
    };
    processChunk();
  }

  /**
   * Opt-in (`progressiveTextRendering`) alternative to the whole-document
   * `renderMarkdown()` path above: tokenizes the markdown once, then renders
   * and mounts it in chunks near the viewport instead of all at once — see
   * {@link mountChunkedPreview}. Only reachable when
   * `renderingService.supportsChunking` is true (the default marked-based
   * renderer); the caller already checked that.
   */
  private renderChunkedPreview(
    snapshot: MdzipWorkspaceSnapshot,
    context: MdzipMarkdownRenderContext,
    generation: number,
    animateImageHydration: boolean
  ): void {
    let tokens: ReturnType<MdzipRenderingService['tokenizeMarkdown']>;
    try {
      tokens = this.renderingService.tokenizeMarkdown(snapshot.currentText, context);
    } catch (error) {
      this.options.onFailed?.(error);
      this.elPreviewContent.innerHTML = renderMdzipPreviewHtml(snapshot);
      this.firePreviewRendered(snapshot, generation);
      this.fireAssetsHydrated(snapshot, generation);
      return;
    }

    if (Array.isArray(tokens)) {
      this.mountChunkedPreview(tokens, snapshot, context, generation, animateImageHydration);
      return;
    }
    void tokens.then((resolved) => {
      if (generation !== this.previewGeneration || context.signal.aborted) return;
      this.mountChunkedPreview(resolved, snapshot, context, generation, animateImageHydration);
    }).catch((error) => {
      if (generation !== this.previewGeneration || context.signal.aborted) return;
      if ((error as { name?: string } | null)?.name !== 'AbortError') {
        this.options.onFailed?.(error);
      }
    });
  }

  /**
   * Same-document, text-only-edit counterpart to {@link renderChunkedPreview}:
   * tokenizes the new text, then reconciles against the *previous* render's
   * records (`priorState`) instead of tearing everything down. Only reachable
   * when `updatePreview` determined the prior chunked structure is still
   * reuse-eligible (same path/pathType/colorScheme); the caller already
   * checked that.
   */
  private reconcileChunkedPreview(
    snapshot: MdzipWorkspaceSnapshot,
    context: MdzipMarkdownRenderContext,
    generation: number,
    animateImageHydration: boolean,
    priorState: NonNullable<MdzipWorkspaceView['chunkedRenderState']>
  ): void {
    let tokens: ReturnType<MdzipRenderingService['tokenizeMarkdown']>;
    try {
      tokens = this.renderingService.tokenizeMarkdown(snapshot.currentText, context);
    } catch (error) {
      this.options.onFailed?.(error);
      // Can't reconcile without tokens — fall back to a hard reset.
      this.destroyPreviewHandles();
      this.elPreviewContent.innerHTML = renderMdzipPreviewHtml(snapshot);
      this.firePreviewRendered(snapshot, generation);
      this.fireAssetsHydrated(snapshot, generation);
      return;
    }

    const proceed = (resolvedTokens: readonly Token[]): void => {
      if (generation !== this.previewGeneration || context.signal.aborted) return;
      this.applyChunkReconciliation(resolvedTokens, snapshot, context, generation, animateImageHydration, priorState);
    };

    if (Array.isArray(tokens)) {
      proceed(tokens);
      return;
    }
    void tokens.then(proceed).catch((error) => {
      if (generation !== this.previewGeneration || context.signal.aborted) return;
      if ((error as { name?: string } | null)?.name !== 'AbortError') {
        this.options.onFailed?.(error);
      }
    });
  }

  /**
   * Each chunk's reuse key (`chunkSourceKey`). Chunk 0's also covers the
   * front matter: it's stripped before chunking, so no chunk's own text
   * includes it, but chunk 0 shows its panel and must re-render when it
   * changes.
   */
  private chunkKeys(chunks: readonly Token[][], markdown: string): string[] {
    const frontMatter = frontMatterBlockText(markdown);
    return chunks.map((chunk, index) => {
      const key = chunkSourceKey(chunk);
      return index === 0 && frontMatter ? `${frontMatter}\u0002${key}` : key;
    });
  }

  /** Destroys one chunk record's mounted DOM and handles (but not the record object itself). */
  private teardownChunkRecord(record: MdzipChunkRecord): void {
    for (const handle of record.handles) {
      try {
        handle.destroy();
      } catch (error) {
        this.options.onFailed?.(error);
      }
    }
    record.root?.remove();
  }

  /**
   * Diffs the new tokenize pass's chunks against `priorState.records` by
   * source-text identity (`chunkSourceKey`) and reconciles: chunks in the
   * matched leading/trailing run keep their existing DOM and handles
   * untouched (never re-rendered, never re-mounted — see
   * `chunkSourceKey`'s doc comment for why that matters for extensions like
   * mermaid); only the "middle" range that actually changed is torn down and
   * remounted. Uses prefix/suffix matching rather than a general LCS — a
   * text editor's edits are localized, so this is both simpler and correct
   * for the real-world case.
   */
  private applyChunkReconciliation(
    tokens: readonly Token[],
    snapshot: MdzipWorkspaceSnapshot,
    context: MdzipMarkdownRenderContext,
    generation: number,
    animateImageHydration: boolean,
    priorState: NonNullable<MdzipWorkspaceView['chunkedRenderState']>
  ): void {
    // Tear down any live sentinel from the prior state before touching DOM —
    // same reasoning as drainRemainingChunks: stops it from racing this
    // reconciliation and double-mounting a chunk.
    priorState.sentinelHandle?.destroy();
    this.previewHandles = this.previewHandles.filter((h) => h !== priorState.sentinelHandle);

    const newChunks = groupTokensIntoChunks(tokens, this.chunkOptions());
    const oldRecords = priorState.records;
    const oldCursor = priorState.cursor;

    if (newChunks.length === 0) {
      // Whole document collapsed to nothing renderable — nothing to reuse.
      for (const record of oldRecords) {
        this.teardownChunkRecord(record);
      }
      this.elPreviewContent.replaceChildren();
      this.chunkedRenderState = null;
      this.firePreviewRendered(snapshot, generation);
      this.fireAssetsHydrated(snapshot, generation);
      return;
    }

    const oldKeys = oldRecords.map((r) => r.key);
    const newKeys = this.chunkKeys(newChunks, snapshot.currentText);

    const maxMatch = Math.min(oldKeys.length, newKeys.length);
    let prefixLen = 0;
    while (prefixLen < maxMatch && oldKeys[prefixLen] === newKeys[prefixLen]) prefixLen += 1;
    const maxSuffix = maxMatch - prefixLen;
    let suffixLen = 0;
    while (
      suffixLen < maxSuffix
      && oldKeys[oldKeys.length - 1 - suffixLen] === newKeys[newKeys.length - 1 - suffixLen]
    ) suffixLen += 1;

    const oldMiddleStart = prefixLen;
    const oldMiddleEnd = oldRecords.length - suffixLen;
    const newMiddleStart = prefixLen;
    const newMiddleEnd = newChunks.length - suffixLen;

    const newRecords: MdzipChunkRecord[] = [];
    for (let i = 0; i < prefixLen; i += 1) {
      newRecords.push({ ...oldRecords[i], key: newKeys[i], tokens: newChunks[i] });
    }
    for (let i = newMiddleStart; i < newMiddleEnd; i += 1) {
      newRecords.push({ key: newKeys[i], tokens: newChunks[i], root: null, html: null, handles: [] });
    }
    for (let i = 0; i < suffixLen; i += 1) {
      const oi = oldRecords.length - suffixLen + i;
      const ni = newChunks.length - suffixLen + i;
      newRecords.push({ ...oldRecords[oi], key: newKeys[ni], tokens: newChunks[ni] });
    }

    // Destroy DOM+handles for old-middle records that were actually mounted
    // (bounded by the old cursor — everything from there on was still
    // waiting in the lazy-load tail, never mounted, nothing to destroy).
    const oldMountedMiddleEnd = Math.min(oldCursor, oldMiddleEnd);
    for (let i = oldMiddleStart; i < oldMountedMiddleEnd; i += 1) {
      this.teardownChunkRecord(oldRecords[i]);
    }
    const oldMountedMiddleCount = Math.max(0, oldMountedMiddleEnd - oldMiddleStart);

    // Reference node for splicing in the new middle's DOM: the first
    // surviving *mounted* suffix record (mounted suffix records are
    // contiguous from newMiddleEnd by construction), else null (append).
    let insertBeforeNode: HTMLElement | null = null;
    for (let i = newMiddleEnd; i < newRecords.length; i += 1) {
      if (newRecords[i].root) {
        insertBeforeNode = newRecords[i].root;
        break;
      }
    }

    this.chunkedRenderState = {
      records: newRecords,
      cursor: oldCursor,
      context,
      generation,
      animateImageHydration,
      sentinelHandle: null,
      mounting: oldMountedMiddleCount > 0
    };

    if (oldMountedMiddleCount === 0) {
      // The edit is entirely beyond what was mounted (progressive mode,
      // still in the lazy-load tail) — nothing was destroyed, nothing needs
      // mounting now. Cursor is unaffected: every index below it is an
      // untouched prefix survivor, valid at the same index in newRecords. The
      // old sentinel was already torn down above, so a fresh one has to be
      // armed to keep the lazy-load tail continuing.
      if (oldCursor < newRecords.length) {
        this.armChunkSentinel(newRecords, oldCursor, context, generation, animateImageHydration);
      }
      this.firePreviewRendered(snapshot, generation);
      this.fireAssetsHydrated(snapshot, generation);
      return;
    }

    void this.mountReconciledMiddle(
      newRecords, newMiddleStart, newMiddleEnd, insertBeforeNode, context, generation, animateImageHydration, snapshot, oldCursor, oldMiddleEnd
    );
  }

  /**
   * Mounts a reconciliation's replacement "middle" range in full (uncapped —
   * a single edit only ever touches 1-2 chunks in practice; see the plan's
   * disclosed v1 risk for the pathological large-paste case), then carries
   * forward however much of the surviving suffix was already mounted before
   * reconciling, and re-arms the sentinel for whatever's still left.
   */
  private async mountReconciledMiddle(
    records: MdzipChunkRecord[],
    middleStart: number,
    middleEnd: number,
    insertBeforeNode: HTMLElement | null,
    context: MdzipMarkdownRenderContext,
    generation: number,
    animateImageHydration: boolean,
    snapshot: MdzipWorkspaceSnapshot,
    oldCursor: number,
    oldMiddleEnd: number
  ): Promise<void> {
    let cursor = middleStart;
    let mountedRoots: HTMLElement[] = [];
    while (cursor < middleEnd) {
      const batch = await this.renderAndMountChunkBatch(records, cursor, context, generation, insertBeforeNode, middleEnd);
      if (generation !== this.previewGeneration || context.signal.aborted) return;
      if (batch.cursor === cursor) break; // Aborted/superseded mid-loop with no progress.
      cursor = batch.cursor;
      mountedRoots = mountedRoots.concat(batch.mountedRoots);
    }
    const carriedSuffixMounted = Math.max(0, oldCursor - oldMiddleEnd);
    const finalCursor = Math.min(records.length, Math.max(cursor, middleEnd) + carriedSuffixMounted);
    // See armChunkSentinel's mountNext for why this is recorded before the
    // staleness check: finalCursor already correctly folds in the carried-
    // forward suffix (chunks beyond the reconciled middle that were already
    // mounted), so discarding it here just because a newer edit has since
    // landed would regress chunkedRenderState.cursor back down — causing the
    // next reconcile to re-arm a sentinel from that stale, lower cursor and
    // re-mount (duplicate) chunks that are already correctly in the DOM.
    this.recordChunkProgress(generation, records, finalCursor);
    if (generation !== this.previewGeneration || context.signal.aborted) return;
    if (this.chunkedRenderState?.generation === generation) {
      this.chunkedRenderState.mounting = false;
    }

    const pending = this.collectPendingImages(mountedRoots, context, generation, animateImageHydration);
    this.hydrateImages(pending, context, generation, animateImageHydration, () => {
      this.fireAssetsHydrated(snapshot, generation);
    });
    this.firePreviewRendered(snapshot, generation);

    if (this.chunkedRenderState?.generation === generation && finalCursor < records.length) {
      this.armChunkSentinel(records, finalCursor, context, generation, animateImageHydration);
    }
  }

  /**
   * Groups tokens into chunks and mounts them: an initial batch synchronously
   * (enough for a small document to behave exactly like the non-chunked
   * path), then the rest as the user scrolls near a trailing sentinel
   * element, via the same `IntersectionObserver` + time-budgeted-rAF pattern
   * already used for image hydration — just for "need more text" instead of
   * "need this image". `onAssetsHydrated` fires once for the initial batch's
   * images only (not re-fired per later chunk) — `onPreviewRendered` still
   * means "the initial batch is in the DOM", same intent as the non-chunked
   * path, just proportional to the viewport instead of the whole document.
   */
  private mountChunkedPreview(
    tokens: readonly Token[],
    snapshot: MdzipWorkspaceSnapshot,
    context: MdzipMarkdownRenderContext,
    generation: number,
    animateImageHydration: boolean
  ): void {
    this.elPreviewContent.replaceChildren();
    // Also called with no options in renderFullDocumentHtml — see the
    // comment there; keep both call sites' chunking in sync.
    const chunks = groupTokensIntoChunks(tokens, this.chunkOptions());
    if (chunks.length === 0) {
      this.chunkedRenderState = null;
      this.firePreviewRendered(snapshot, generation);
      this.fireAssetsHydrated(snapshot, generation);
      return;
    }
    const keys = this.chunkKeys(chunks, snapshot.currentText);
    const records: MdzipChunkRecord[] = chunks.map((chunkTokens, index) => ({
      key: keys[index],
      tokens: chunkTokens,
      root: null,
      html: null,
      handles: []
    }));
    this.chunkedRenderState = {
      records, cursor: 0, context, generation, animateImageHydration, sentinelHandle: null,
      // Set for the whole initial batch/eager mount below — see the field's
      // doc comment: an edit landing before this settles must not reconcile
      // against a `cursor` that doesn't yet reflect this in-flight mount.
      mounting: true
    };

    if (this.progressiveTextRendering) {
      // Mount an initial batch synchronously (enough for a small document to
      // behave exactly like a non-progressive mount), then lazily continue
      // the rest as the user scrolls near a trailing sentinel.
      void this.mountChunkBatch(records, 0, context, generation, animateImageHydration, () => {
        this.fireAssetsHydrated(snapshot, generation);
      }).then((cursor) => {
        // See armChunkSentinel's mountNext for why this is recorded before
        // the staleness check below.
        this.recordChunkProgress(generation, records, cursor);
        if (generation !== this.previewGeneration || context.signal.aborted) return;
        if (this.chunkedRenderState?.generation === generation) {
          this.chunkedRenderState.mounting = false;
        }
        this.firePreviewRendered(snapshot, generation);
        if (cursor < records.length) {
          this.armChunkSentinel(records, cursor, context, generation, animateImageHydration);
        }
      });
      return;
    }

    // Not opted into lazy-load-on-scroll: mount every chunk up front, same
    // visible end state as the old monolithic non-chunked path, but yielding
    // a frame between batches (mirroring drainRemainingChunks) instead of
    // blocking the main thread for one giant synchronous render — see the
    // plan's disclosed cold-start tradeoff.
    void this.mountAllChunksEagerly(records, context, generation, animateImageHydration, snapshot);
  }

  /**
   * Mounts every chunk of a non-progressive (`progressiveTextRendering:
   * false`) document up front — same end state as the old monolithic
   * non-chunked path (the whole document mounted before `onPreviewRendered`
   * fires), but yielding a frame between batches (mirroring
   * `drainRemainingChunks`) instead of blocking the main thread for one
   * giant synchronous render.
   */
  private async mountAllChunksEagerly(
    records: MdzipChunkRecord[],
    context: MdzipMarkdownRenderContext,
    generation: number,
    animateImageHydration: boolean,
    snapshot: MdzipWorkspaceSnapshot
  ): Promise<void> {
    const allPending: { image: HTMLImageElement; source: string }[] = [];
    while (generation === this.previewGeneration && !context.signal.aborted) {
      const cursorBefore = this.chunkedRenderState?.generation === generation
        ? this.chunkedRenderState.cursor
        : records.length;
      if (cursorBefore >= records.length) break;
      const { cursor, mountedRoots } = await this.renderAndMountChunkBatch(records, cursorBefore, context, generation);
      // See armChunkSentinel's mountNext for why this is recorded before the
      // staleness check: the chunks this batch appended are physically in
      // the DOM regardless of whether a newer edit has since landed, and
      // recordChunkProgress's own generation check keeps this a safe no-op
      // once chunkedRenderState has moved on.
      this.recordChunkProgress(generation, records, cursor);
      if (generation !== this.previewGeneration || context.signal.aborted) return;
      allPending.push(...this.collectPendingImages(mountedRoots, context, generation, animateImageHydration));
      if (cursor >= records.length) break;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    if (generation === this.previewGeneration && !context.signal.aborted) {
      if (this.chunkedRenderState?.generation === generation) {
        this.chunkedRenderState.mounting = false;
      }
      this.firePreviewRendered(snapshot, generation);
      this.hydrateImages(allPending, context, generation, animateImageHydration, () => {
        this.fireAssetsHydrated(snapshot, generation);
      });
    }
  }

  /**
   * Updates `chunkedRenderState.cursor` after a batch mounts. A no-op if a
   * newer render generation has already superseded this one. Deliberately
   * never nulls `chunkedRenderState` out just because `cursor` reached
   * `records.length` — the records stay alive for the whole generation so a
   * later same-document edit can reconcile against them (see
   * `applyChunkReconciliation`). Callers that need "is there still an
   * unmounted lazy tail" (Copy All's instant path, the scroll-to-bottom fast
   * path) check `cursor < records.length` directly instead of this field's
   * truthiness.
   */
  private recordChunkProgress(generation: number, records: readonly MdzipChunkRecord[], cursor: number): void {
    if (this.chunkedRenderState?.generation !== generation) return;
    this.chunkedRenderState.cursor = cursor;
  }

  /**
   * Renders+appends chunks starting at `startCursor` up to a char budget
   * (enough for one screenful, roughly) *or* a wall-clock time budget,
   * whichever comes first — char count alone is a poor proxy for cost on a
   * document where some chunks are plain text and others are dense with
   * `<img>` tags (parsing + sanitizing + inserting into an already-huge
   * `elPreviewContent` gets measurably more expensive per chunk as an
   * image-heavy document's accumulated DOM grows); the time budget catches
   * what the char budget alone misses. Mounts extensions/code-block controls
   * for exactly the chunks it appended (never re-scanning earlier ones), and
   * returns the cursor to resume from plus those chunks' roots (for the
   * caller to run `collectPendingImages` on). Shared by every caller that
   * mounts chunk batches — the initial batch, every later sentinel-triggered
   * continuation, and Copy All's drain — image hydration itself is *not*
   * included here; see {@link mountChunkBatch} and
   * {@link drainRemainingChunks} for the two different ways callers pace it.
   */
  private async renderAndMountChunkBatch(
    records: MdzipChunkRecord[],
    startCursor: number,
    context: MdzipMarkdownRenderContext,
    generation: number,
    insertBeforeNode: Node | null = null,
    // Exclusive upper bound. Reconciliation mounts just its replacement
    // "middle"; the records after it are surviving suffix chunks that are
    // already in the DOM, and running on into them would mount each a second
    // time (orphaning the first copy's root, which nothing would ever remove).
    endCursor: number = records.length
  ): Promise<{ cursor: number; mountedRoots: HTMLElement[] }> {
    const BATCH_CHAR_BUDGET = 4000;
    const BATCH_TIME_BUDGET_MS = 10;
    const clock = this.elPreviewContent.ownerDocument.defaultView?.performance ?? performance;
    const batchStart = clock.now();
    let cursor = startCursor;
    let renderedChars = 0;
    const mountedRoots: HTMLElement[] = [];
    const batchStartCursor = startCursor;
    while (
      cursor < Math.min(endCursor, records.length)
      && renderedChars < BATCH_CHAR_BUDGET
      && (mountedRoots.length === 0 || clock.now() - batchStart < BATCH_TIME_BUDGET_MS)
    ) {
      if (generation !== this.previewGeneration || context.signal.aborted) return { cursor, mountedRoots };
      const chunkTokens = records[cursor].tokens;
      const chunkIndex = cursor;
      cursor += 1;
      let html: string;
      let cacheHit: string | undefined;
      try {
        cacheHit = this.chunkHtmlCache?.generation === generation
          ? this.chunkHtmlCache.html.get(chunkIndex)
          : undefined;
        if (cacheHit !== undefined) {
          html = cacheHit;
        } else {
          const result = this.renderingService.renderChunk(chunkTokens, context, { index: chunkIndex, markBlocks: true });
          html = typeof result === 'string' ? result : await result;
        }
      } catch (error) {
        if ((error as { name?: string } | null)?.name !== 'AbortError') {
          this.options.onFailed?.(error);
        }
        continue;
      }
      if (generation !== this.previewGeneration || context.signal.aborted) return { cursor, mountedRoots };
      if (cacheHit === undefined) {
        // groupTokensIntoChunks is also called with no options in
        // renderFullDocumentHtml — keep both call sites' chunking in sync,
        // since chunk index is this cache's only key.
        if (this.chunkHtmlCache?.generation !== generation) {
          this.chunkHtmlCache = { generation, html: new Map() };
        }
        this.chunkHtmlCache.html.set(chunkIndex, html);
      }
      const root = this.appendChunkHtml(html, insertBeforeNode);
      records[chunkIndex].root = root;
      records[chunkIndex].html = html;
      mountedRoots.push(root);
      renderedChars += html.length;
    }

    for (const record of records.slice(batchStartCursor, cursor)) {
      if (!record.root) continue;
      this.mountPreviewExtensions(context, generation, record.root, record.handles);
      const codeBlockHandle = this.mountCodeBlockControls(record.root);
      if (codeBlockHandle) {
        record.handles.push(codeBlockHandle);
      }
      this.applyExternalLinkPolicy(record.root);
    }
    return { cursor, mountedRoots };
  }

  /**
   * `renderAndMountChunkBatch` plus its own immediate, independent
   * `hydrateImages` pass — the shape every caller except Copy All's drain
   * wants: mount a batch, then hydrate whatever images it contained,
   * decoupled from mounting the next batch. Scroll-paced callers (the
   * initial batch, every sentinel continuation) are naturally rate-limited
   * by how fast the user scrolls, so one independent hydration loop per
   * batch never has a chance to pile up against another.
   */
  private async mountChunkBatch(
    records: MdzipChunkRecord[],
    startCursor: number,
    context: MdzipMarkdownRenderContext,
    generation: number,
    animateImageHydration: boolean,
    onImagesSettled: () => void
  ): Promise<number> {
    const { cursor, mountedRoots } = await this.renderAndMountChunkBatch(records, startCursor, context, generation);
    // Same relative order as the non-chunked path: cheap image pass, then
    // the (expensive) slot/observe pass.
    const pending = this.collectPendingImages(mountedRoots, context, generation, animateImageHydration);
    this.hydrateImages(pending, context, generation, animateImageHydration, onImagesSettled);
    return cursor;
  }

  /**
   * Wraps one chunk's rendered HTML in a mount boundary and appends it (or,
   * given `beforeNode`, splices it in ahead of that still-attached node —
   * used by reconciliation to insert a replacement chunk ahead of a
   * surviving mounted suffix). See the `.mdzip-chunk` CSS rules for why.
   */
  private appendChunkHtml(html: string, beforeNode: Node | null = null): HTMLElement {
    const doc = this.elPreviewContent.ownerDocument;
    const wrapper = doc.createElement('div');
    wrapper.className = 'mdzip-chunk';
    wrapper.appendChild(this.inertPreviewFragment(html));
    if (beforeNode && beforeNode.parentNode === this.elPreviewContent) {
      this.elPreviewContent.insertBefore(wrapper, beforeNode);
    } else {
      this.elPreviewContent.appendChild(wrapper);
    }
    return wrapper;
  }

  /**
   * Appends a trailing sentinel and mounts the next chunk batch once it's
   * within `rootMargin` of the viewport — a larger margin than images'
   * (`hydrateImages`' 600px) since keeping text ahead of scroll is cheap
   * relative to keeping images ahead. Re-arms itself after each batch until
   * every chunk is mounted. Falls back to mounting everything immediately
   * when IntersectionObserver isn't available, matching `hydrateImages`.
   */
  private armChunkSentinel(
    records: MdzipChunkRecord[],
    cursor: number,
    context: MdzipMarkdownRenderContext,
    generation: number,
    animateImageHydration: boolean
  ): void {
    const doc = this.elPreviewContent.ownerDocument;
    const observerWindow = doc.defaultView;

    const mountNext = (nextCursor: number): void => {
      // Same race this field guards against everywhere else: an edit landing
      // while this scroll-triggered continuation is mid-flight must not
      // reconcile against a cursor that doesn't yet reflect it.
      // The live context, not the one captured when this sentinel was armed:
      // a color scheme change since then (rethemePreview) replaces it, and
      // chunks mounted from here on must render with the new scheme.
      let liveContext = context;
      if (this.chunkedRenderState?.generation === generation) {
        this.chunkedRenderState.mounting = true;
        liveContext = this.chunkedRenderState.context;
      }
      void this.mountChunkBatch(records, nextCursor, liveContext, generation, animateImageHydration, NO_SETTLE)
        .then((newCursor) => {
          // Record whatever this batch actually mounted regardless of
          // whether a newer edit has since landed — recordChunkProgress's
          // own generation check already makes this a safe no-op once
          // chunkedRenderState has moved on. Skipping this call when stale
          // was a real bug: the chunks this batch appended are physically in
          // the DOM either way, but a newer edit's reconcile still saw the
          // *old*, un-advanced cursor and re-armed a sentinel from the same
          // starting point — re-rendering and re-appending (duplicating)
          // chunks that were already mounted, visible as an already-settled
          // image flashing back to broken as a fresh duplicate replaced it.
          this.recordChunkProgress(generation, records, newCursor);
          if (generation !== this.previewGeneration || context.signal.aborted) return;
          if (this.chunkedRenderState?.generation === generation) {
            this.chunkedRenderState.mounting = false;
          }
          if (newCursor < records.length) {
            this.armChunkSentinel(records, newCursor, liveContext, generation, animateImageHydration);
          }
        });
    };

    if (!observerWindow?.IntersectionObserver) {
      mountNext(cursor);
      return;
    }

    const sentinel = doc.createElement('div');
    sentinel.className = 'mdzip-chunk-sentinel';
    this.elPreviewContent.appendChild(sentinel);
    const observer = new observerWindow.IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.disconnect();
        sentinel.remove();
        if (this.chunkedRenderState?.generation === generation) {
          this.chunkedRenderState.sentinelHandle = null;
        }
        mountNext(cursor);
      }
    }, { root: this.elPreviewPane, rootMargin: '1600px 0px' });
    observer.observe(sentinel);
    // Stored on both previewHandles (torn down on the next render generation,
    // like every other preview handle) and chunkedRenderState.sentinelHandle
    // (torn down early by Copy All so its own manual drain doesn't race this
    // observer and double-mount a chunk).
    const handle: MdzipRenderHandle = { destroy: () => { observer.disconnect(); sentinel.remove(); } };
    this.previewHandles.push(handle);
    if (this.chunkedRenderState?.generation === generation) {
      this.chunkedRenderState.sentinelHandle = handle;
    }
  }

  /**
   * Reveals a collapsed image slot. Flushing layout before toggling the class
   * lets the `0fr -> 1fr` grid transition run from the collapsed state instead
   * of being coalesced into the initial mount; CSS snaps it open instantly
   * under `prefers-reduced-motion`.
   */
  private openImageSlot(slot: HTMLElement): void {
    if (this.imageHydrationAnimation === 'off' || slot.classList.contains('mdzip-image-animation-off')) {
      slot.classList.add('mdzip-image-open');
      return;
    }
    void slot.offsetHeight;
    slot.classList.add('mdzip-image-open');
  }

  /**
   * Wires `<img>` load/error handling for a resolved archive image.
   *
   * `resolveImage()` already succeeded, so an `error` here is environmental
   * rather than a missing asset — most often a host whose CSP `img-src` blocks
   * the `blob:` object URL. When that happens we retry once with a `data:` URL
   * (which many such hosts still permit), and only if that also fails do we
   * surface the failure via `onFailed` instead of leaving a silent blank box.
   */
  private attachImageLoadHandlers(
    image: HTMLImageElement,
    source: string,
    resolvedUrl: string,
    context: MdzipMarkdownRenderContext,
    generation: number
  ): void {
    const clear = (): void => image.classList.remove('mdzip-image-loading');
    image.addEventListener('load', clear, { once: true });
    image.addEventListener('error', () => {
      const session = this.assetSession;
      if (resolvedUrl.startsWith('blob:') && session) {
        void session.resolveDataUrl(source, context.currentPath).then((dataUrl) => {
          if (generation !== this.previewGeneration || context.signal.aborted) {
            clear();
            return;
          }
          if (dataUrl && dataUrl !== resolvedUrl) {
            image.addEventListener('load', clear, { once: true });
            image.addEventListener('error', () => {
              clear();
              this.reportImageLoadFailure(source);
            }, { once: true });
            image.setAttribute('src', dataUrl);
            return;
          }
          clear();
          this.reportImageLoadFailure(source);
        }).catch((error) => {
          clear();
          this.options.onFailed?.(error);
        });
        return;
      }
      clear();
      this.reportImageLoadFailure(source);
    }, { once: true });
  }

  private reportImageLoadFailure(source: string): void {
    this.options.onFailed?.(new Error(
      `Failed to load archive image "${source}". When embedding the editor in a `
      + 'CSP-restricted host (e.g. a VS Code webview), ensure img-src permits '
      + 'blob: and data:.'
    ));
  }

  /**
   * `root` scopes extension `mount()` calls to a specific chunk instead of
   * the whole preview — used by chunked rendering (see
   * {@link mountChunkedPreview}), where extensions run once per newly
   * appended chunk rather than once over the whole document. Defaults to
   * the whole preview content, matching the non-chunked path exactly.
   */
  private mountPreviewExtensions(
    context: MdzipMarkdownRenderContext,
    generation: number,
    root: HTMLElement = this.elPreviewContent,
    collector: MdzipRenderHandle[] = this.previewHandles
  ): void {
    for (const extension of this.markdownExtensions) {
      if (!extension.mount) {
        continue;
      }
      try {
        const mounted = extension.mount(root, context);
        if (isThenable(mounted)) {
          void Promise.resolve(mounted).then((handle) => {
            if (!handle) {
              return;
            }
            if (generation !== this.previewGeneration) {
              try {
                handle.destroy();
              } catch {
                // Stale handle cleanup failure is not actionable.
              }
              return;
            }
            collector.push(handle);
          }).catch((error) => {
            if (generation === this.previewGeneration) {
              this.options.onFailed?.(error);
            }
          });
        } else if (mounted) {
          collector.push(mounted);
        }
      } catch (error) {
        this.options.onFailed?.(error);
      }
    }
  }

  /**
   * Built-in preview affordances for rendered code blocks: a language-name
   * header, a copy-to-clipboard button, and (on long enough blocks) a
   * collapse/expand toggle. Gated by `controlPolicy.codeBlockTools`.
   *
   * Deliberately not a `markdownExtensions` entry (unlike the Mermaid
   * extension) — every consumer gets this automatically, gated by policy
   * rather than opt-in wiring. Runs after `mountPreviewExtensions` so any
   * extension-provided `pre > code` blocks already exist in the DOM. See #29.
   *
   * `root` scopes the scan to a specific chunk instead of the whole preview
   * — see {@link mountPreviewExtensions} for why.
   */
  private mountCodeBlockControls(root: HTMLElement = this.elPreviewContent): MdzipRenderHandle | null {
    if (!this.controlPolicy.codeBlockTools) {
      return null;
    }
    const codeEls = Array.from(root.querySelectorAll<HTMLElement>('pre > code'));
    if (codeEls.length === 0) {
      return null;
    }

    const doc = this.elPreviewContent.ownerDocument;
    // Resolve AbortController from the document's own realm, not the ambient
    // global: addEventListener's `signal` option is validated against the
    // listener target's realm, so a controller from a different realm (e.g.
    // Node's global AbortController against a jsdom-hosted element in a
    // server-side/test environment) fails that check even though both are
    // spec-compliant AbortControllers.
    const AbortControllerCtor = doc.defaultView?.AbortController ?? AbortController;
    const controller = new AbortControllerCtor();

    for (const code of codeEls) {
      const pre = code.parentElement;
      if (pre) {
        this.enhanceCodeBlock(pre, code, doc, controller.signal);
      }
    }

    return { destroy: () => controller.abort() };
  }

  /**
   * Wraps one `pre > code` block with a header (language label + action
   * buttons) and a collapsible body, in place. `pre` itself is relocated
   * (not cloned) into the new structure, so existing references to it and
   * its `code` child stay valid.
   */
  private enhanceCodeBlock(
    pre: HTMLElement,
    code: HTMLElement,
    doc: Document,
    signal: AbortSignal
  ): void {
    const language = /language-([\w-]+)/.exec(code.className)?.[1] ?? '';

    const wrapper = doc.createElement('div');
    wrapper.className = 'mdzip-code-block';

    const header = doc.createElement('div');
    header.className = 'mdzip-code-block-header';

    const label = doc.createElement('span');
    label.className = 'mdzip-code-block-lang';
    label.textContent = language || 'text';
    header.appendChild(label);

    const actions = doc.createElement('div');
    actions.className = 'mdzip-code-block-actions';
    header.appendChild(actions);

    const body = doc.createElement('div');
    body.className = 'mdzip-code-block-body';

    pre.replaceWith(wrapper);
    wrapper.append(header, body);
    body.appendChild(pre);

    // Collapse toggle: only shown when the block has enough lines that
    // collapsing is actually visible — the collapsed body still shows ~12
    // lines (240px, see .mdzip-code-block-collapsed in view-css.ts), so a
    // button that collapses a block shorter than that would visibly do
    // nothing, which is more confusing than not offering it at all. Blocks
    // past the longer auto-collapse threshold start pre-collapsed; anything
    // between the two thresholds is collapsible but starts open.
    const lineCount = (code.textContent ?? '').split('\n').length;
    if (lineCount > CODE_BLOCK_COLLAPSIBLE_MIN_LINES) {
      if (lineCount > CODE_BLOCK_AUTO_COLLAPSE_LINES) {
        wrapper.classList.add('mdzip-code-block-collapsed');
      }
      const collapseBtn = doc.createElement('button');
      collapseBtn.type = 'button';
      collapseBtn.className = 'mdzip-code-block-btn';
      collapseBtn.innerHTML = CODE_BLOCK_COLLAPSE_ICON_HTML;
      const syncCollapseLabel = (): void => {
        const collapsed = wrapper.classList.contains('mdzip-code-block-collapsed');
        collapseBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        collapseBtn.setAttribute('aria-label', collapsed ? 'Expand code block' : 'Collapse code block');
      };
      syncCollapseLabel();
      collapseBtn.title = 'Collapse/expand';
      collapseBtn.addEventListener('click', () => {
        wrapper.classList.toggle('mdzip-code-block-collapsed');
        syncCollapseLabel();
      }, { signal });
      actions.appendChild(collapseBtn);
    }

    // Copy button: icon swaps to a confirmation state for a beat, then reverts.
    // The revert timer is cleared on unmount so it never touches a stale button
    // after the preview re-renders.
    const copyBtn = doc.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'mdzip-code-block-btn';
    copyBtn.innerHTML = CODE_BLOCK_COPY_ICON_HTML;
    copyBtn.setAttribute('aria-label', 'Copy code');
    copyBtn.title = 'Copy code';
    // Re-check clipboard availability at click time rather than capturing it
    // once at mount: a host can grant/attach clipboard access after the
    // preview first renders, and this way there is nothing to keep in sync.
    let copiedTimer: ReturnType<typeof setTimeout> | undefined;
    copyBtn.addEventListener('click', () => {
      const clip = doc.defaultView?.navigator.clipboard;
      if (!clip) {
        return;
      }
      void clip.writeText(code.textContent ?? '').then(() => {
        copyBtn.innerHTML = CODE_BLOCK_COPIED_ICON_HTML;
        copyBtn.classList.add('mdzip-code-block-btn-copied');
        copyBtn.setAttribute('aria-label', 'Copied');
        clearTimeout(copiedTimer);
        copiedTimer = setTimeout(() => {
          copyBtn.innerHTML = CODE_BLOCK_COPY_ICON_HTML;
          copyBtn.classList.remove('mdzip-code-block-btn-copied');
          copyBtn.setAttribute('aria-label', 'Copy code');
        }, 1500);
      }).catch(() => {
        // Write can fail (permissions, insecure context); leave the button
        // as-is rather than showing a false confirmation.
      });
    }, { signal });
    signal.addEventListener('abort', () => clearTimeout(copiedTimer), { once: true });
    actions.appendChild(copyBtn);
  }

  private firePreviewRendered(snapshot: MdzipWorkspaceSnapshot, generation: number): void {
    if (generation !== this.previewGeneration) {
      return;
    }
    this.restorePendingPreviewScroll(generation);
    this.flushPendingAnchorSoon();
    this.markPreviewMounted();
    this.refreshOutline();
    this.firingPreviewRendered = true;
    try {
      this.options.onPreviewRendered?.(snapshot);
    } catch (error) {
      this.options.onFailed?.(error);
    } finally {
      this.firingPreviewRendered = false;
    }
  }

  /** Releases {@link scrollToAnchor} calls waiting for the current preview to mount. */
  private markPreviewMounted(): void {
    this.previewMountedGeneration = this.previewGeneration;
    const waiters = this.previewMountWaiters;
    this.previewMountWaiters = [];
    for (const resolve of waiters) {
      resolve();
    }
  }

  /** See `pendingPreviewScrollRestore`'s doc comment. */
  private restorePendingPreviewScroll(generation: number): void {
    const pending = this.pendingPreviewScrollRestore;
    if (!pending || pending.generation !== generation) {
      return;
    }
    this.pendingPreviewScrollRestore = null;
    if (this.elPreviewPane.scrollTop !== pending.scrollTop) {
      this.syncing = true;
      this.lastSyncedPreviewScrollTop = pending.scrollTop;
      this.elPreviewPane.scrollTop = pending.scrollTop;
      this.syncing = false;
    }
  }

  private fireAssetsHydrated(snapshot: MdzipWorkspaceSnapshot, generation: number): void {
    if (generation !== this.previewGeneration) {
      return;
    }
    this.previewHydrated = true;
    try {
      this.options.onAssetsHydrated?.(snapshot);
    } catch (error) {
      this.options.onFailed?.(error);
    }
    this.flushRenderedWaiters();
  }

  private flushRenderedWaiters(): void {
    const waiters = this.renderedWaiters;
    this.renderedWaiters = [];
    for (const resolve of waiters) {
      resolve();
    }
  }

  /**
   * Resolves once the current preview (including any images) is mounted and
   * hydrated. Resolves immediately when the latest preview is already ready.
   * Useful for revealing or animating content without observing private DOM.
   */
  public whenRendered(): Promise<void> {
    if (this.previewHydrated) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => this.renderedWaiters.push(resolve));
  }

  private createMarkdownContext(
    snapshot: MdzipWorkspaceSnapshot,
    signal: AbortSignal
  ): MdzipMarkdownRenderContext {
    return {
      currentPath: snapshot.currentPath,
      sourceFormat: snapshot.sourceFormat,
      colorScheme: this.colorScheme,
      mode: snapshot.mode,
      manifest: snapshot.content.manifest,
      assetResolver: {
        resolveAssetUrl: (path: string) =>
          this.assetSession?.resolveKnown(path, snapshot.currentPath)
      },
      signal
    };
  }

  /**
   * Entry renderer lifecycle. Renders are keyed by
   * (path, pathType, mode, sourceFormat): same key keeps the mounted handle
   * (calling `update()` when colorScheme or manifest changed), a changed key
   * destroys it and re-runs matching. Rename/move/delete of the backing entry
   * changes the path and is therefore handled as a selection change.
   */
  private syncEntryRenderer(snapshot: MdzipWorkspaceSnapshot): boolean {
    if (this.entryRenderers.length === 0) {
      return false;
    }
    const matchKey = [
      snapshot.currentPath,
      snapshot.currentPathType,
      snapshot.mode,
      snapshot.sourceFormat
    ].join('\u0000');

    if (this.entryState?.key === matchKey) {
      this.maybeUpdateEntryRenderer(snapshot);
      return true;
    }
    if (this.entryState) {
      this.teardownEntryRenderer();
    }
    if (this.entryMatchMissKey === matchKey) {
      return false;
    }

    const abort = new AbortController();
    const context = this.createEntryContext(snapshot, abort.signal);
    const renderer = this.matchEntryRenderer(context);
    if (!renderer) {
      this.entryMatchMissKey = matchKey;
      return false;
    }
    this.entryMatchMissKey = null;

    const generation = ++this.entryGeneration;
    const state = {
      key: matchKey,
      renderer,
      handle: null as MdzipEntryRenderHandle | null,
      abort,
      lastColorScheme: this.colorScheme,
      lastManifest: snapshot.content.manifest as unknown
    };
    this.entryState = state;
    this.elEntryPane.replaceChildren();

    try {
      const mounted = renderer.mount(this.elEntryPane, context);
      if (isThenable(mounted)) {
        void Promise.resolve(mounted).then((handle) => {
          if (this.entryGeneration !== generation || this.entryState !== state) {
            // Stale mount: the selection moved on while mounting.
            try {
              handle?.destroy();
            } catch {
              // Stale handle cleanup failure is not actionable.
            }
            return;
          }
          state.handle = handle ?? null;
        }).catch((error) => {
          if (this.entryGeneration === generation) {
            this.options.onFailed?.(error);
          }
        });
      } else {
        state.handle = mounted ?? null;
      }
    } catch (error) {
      this.options.onFailed?.(error);
    }
    return true;
  }

  private maybeUpdateEntryRenderer(snapshot: MdzipWorkspaceSnapshot): void {
    const state = this.entryState;
    if (!state) {
      return;
    }
    const manifest = snapshot.content.manifest as unknown;
    if (state.lastColorScheme === this.colorScheme && state.lastManifest === manifest) {
      return;
    }
    state.lastColorScheme = this.colorScheme;
    state.lastManifest = manifest;
    if (!state.handle?.update) {
      return;
    }
    const context = this.createEntryContext(snapshot, state.abort.signal);
    try {
      const result = state.handle.update(context);
      if (isThenable(result)) {
        void Promise.resolve(result).catch((error) => this.options.onFailed?.(error));
      }
    } catch (error) {
      this.options.onFailed?.(error);
    }
  }

  private matchEntryRenderer(context: MdzipEntryRenderContext): MdzipEntryRenderer | null {
    const byPriority = [...this.entryRenderers]
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
    for (const renderer of byPriority) {
      try {
        if (renderer.matches(context)) {
          return renderer;
        }
      } catch (error) {
        this.options.onFailed?.(error);
      }
    }
    return null;
  }

  private teardownEntryRenderer(): void {
    const active = this.entryState;
    if (!active) {
      return;
    }
    this.entryState = null;
    this.entryGeneration += 1;
    active.abort.abort();
    try {
      active.handle?.destroy();
    } catch (error) {
      this.options.onFailed?.(error);
    }
    this.elEntryPane.replaceChildren();
  }

  private createEntryContext(
    snapshot: MdzipWorkspaceSnapshot,
    signal: AbortSignal
  ): MdzipEntryRenderContext {
    const workspace = this.workspace;
    const path = snapshot.currentPath;
    return {
      path,
      pathType: snapshot.currentPathType,
      mode: snapshot.mode,
      sourceFormat: snapshot.sourceFormat,
      colorScheme: this.colorScheme,
      manifest: snapshot.content.manifest,
      snapshot,
      signal,
      readBytes: async () => {
        const bytes = await workspace?.readPathBytes(path);
        if (!bytes) {
          throw new Error(`Cannot read bytes for "${path}".`);
        }
        return bytes;
      },
      updateManifest: async (manifest) => {
        if (!workspace) {
          throw new Error('Workspace is not open.');
        }
        await workspace.updateManifest(manifest);
      }
    };
  }

  private createCmEditor(
    parent: HTMLElement,
    initialText: string,
    mode: 'read-only' | 'editable'
  ): EditorView {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;

    const state = EditorState.create({
      doc: initialText,
      extensions: [
        this.lineNumbersCompartment.of(this.controlPolicy.lineNumbers ? lineNumbers() : []),
        this.whitespaceCompartment.of(this.whitespaceVisible ? highlightWhitespace() : []),
        this.searchCompartment.of(this.controlPolicy.search ? [search({ top: true }), keymap.of(searchKeymap)] : []),
        this.historyCompartment.of(history()),
        keymap.of([
          { key: 'Mod-b', run: () => self.runFormatShortcut('bold') },
          { key: 'Mod-i', run: () => self.runFormatShortcut('italic') },
          { key: 'Mod-k', run: () => self.runFormatShortcut('link') }
        ]),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        this.languageCompartment.of(markdown()),
        syntaxHighlighting(mdzipMarkdownHighlight),
        hardBreakMarkerHighlight,
        htmlTagMarkerHighlight,
        noSpellcheckHighlight,
        imageEditAffordanceField,
        EditorView.lineWrapping,
        dropCursor(),
        // Content is contenteditable, but browsers don't agree on a default
        // for unconfigured spellcheck there — set it explicitly (#33).
        EditorView.contentAttributes.of({ spellcheck: 'true' }),
        mdzipEditorTheme,
        this.readOnlyCompartment.of(EditorState.readOnly.of(mode === 'read-only')),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !self.updatingCm) {
            try {
              self.workspace?.editText(update.state.doc.toString());
            } catch {
              // read-only rejection; workspace state unchanged
            }
          }
        }),
        EditorView.domEventHandlers({
          paste(event) {
            const clipEvent = event as ClipboardEvent;
            if (browserClipboardHasImage(clipEvent.clipboardData)) {
              event.preventDefault();
              void self.handlePaste(clipEvent);
              return true;
            }
          },
          dragover(event) {
            if (!self.canAcceptEditorDrop()) {
              return;
            }
            const types = event.dataTransfer?.types;
            if (types?.includes('application/x-mdzip-path') || types?.includes('Files')) {
              event.preventDefault();
              if (event.dataTransfer) {
                event.dataTransfer.dropEffect = 'copy';
              }
              return true;
            }
          },
          drop(event) {
            if (!self.canAcceptEditorDrop()) {
              return;
            }
            const archivePath = event.dataTransfer?.getData('application/x-mdzip-path');
            if (archivePath) {
              event.preventDefault();
              self.insertArchiveLinkAtCoords(archivePath, event.clientX, event.clientY);
              return true;
            }
            const file = event.dataTransfer?.files?.[0];
            if (file && (file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(file.name))) {
              event.preventDefault();
              void self.handleEditorImageDrop(file, event.clientX, event.clientY);
              return true;
            }
          },
          click(event, view) {
            // Fully inert unless a host has opted in — no parse cost, no
            // widget, matching #39's "default editor behavior unchanged".
            if (!self.options.imageEditHandler) {
              return;
            }
            const target = event.target as HTMLElement;
            if (target.closest('[data-mdzip-image-edit-affordance]')) {
              return;
            }
            const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
            const hit = pos === null ? null : findImageReferenceAtOffset(view.state, pos);
            view.dispatch({ effects: imageEditAffordanceEffect.of(hit ? { from: hit.from, to: hit.to } : null) });
          },
          blur(_event, view) {
            view.dispatch({ effects: imageEditAffordanceEffect.of(null) });
          }
        }),
      ],
    });

    const editor = new EditorView({ state, parent });

    // Attach scroll listener to sync with preview
    const scroller = editor.dom.querySelector('.cm-scroller');
    if (scroller) {
      // No 'keydown' here, deliberately: .cm-scroller receives every keystroke
      // typed into the editor, not just navigation keys, so it can't tell
      // "user pressed PageDown to scroll" apart from "user typed a letter" —
      // confirmed live, where ordinary typing was arming this gesture window
      // and letting CodeMirror's own small post-edit viewport-correction
      // scroll (a real native behavior) through as if it were a deliberate
      // scroll, on every keystroke. Wheel/touch/mousedown (which also covers
      // a scrollbar-thumb drag, since that lands on this same element) are
      // unambiguous and cover the vast majority of real scrolling.
      const markEditorGesture = () => {
        self.lastEditorGestureTime = performance.now();
        self.releaseAnchorPin();
      };
      scroller.addEventListener('wheel', markEditorGesture, { passive: true });
      scroller.addEventListener('touchstart', markEditorGesture, { passive: true });
      scroller.addEventListener('mousedown', markEditorGesture);
      scroller.addEventListener('scroll', () => self.syncScrollToPreview());
    }

    editor.dom.addEventListener(IMAGE_EDIT_AFFORDANCE_CLICK_EVENT, (event) => {
      const { from, to } = (event as CustomEvent<{ from: number; to: number }>).detail;
      void self.openImageEditFlow(from, to);
    });

    return editor;
  }

  private async ensureCmEditor(force = false): Promise<EditorView | null> {
    const snapshot = this.workspace?.snapshot();
    if (this.cmEditor || !snapshot || (!force && this.layout === 'preview')
      || !canShowSourceLayout(snapshot)) {
      return this.cmEditor;
    }
    this.cmLanguage = 'markdown';
    this.jsonValidityPath = null;
    this.cmFileLoads = this.workspace?.currentFileLoads ?? 0;
    this.cmEditor = this.createCmEditor(
      this.elEditorHost,
      snapshot.currentText,
      snapshot.mode
    );
    this.syncEditorLanguage(snapshot);
    return this.cmEditor;
  }

  private render(): void {
    const snapshot = this.workspace?.snapshot() ?? null;

    this.elEmptyState.hidden = snapshot !== null;
    this.elWorkspaceShell.hidden = snapshot === null;

    // Must run before the no-snapshot early return below: the pack-files dialog is
    // deciding how to create a workspace, so it opens (via openPackFilesDialog ->
    // render()) precisely when no workspace exists yet. Bug found 2026-08-19 —
    // this used to live after the return, making it dead code for this dialog's
    // entire lifetime; the dialog's state was set correctly but never reached the
    // DOM, leaving the empty-state placeholder showing and the caller's promise
    // hanging forever.
    this.elPackFilesDialog.hidden = this.packFilesDialogState === null;
    if (this.packFilesDialogState) {
      const { request } = this.packFilesDialogState;
      this.elPackFilesEntrySelect.innerHTML = request.markdownFiles
        .map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`)
        .join('');
      this.elPackFilesEntrySelect.value = request.suggestedEntryPoint;
      this.elPackFilesModeDocument.checked = true;
      this.elPackFilesModeProject.checked = false;
    }

    if (!snapshot) {
      this.elDocumentStrip.hidden = true;
      this.elToolbar.hidden = true;
      return;
    }

    this.swapManifestLayout(snapshot);
    this.layout = this.validLayoutForSnapshot(this.layout, snapshot);
    const entryClaimed = this.syncEntryRenderer(snapshot);
    const canEdit = !entryClaimed
      && canEditMdzipPath(snapshot.currentPathType, snapshot.currentPath, snapshot.mode);
    const canShowSource = canShowSourceLayout(snapshot);
    const showNavigationControl = this.controlPolicy.navigation;
    const showTitleControl = this.controlPolicy.title.visible;
    const showLayoutControls = Object.values(this.controlPolicy.layout).some(Boolean);
    const showSaveControl = this.controlPolicy.save && snapshot.mode !== 'read-only';
    const showZoomControl = this.controlPolicy.zoom;
    const showColorSchemeControl = this.controlPolicy.colorScheme;
    // Only the rendered Markdown preview has a reading column to size, so the
    // menu is hidden in edit (source) layout and for images and other files.
    const showWidthControl = this.controlPolicy.previewWidth && !entryClaimed
      && snapshot.currentPathType === 'markdown' && this.layout !== 'source';
    if (!showWidthControl) {
      this.widthMenuOpen = false;
    }
    // Only where the source editor shows: Edit or Split, for a file it can edit.
    const showWhitespaceControl = this.controlPolicy.whitespace && !entryClaimed
      && canShowSource && this.shownLayout(snapshot) !== 'preview';
    const showSearchControl = this.controlPolicy.search && snapshot.currentPathType === 'markdown'
      && (canShowSource || this.findApplies(snapshot));
    if (this.findOpen && !this.findApplies(snapshot)) {
      this.closeFind(false);
    }
    const showOutlineControl = this.controlPolicy.outline && !entryClaimed
      && snapshot.currentPathType === 'markdown' && this.layout !== 'source';
    const showEditControls = canEdit
      && snapshot.currentPathType === 'markdown'
      && this.layout !== 'preview'
      && hasFormattingControls(this.controlPolicy.formatting);
    const showToolbar = this.controlPolicy.toolbar
      && (showNavigationControl || showLayoutControls || showSaveControl
        || showZoomControl || showWidthControl || showColorSchemeControl || showSearchControl || showWhitespaceControl
        || showOutlineControl || showEditControls);

    this.elDocumentStrip.hidden = !showTitleControl;
    this.elToolbar.hidden = !showToolbar;
    this.elToolbarLeft.hidden = !showNavigationControl;
    const showFormatJsonControl = canEdit && isMdzipJsonPath(snapshot.currentPath)
      && this.shownLayout(snapshot) !== 'preview';
    this.elEditToolbar.hidden = !showEditControls && !showWhitespaceControl && !showFormatJsonControl;
    this.formattingShown = showEditControls;
    this.whitespaceControlShown = showWhitespaceControl;
    this.formatJsonShown = showFormatJsonControl;
    this.elLayoutControls.hidden = !showLayoutControls;
    this.elToolbarControls.hidden = !showSaveControl && !showZoomControl
      && !showWidthControl && !showColorSchemeControl && !showSearchControl && !showOutlineControl;
    this.elNavBtn.hidden = !showNavigationControl;
    this.elPreviewBtn.hidden = !this.controlPolicy.layout.preview;
    this.elSplitBtn.hidden = !this.controlPolicy.layout.split;
    this.elSourceBtn.hidden = !this.controlPolicy.layout.source;
    this.elSaveBtn.hidden = !showSaveControl;
    this.elSearchBtn.hidden = !showSearchControl;
    const findLabel = this.findApplies(snapshot) ? 'Find' : 'Find/replace';
    setTooltip(this.elSearchBtn, `${findLabel} (${this.editorShortcut('F')})`);
    this.elSearchBtn.setAttribute('aria-label', findLabel);
    this.elWhitespaceBtn.setAttribute('aria-pressed', String(this.whitespaceVisible));
    this.elOutlineBtn.hidden = !showOutlineControl;
    this.syncOutlineButton();
    this.elZoomBtn.hidden = !showZoomControl;
    this.elWidthControls.hidden = !showWidthControl;
    this.elThemeControls.hidden = !showColorSchemeControl;

    this.elRoot.style.setProperty('--mdz-zoom', String(this.zoom));
    this.elRoot.style.setProperty('--nav-pane-width', `${this.navPaneWidth}px`);
    this.elRoot.style.setProperty('--split-edit-ratio', String(this.splitRatio));
    const previewMaxWidth = previewMaxWidthCss(this.previewMaxWidth);
    if (previewMaxWidth === undefined) {
      this.elRoot.style.removeProperty('--mdzip-preview-content-max-width');
    } else {
      this.elRoot.style.setProperty('--mdzip-preview-content-max-width', previewMaxWidth);
    }
    this.elRoot.classList.toggle('resizing', this.resizing);
    this.elRoot.classList.toggle('mdzip-theme-dark', this.colorScheme === 'dark');
    this.elRoot.classList.toggle('mdzip-theme-light', this.colorScheme === 'light');

    let titleContent: string;
    if (snapshot.sourceFormat === 'markdown') {
      titleContent = escapeHtml(snapshot.fileName);
    } else if (snapshot.displayTitle === snapshot.fileName) {
      titleContent = escapeHtml(snapshot.fileName);
    } else {
      titleContent = `${escapeHtml(snapshot.displayTitle)}<span class="title-filename"> (${escapeHtml(snapshot.fileName)})</span>`;
    }
    this.elTitleBtn.innerHTML = titleContent;
    this.elTitleBtn.disabled = snapshot.mode === 'read-only'
      || snapshot.sourceFormat === 'markdown'
      || !this.controlPolicy.title.editable;
    this.renderMetadata(snapshot);

    this.elSaveBtn.disabled = snapshot.mode === 'read-only' || !snapshot.dirty;
    // Split only means something for Markdown: for JSON and other text the
    // preview would repeat the editor's text (see shownLayout).
    this.elSplitBtn.disabled = !this.controlPolicy.layout.split || !canShowSource
      || (snapshot.currentPathType !== 'markdown' && !this.isManifestFormPath(snapshot));
    this.elSourceBtn.disabled = !this.controlPolicy.layout.source || !canShowSource;
    this.renderFormattingControls();

    // Update button labels based on mode
    if (snapshot.mode === 'read-only') {
      this.elSourceBtn.setAttribute('aria-label', 'Raw markdown');
      this.elSourceBtn.dataset['tooltip'] = 'Raw markdown';
      this.elSourceIcon.innerHTML = SOURCE_MARKDOWN_ICON_HTML;
    } else {
      this.elSourceBtn.setAttribute('aria-label', 'Edit');
      this.elSourceBtn.dataset['tooltip'] = 'Edit';
      this.elSourceIcon.innerHTML = SOURCE_EDIT_ICON_HTML;
    }

    this.elPreviewBtn.classList.toggle('active', this.layout === 'preview');
    const shownLayout = this.shownLayout(snapshot);
    this.elSplitBtn.classList.toggle('active', shownLayout === 'split');
    this.elSourceBtn.classList.toggle('active', shownLayout === 'source');
    this.elPreviewBtn.setAttribute('aria-pressed', String(this.layout === 'preview'));
    this.elSplitBtn.setAttribute('aria-pressed', String(shownLayout === 'split'));
    this.elSourceBtn.setAttribute('aria-pressed', String(shownLayout === 'source'));
    if (snapshot.sourceFormat === 'markdown') {
      this.elNavBtn.innerHTML = CONVERT_TO_MDZ_ICON_HTML;
      this.elNavBtn.classList.remove('active');
      this.elNavBtn.classList.add('convert-mdz-toggle');
      this.elNavBtn.setAttribute('title', 'Convert to MDZ');
      this.elNavBtn.setAttribute('aria-label', 'Convert to MDZ');
      this.elNavBtn.dataset['tooltip'] = 'Convert to MDZ';
      this.elNavBtn.removeAttribute('aria-pressed');
    } else {
      this.elNavBtn.innerHTML = NAV_TOGGLE_ICON_HTML;
      this.elNavBtn.classList.remove('convert-mdz-toggle');
      this.elNavBtn.classList.toggle('active', this.navVisible);
      this.elNavBtn.setAttribute('title', 'Toggle contents');
      this.elNavBtn.setAttribute('aria-label', 'Toggle contents');
      this.elNavBtn.dataset['tooltip'] = 'Toggle contents';
      this.elNavBtn.setAttribute('aria-pressed', String(this.navVisible));
    }
    this.elZoomBtn.classList.toggle('active', this.zoomOpen);
    for (const [button, preference] of this.themeMenuItems()) {
      button.classList.toggle('active', this.colorSchemePreference === preference);
      button.setAttribute('aria-checked', String(this.colorSchemePreference === preference));
    }
    const systemIcon = this.systemColorSource?.icon
      ? `<span class="${TOOLBAR_ICON_CLASS} mdzip-host-icon" aria-hidden="true">${this.systemColorSource.icon}</span>`
      : SYSTEM_THEME_ICON_HTML;
    const systemItemLabel = this.systemColorSource?.label ?? 'System setting';
    const systemItemKey = `${systemItemLabel}\n${systemIcon}`;
    if (this.systemItemKey !== systemItemKey) {
      this.systemItemKey = systemItemKey;
      this.themeMenuIconPreference = null;
      this.elSystemThemeBtn.innerHTML = systemIcon;
      setTooltip(this.elSystemThemeBtn, systemItemLabel);
      this.elSystemThemeBtn.setAttribute('aria-label', systemItemLabel);
    }
    if (this.themeMenuIconPreference !== this.colorSchemePreference) {
      this.themeMenuIconPreference = this.colorSchemePreference;
      this.elThemeMenuIcon.innerHTML = this.colorSchemePreference === 'system'
        ? systemIcon
        : this.colorSchemePreference === 'dark' ? DARK_THEME_ICON_HTML : LIGHT_THEME_ICON_HTML;
    }
    const schemeLabel = this.colorSchemePreference === 'system'
      ? `${this.systemColorSource?.label ?? 'System'} (${this.colorScheme})`
      : this.colorSchemePreference === 'dark' ? 'Dark' : 'Light';
    setTooltip(this.elThemeMenuBtn, `Color scheme: ${schemeLabel}`);
    this.elThemeMenuBtn.setAttribute('aria-label', `Color scheme: ${schemeLabel}`);
    this.elThemeMenuBtn.classList.toggle('active', this.themeMenuOpen);
    this.elThemeMenuBtn.setAttribute('aria-expanded', String(this.themeMenuOpen));
    this.elThemePopover.hidden = !this.themeMenuOpen;

    const widthChoice = this.previewWidthChoice();
    for (const [button, choice] of this.widthMenuItems()) {
      button.classList.toggle('active', widthChoice === choice);
      button.setAttribute('aria-checked', String(widthChoice === choice));
    }
    // A custom pixel width (set by the host) shows the default icon, with no item checked.
    const widthIconChoice = widthChoice ?? 'default';
    if (this.widthMenuIconChoice !== widthIconChoice) {
      this.widthMenuIconChoice = widthIconChoice;
      this.elWidthMenuIcon.innerHTML = PREVIEW_WIDTH_ICONS_HTML[widthIconChoice];
    }
    // Measuring the pane forces layout, so only while the menu is open; hover
    // and focus on the button refresh the labels too.
    this.updateWidthLabels(this.widthMenuOpen);
    this.elWidthMenuBtn.classList.toggle('active', this.widthMenuOpen);
    this.elWidthMenuBtn.setAttribute('aria-expanded', String(this.widthMenuOpen));
    this.elWidthPopover.hidden = !this.widthMenuOpen;

    this.elZoomPopover.hidden = !this.zoomOpen;
    this.elZoomLevel.textContent = `${Math.round(this.zoom * 100)}%`;

    const showNavigationPane = this.controlPolicy.navigation
      && snapshot.sourceFormat === 'mdz'
      && this.navVisible
      && this.navigationMode === 'editor';
    this.elRoot.classList.toggle('navigation-pane-visible', showNavigationPane);
    this.elNavPane.classList.toggle('hidden', !showNavigationPane);
    this.elNavResizer.classList.toggle('hidden', !showNavigationPane);

    this.prunePendingFolders(snapshot);
    const navTree = snapshot.sourceFormat === 'mdz'
      ? mergePendingFolders(buildMdzipNavTree(snapshot.content.paths, snapshot.content.entryPoint), this.pendingNewFolders)
      : [];
    const allowOrphanActions = this.controlPolicy.orphanActions && snapshot.mode !== 'read-only';
    const allowFileActions = this.allowFileActions(snapshot);
    const navRenderOptions: NavRenderOptions = {
      allowOrphanActions,
      allowFileActions,
      allowDrag: snapshot.mode !== 'read-only' && snapshot.sourceFormat === 'mdz',
      pendingFolders: new Set(this.pendingNewFolders),
      selected: new Set(this.navSelection),
      collapsed: this.navCollapsed
    };
    this.elNavTree.innerHTML = navTree
      .map((n, i) => renderNavNode(n, snapshot, navRenderOptions, [], i === navTree.length - 1, 0))
      .join('');
    this.syncNavSelection();
    this.prepareTooltips();

    if (this.cmEditor) {
      this.updatingCm = true;
      const current = this.cmEditor.state.doc.toString();
      const fileLoads = this.workspace?.currentFileLoads ?? 0;
      const fileChanged = fileLoads !== this.cmFileLoads;
      this.cmFileLoads = fileLoads;
      if (fileChanged) {
        // Undo belongs to one file. Taking the history out and putting it back
        // empties it; left as it was, Ctrl+Z would put the previous file's text
        // into this one.
        this.cmEditor.dispatch({ effects: this.historyCompartment.reconfigure([]) });
      }
      if (current !== snapshot.currentText) {
        this.cmEditor.dispatch({
          changes: { from: 0, to: current.length, insert: snapshot.currentText }
        });
      }
      if (fileChanged) {
        this.cmEditor.dispatch({ effects: this.historyCompartment.reconfigure(history()) });
      }
      this.updatingCm = false;

      this.cmEditor.dispatch({
        effects: this.readOnlyCompartment.reconfigure(
          EditorState.readOnly.of(snapshot.mode === 'read-only')
        )
      });
      this.syncEditorLanguage(snapshot);
    }

    this.updatePreview(snapshot, entryClaimed);

    const pt = snapshot.currentPathType;
    const shown = this.shownLayout(snapshot);
    const showEdit = !entryClaimed && (pt === 'markdown' || pt === 'text') && shown !== 'preview';
    // A text file's preview is its text as-is: shown in View, not beside the editor.
    const showPreview = !entryClaimed && (pt === 'image' || pt === 'binary'
      || ((pt === 'markdown' || pt === 'text') && shown !== 'source'));
    this.elEditPane.classList.toggle('active', showEdit);
    this.elPreviewPane.classList.toggle('active', showPreview);
    this.elEntryPane.classList.toggle('active', entryClaimed);
    this.elPaneStack.classList.toggle('split-mode', shown === 'split' && !entryClaimed);
    this.elPaneStack.classList.toggle('entry-claimed', entryClaimed);
    this.syncOutlinePane(this.outlineVisible && !entryClaimed && pt === 'markdown' && this.layout !== 'source');

    if (!showTitleControl) {
      this.titleDialogOpen = false;
      this.metadataDialogOpen = false;
    }
    this.elTitleDialog.hidden = !this.titleDialogOpen;
    if (this.titleDialogOpen) {
      this.elTitleInput.value = this.titleDraft;
      const valid = this.titleDraft.trim().length > 0;
      this.elTitleValidation.hidden = valid;
      this.elTitleSaveBtn.disabled = !valid;
    }
    this.elConversionDialog.hidden = this.conversionAction === null;
    this.elImageInsertDialog.hidden = this.imageInsertDialogState === null;
    if (this.imageInsertDialogState) {
      this.elImageInsertAltInput.value = this.imageInsertDialogState.request.defaultAltText;
      this.elImageInsertModeMarkdown.checked = true;
      this.elImageInsertModeHtml.checked = false;
      this.elImageInsertSizeModeSelect.value = 'width';
      this.elImageInsertSizeValueInput.value = this.imageInsertDialogState.request.intrinsicWidth
        ? String(this.imageInsertDialogState.request.intrinsicWidth)
        : '';
      this.elImageInsertPositionSelect.value = 'inline';
      this.updateImageInsertOptionControls();
    }
    this.elCopyRenderDialog.hidden = this.copyRenderDialogState === null
      && this.copyReadyState === null
      && this.copyRenderDoneState === null;
    this.elCopyRenderProgressSection.hidden = this.copyRenderDialogState === null;
    this.elCopyRenderReadyText.hidden = this.copyReadyState === null;
    this.elCopyRenderDoneText.hidden = this.copyRenderDoneState === null;
    this.elCopyRenderCancelBtn.hidden = this.copyRenderDialogState === null;
    this.elCopyRenderReadyCancelBtn.hidden = this.copyReadyState === null;
    this.elCopyRenderConfirmBtn.hidden = this.copyReadyState === null;
    this.elCopyRenderDismissBtn.hidden = this.copyRenderDoneState === null;
    if (this.copyRenderDialogState) {
      this.elCopyRenderHeading.textContent = 'Copying document...';
      this.updateCopyRenderDialogProgress();
    } else if (this.copyReadyState) {
      this.elCopyRenderHeading.textContent = 'Ready to copy';
    } else if (this.copyRenderDoneState) {
      this.elCopyRenderHeading.textContent = 'Done';
      this.elCopyRenderDoneText.textContent = this.copyRenderDoneState.message;
    }
    this.elMetadataDialog.hidden = !this.metadataDialogOpen;

    if (this.contextMenuState) {
      const items = this.contextMenuState.kind === 'nav'
        ? this.navMenuItems(this.contextMenuState.target, snapshot)
        : this.contextMenuState.kind === 'editor'
          ? this.editorMenuItems(snapshot)
          : this.previewMenuItems();
      if (items.length === 0) {
        this.contextMenuState = null;
      } else {
        this.elNavMenu.innerHTML = renderContextMenuItems(items);
        this.elNavMenu.hidden = false;
        const rect = this.elNavMenu.getBoundingClientRect();
        const win = this.elRoot.ownerDocument.defaultView ?? window;
        const x = Math.max(4, Math.min(this.contextMenuState.x, win.innerWidth - rect.width - 8));
        const y = Math.max(4, Math.min(this.contextMenuState.y, win.innerHeight - rect.height - 8));
        this.elNavMenu.style.left = `${x}px`;
        this.elNavMenu.style.top = `${y}px`;
      }
    }
    if (!this.contextMenuState) {
      this.elNavMenu.hidden = true;
    }

    this.elNameDialog.hidden = this.nameDialogState === null;
    if (this.nameDialogState) {
      const headings: Record<MdzipNameDialogMode, string> = {
        'new-file': 'New Markdown File',
        'new-folder': 'New Folder',
        'rename': 'Rename File'
      };
      const confirms: Record<MdzipNameDialogMode, string> = {
        'new-file': 'Create',
        'new-folder': 'Create',
        'rename': 'Rename'
      };
      this.elNameDialogHeading.textContent = headings[this.nameDialogState.mode];
      this.elNameConfirmBtn.textContent = confirms[this.nameDialogState.mode];
      if (this.elNameInput.value !== this.nameDialogState.value) {
        this.elNameInput.value = this.nameDialogState.value;
      }
      this.elNameValidation.hidden = !this.nameDialogState.error;
      this.elNameValidation.textContent = this.nameDialogState.error;
      this.elNameConfirmBtn.disabled = Boolean(this.nameDialogState.error);
    }

    this.elConfirmDialog.hidden = this.confirmDialogState === null;
    if (this.confirmDialogState) {
      this.elConfirmDialogTitle.textContent = this.confirmDialogState.title;
      this.elConfirmDialogText.textContent = this.confirmDialogState.text;
      this.elConfirmDialogOk.textContent = this.confirmDialogState.confirm;
    }
    this.elDeleteDialog.hidden = this.deleteDialogState === null;
    if (this.deleteDialogState) {
      this.elDeleteDialogText.textContent =
        `Delete "${this.deleteDialogState.path}" from the archive? This cannot be undone.`;
    }
  }

  private allowFileActions(snapshot: MdzipWorkspaceSnapshot): boolean {
    return this.controlPolicy.fileActions
      && snapshot.mode !== 'read-only'
      && snapshot.sourceFormat === 'mdz';
  }

  // Drops pending folders that now contain at least one archive file (the
  // path became real) so they render as normal directories.
  private prunePendingFolders(snapshot: MdzipWorkspaceSnapshot): void {
    if (this.pendingNewFolders.size === 0 || snapshot.sourceFormat !== 'mdz') {
      this.pendingNewFolders.clear();
      return;
    }
    const paths = snapshot.content.paths.map((entry) => entry.path);
    for (const folder of [...this.pendingNewFolders]) {
      if (paths.some((path) => path.startsWith(`${folder}/`))) {
        this.pendingNewFolders.delete(folder);
      }
    }
  }

  private attachEvents(): void {
    const doc = this.elRoot.ownerDocument;

    doc.addEventListener('click', () => {
      this.closeFormatMenus();
      if (this.zoomOpen || this.themeMenuOpen || this.widthMenuOpen || this.contextMenuState) {
        this.zoomOpen = false;
        this.themeMenuOpen = false;
        this.widthMenuOpen = false;
        this.contextMenuState = null;
        this.render();
      }
    });

    doc.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') {
        return;
      }
      if (this.themeMenuOpen) {
        this.closeThemeMenu(true);
      }
      if (this.widthMenuOpen) {
        this.closeWidthMenu(true);
      }
      if (this.confirmDialogState) {
        this.answerConfirm(false);
      }
      if (this.contextMenuState || this.deleteDialogState || this.nameDialogState) {
        this.contextMenuState = null;
        this.deleteDialogState = null;
        this.nameDialogState = null;
        this.render();
      }
    });

    // Ctrl/Cmd+A normally selects the whole page, which in split layout grabs
    // both panes' text at once. With focus inside the preview pane (see the
    // mousedown handler below for how it gets there) it selects just the
    // rendered content; the source editor keeps its own defaultKeymap binding
    // since CodeMirror's content root sits outside this element. The
    // selection is remembered so the copy handler can copy the whole
    // document, including chunks not mounted yet, while it's unchanged.
    doc.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() !== 'a' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) {
        return;
      }
      if (!doc.activeElement || !this.elPreviewPane.contains(doc.activeElement)) {
        return;
      }
      e.preventDefault();
      this.selectAllPreview();
      this.keepPreviewSelectAll();
    });

    this.elNavBtn.addEventListener('click', () => {
      if (!this.controlPolicy.navigation) {
        return;
      }
      const snapshot = this.workspace?.snapshot();
      if (snapshot?.sourceFormat === 'markdown') {
        if (snapshot.mode !== 'read-only') {
          this.requestMdzConversion({ kind: 'navigation' });
        }
        return;
      }
      this.navVisible = !this.navVisible;
      this.render();
      if (this.navVisible && this.workspace) {
        void this.workspace.ensureOrphanedAssetsAnalyzed().then((updated) => {
          if (updated) {
            this.render();
          }
        });
      }
    });

    this.elTitleBtn.addEventListener('click', () => {
      const snapshot = this.workspace?.snapshot();
      if (!this.controlPolicy.title.visible || !this.controlPolicy.title.editable
        || !snapshot || snapshot.mode === 'read-only') {
        return;
      }
      this.titleDraft = snapshot.displayTitle;
      this.titleDialogOpen = true;
      this.render();
      requestAnimationFrame(() => this.elTitleInput.select());
    });
    this.elDocumentInfoBtn.addEventListener('click', () => {
      this.metadataDialogOpen = true;
      this.render();
    });

    this.elPreviewBtn.addEventListener('click', () => {
      if (this.controlPolicy.layout.preview) { void this.setLayout('preview'); }
    });
    this.elSplitBtn.addEventListener('click', () => {
      if (this.controlPolicy.layout.split) { void this.setLayout('split'); }
    });
    this.elSourceBtn.addEventListener('click', () => {
      if (this.controlPolicy.layout.source) { void this.setLayout('source'); }
    });

    this.elSaveBtn.addEventListener('click', () => {
      if (this.controlPolicy.save) { void this.save(); }
    });

    this.elSearchBtn.addEventListener('click', () => {
      if (this.findOpen) {
        this.closeFind();
      } else {
        void this.openSearch();
      }
    });

    this.elFindInput.addEventListener('input', () => {
      this.refreshFind('viewport');
      this.revealFindMatchSoon();
    });
    this.elFindInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        void this.moveFind(event.shiftKey ? -1 : 1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.closeFind();
      }
    });
    this.elFindCase.addEventListener('click', () => {
      this.findMatchCase = !this.findMatchCase;
      this.elFindCase.setAttribute('aria-pressed', String(this.findMatchCase));
      this.refreshFind('viewport');
      this.revealFindMatchSoon();
      this.elFindInput.focus();
    });
    this.elFindPrevious.addEventListener('click', () => { void this.moveFind(-1); });
    this.elFindNext.addEventListener('click', () => { void this.moveFind(1); });
    this.elFindClose.addEventListener('click', () => { this.closeFind(); });
    // Ctrl/Cmd+F in the View layout opens the find bar instead of the
    // browser's, which can't see chunks not drawn yet; F3 / Shift+F3 move
    // and Escape closes while it's open.
    doc.addEventListener('keydown', (e) => {
      if (this.destroyed) {
        return;
      }
      const focused = doc.activeElement;
      const inView = !!focused && this.elRoot.contains(focused);
      const key = e.key.toLowerCase();
      if (key === 'f' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
        if (inView && this.findApplies()) {
          e.preventDefault();
          this.openFind();
        }
      } else if (e.key === 'F3' && this.findOpen && inView) {
        e.preventDefault();
        void this.moveFind(e.shiftKey ? -1 : 1);
      } else if (e.key === 'Escape' && this.findOpen && !!focused && this.elPreviewPane.contains(focused)) {
        e.preventDefault();
        this.closeFind();
      }
    });

    // Off, then on the left, then on the right, then off again. Clicks in
    // quick succession each take their turn, so none is lost mid-animation.
    // (Without animation the change is done when the click returns.)
    this.elOutlineBtn.addEventListener('click', () => {
      const change = (): void => {
        if (!this.outlineVisible) {
          this.setOutlineSideFromButton('left');
          this.setOutlineVisible(true);
          this.options.onOutlineVisibilityChanged?.(true);
        } else if (this.outlinePosition === 'left') {
          this.setOutlineSideFromButton('right');
        } else {
          this.setOutlineVisible(false);
          this.options.onOutlineVisibilityChanged?.(false);
        }
      };
      if (this.outlineButtonPending === 0 && !this.canAnimateOutline()) {
        change();
        return;
      }
      const turn = (): Promise<void> => this.animateOutlineChange(change).catch(() => {});
      this.outlineButtonPending += 1;
      const started = this.outlineButtonPending > 1 ? this.outlineButtonTurn.then(turn) : turn();
      this.outlineButtonTurn = started.finally(() => { this.outlineButtonPending -= 1; });
    });

    this.elFormatJsonBtn.addEventListener('click', () => {
      this.formatJson();
      this.cmEditor?.focus();
    });

    this.elWhitespaceBtn.addEventListener('click', () => {
      this.setWhitespaceVisible(!this.whitespaceVisible);
      this.options.onWhitespaceVisibilityChanged?.(this.whitespaceVisible);
    });

    this.elZoomBtn.addEventListener('click', (e) => {
      if (!this.controlPolicy.zoom) {
        return;
      }
      e.stopPropagation();
      this.zoomOpen = !this.zoomOpen;
      this.themeMenuOpen = false;
      this.widthMenuOpen = false;
      this.render();
    });

    this.elZoomPopover.addEventListener('click', (e) => e.stopPropagation());
    this.elZoomPopover.querySelector('[data-action="zoom-out"]')!
      .addEventListener('click', () => this.setZoom(this.zoom - 0.1));
    this.elZoomPopover.querySelector('[data-action="zoom-in"]')!
      .addEventListener('click', () => this.setZoom(this.zoom + 0.1));
    this.elZoomPopover.querySelector('[data-action="zoom-reset"]')!
      .addEventListener('click', () => this.setZoom(1));
    this.elThemeMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.themeMenuOpen = !this.themeMenuOpen;
      this.zoomOpen = false;
      this.widthMenuOpen = false;
      this.render();
      // Keyboard activation (Enter/Space reports detail 0) moves focus into the
      // menu; a mouse click doesn't, so no focus tooltip covers the icons.
      if (this.themeMenuOpen && e.detail === 0) {
        this.themeMenuItems().find(([, preference]) => preference === this.colorSchemePreference)?.[0].focus();
      }
    });
    this.elThemePopover.addEventListener('click', (e) => e.stopPropagation());
    this.elThemePopover.addEventListener('keydown', (e) => {
      this.moveMenuFocus(e, this.themeMenuItems().map(([button]) => button));
    });
    for (const [button, preference] of this.themeMenuItems()) {
      button.addEventListener('click', () => this.chooseColorSchemeFromMenu(preference));
    }

    this.elWidthMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.widthMenuOpen = !this.widthMenuOpen;
      this.zoomOpen = false;
      this.themeMenuOpen = false;
      this.render();
      // As with the theme menu, only keyboard activation moves focus inside.
      if (this.widthMenuOpen && e.detail === 0) {
        const items = this.widthMenuItems();
        const choice = this.previewWidthChoice() ?? 'default';
        (items.find(([, item]) => item === choice) ?? items[0])[0].focus();
      }
    });
    this.elWidthMenuBtn.addEventListener('pointerenter', () => this.updateWidthLabels(true));
    this.elWidthMenuBtn.addEventListener('focus', () => this.updateWidthLabels(true));
    this.elWidthPopover.addEventListener('click', (e) => e.stopPropagation());
    this.elWidthPopover.addEventListener('keydown', (e) => {
      this.moveMenuFocus(e, this.widthMenuItems().map(([button]) => button));
    });
    for (const [button, choice] of this.widthMenuItems()) {
      button.addEventListener('click', () => this.choosePreviewWidthFromMenu(choice));
    }

    this.elEditToolbar.addEventListener('click', (event) => {
      const menuToggle = (event.target as HTMLElement)
        .closest<HTMLButtonElement>('[data-format-menu-toggle]');
      if (menuToggle) {
        event.preventDefault();
        event.stopPropagation();
        this.toggleFormatMenu(menuToggle);
        return;
      }
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-format]');
      if (!button) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      this.closeFormatMenus();
      const format = button.dataset['format'] ?? '';
      if (format === 'image') {
        void this.executeCommand('insert-image');
        return;
      }
      const command = markdownCommandFromToolbarFormat(format);
      if (command) {
        void this.executeCommand(command);
      }
    });
    this.elImageInput.addEventListener('change', () => {
      const file = this.elImageInput.files?.[0];
      this.elImageInput.value = '';
      if (file) {
        void this.insertImageFile(file, 'picker');
      }
    });
    this.elEditToolbar.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        const openToggle = this.elEditToolbar
          .querySelector<HTMLButtonElement>('[data-format-menu-toggle][aria-expanded="true"]');
        if (!openToggle) {
          return;
        }
        event.preventDefault();
        this.closeFormatMenus();
        openToggle.focus();
        return;
      }
      const item = (event.target as HTMLElement).closest<HTMLButtonElement>('[role="menuitem"]');
      if (!item || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) {
        return;
      }
      event.preventDefault();
      const items = Array.from(
        item.closest<HTMLElement>('[role="menu"]')!.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
      );
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      items[(items.indexOf(item) + direction + items.length) % items.length]?.focus();
    });

    this.elNavTree.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const orphanBtn = target.closest<HTMLElement>('[data-orphan-path]');
      if (orphanBtn) {
        if (!this.controlPolicy.orphanActions) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        this.showNavMenuForPath(orphanBtn.getAttribute('data-orphan-path')!, e);
        return;
      }
      const key = navRowKey(target);
      if (key && (e.ctrlKey || e.metaKey || e.shiftKey)) {
        // Selecting, not opening (or, on a folder, not opening or closing it).
        e.preventDefault();
        if (e.shiftKey) {
          this.selectNavRange(key, e.ctrlKey || e.metaKey);
        } else {
          this.navSelection = this.navSelection.includes(key)
            ? this.navSelection.filter((item) => item !== key)
            : [...this.navSelection, key];
          this.navSelectionAnchor = key;
        }
        this.syncNavSelection();
        return;
      }
      if (key) {
        this.navSelection = [key];
        this.navSelectionAnchor = key;
        this.syncNavSelection();
      }
      const navFile = target.closest<HTMLElement>('[data-nav-path]');
      if (navFile) {
        void this.openPath(navFile.getAttribute('data-nav-path')!);
      }
    });

    // Remember closed folders: the tree is redrawn on every change.
    this.elNavTree.addEventListener('toggle', (e) => {
      const details = e.target as HTMLElement;
      if (!(details instanceof HTMLElement) || !details.matches('details[data-nav-dir]')) {
        return;
      }
      const path = details.getAttribute('data-nav-dir') ?? '';
      if ((details as HTMLDetailsElement).open) {
        this.navCollapsed.delete(path);
      } else {
        this.navCollapsed.add(path);
      }
    }, true);

    this.elNavPane.addEventListener('contextmenu', (e) => {
      let target = this.navMenuTargetFromElement(e.target as HTMLElement);
      if (!target) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      // Right-clicking a row outside the selection selects just that row, as
      // file managers do; inside a selection of several, the menu is for all.
      const key = navRowKey(e.target as HTMLElement);
      if (key && !this.navSelection.includes(key)) {
        this.navSelection = [key];
        this.navSelectionAnchor = key;
        this.syncNavSelection();
      } else if (key && this.navSelection.length > 1) {
        target = {
          kind: 'selection',
          files: this.navSelection.filter((item) => item.startsWith('f:')).map((item) => item.slice(2)),
          folders: this.navSelection.filter((item) => item.startsWith('d:')).map((item) => item.slice(2))
        };
      }
      this.showNavMenu(target, e);
    });

    this.elNavTree.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 'a' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        this.navSelection = this.navRowKeys();
        this.navSelectionAnchor = this.navSelection[0] ?? null;
        this.syncNavSelection();
        return;
      }
      if (e.key === 'Escape' && this.navSelection.length > 1) {
        e.preventDefault();
        this.navSelection = [];
        this.navSelectionAnchor = null;
        this.syncNavSelection();
        return;
      }
      if (e.key === 'Enter') {
        const orphanBtn = (e.target as HTMLElement).closest<HTMLElement>('[data-orphan-path]');
        if (this.controlPolicy.orphanActions && orphanBtn) {
          e.preventDefault();
          this.showNavMenuForPath(orphanBtn.getAttribute('data-orphan-path')!, e);
        }
      }
    });

    this.attachNavDragAndDrop();

    this.elNavResizer.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) {
        return;
      }
      e.preventDefault();
      this.resizing = true;
      this.elRoot.classList.add('resizing');

      const onMove = (me: PointerEvent): void => {
        const bounds = this.elWorkspaceShell.getBoundingClientRect();
        const max = Math.max(300, Math.floor(bounds.width * 0.6));
        this.navPaneWidth = Math.max(180, Math.min(max, Math.round(me.clientX - bounds.left)));
        this.elRoot.style.setProperty('--nav-pane-width', `${this.navPaneWidth}px`);
      };

      const onUp = (): void => {
        this.resizing = false;
        this.elRoot.classList.remove('resizing');
        window.removeEventListener('pointermove', onMove);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp, { once: true });
    });

    // The outline's edge: it's on the document side of the panel, so dragging
    // toward the document widens it on either side.
    this.elOutlineResizer.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) {
        return;
      }
      e.preventDefault();
      this.resizing = true;
      this.elRoot.classList.add('resizing');
      const start = this.outlineWidth;

      const onMove = (me: PointerEvent): void => {
        const shell = this.elWorkspaceShell.getBoundingClientRect();
        const pane = this.elOutlinePane.getBoundingClientRect();
        const raw = this.outlinePosition === 'left' ? me.clientX - pane.left : pane.right - me.clientX;
        const max = Math.max(200, Math.floor(shell.width * 0.5));
        this.outlineWidth = Math.max(160, Math.min(max, Math.round(raw)));
        this.syncOutlineGeometry();
      };

      const onUp = (): void => {
        this.resizing = false;
        this.elRoot.classList.remove('resizing');
        window.removeEventListener('pointermove', onMove);
        if (this.outlineWidth !== null && this.outlineWidth !== start) {
          this.options.onOutlineWidthChanged?.(this.outlineWidth);
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp, { once: true });
    });

    this.elSplitResizer.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.layout !== 'split') {
        return;
      }
      e.preventDefault();
      this.resizing = true;
      this.elRoot.classList.add('resizing');

      const onMove = (me: PointerEvent): void => {
        const bounds = this.elPaneStack.getBoundingClientRect();
        const ratio = (me.clientX - bounds.left) / Math.max(1, bounds.width);
        this.splitRatio = Math.max(0.2, Math.min(0.8, Math.round(ratio * 10000) / 10000));
        this.elRoot.style.setProperty('--split-edit-ratio', String(this.splitRatio));
      };

      const onUp = (): void => {
        this.resizing = false;
        this.elRoot.classList.remove('resizing');
        window.removeEventListener('pointermove', onMove);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp, { once: true });
    });

    this.elTitleInput.addEventListener('input', () => {
      this.titleDraft = this.elTitleInput.value;
      const valid = this.titleDraft.trim().length > 0;
      this.elTitleValidation.hidden = valid;
      this.elTitleSaveBtn.disabled = !valid;
    });

    this.elTitleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { void this.saveTitle(); }
      if (e.key === 'Escape') { this.titleDialogOpen = false; this.render(); }
    });

    this.elTitleResetBtn.addEventListener('click', () => {
      const snapshot = this.workspace?.snapshot();
      if (snapshot) {
        this.titleDraft = snapshot.suggestedTitle;
        this.elTitleInput.value = this.titleDraft;
        const valid = this.titleDraft.trim().length > 0;
        this.elTitleValidation.hidden = valid;
        this.elTitleSaveBtn.disabled = !valid;
      }
    });

    this.elTitleDialog.querySelector<HTMLButtonElement>('[data-action="cancel-title"]')!
      .addEventListener('click', () => { this.titleDialogOpen = false; this.render(); });

    this.elTitleSaveBtn.addEventListener('click', () => { void this.saveTitle(); });
    this.elMetadataDialog.querySelector<HTMLButtonElement>('[data-action="close-metadata"]')!
      .addEventListener('click', () => {
        this.metadataDialogOpen = false;
        this.render();
      });
    this.elConversionDialog.querySelector<HTMLButtonElement>('[data-action="cancel-conversion"]')!
      .addEventListener('click', () => {
        this.conversionAction = null;
        this.render();
      });
    this.elConversionConfirmBtn.addEventListener('click', () => {
      void this.confirmMdzConversion();
    });
    this.elImageInsertDialog.querySelector<HTMLButtonElement>('[data-action="cancel-image-insert"]')!
      .addEventListener('click', () => {
        this.resolveImageInsertDialog(null);
      });
    this.elImageInsertConfirmBtn.addEventListener('click', () => {
      this.resolveImageInsertDialog(this.readImageInsertDialogDecision());
    });
    this.elImageInsertModeMarkdown.addEventListener('change', () => this.updateImageInsertOptionControls());
    this.elImageInsertModeHtml.addEventListener('change', () => this.updateImageInsertOptionControls());
    this.elImageInsertSizeModeSelect.addEventListener('change', () => {
      this.resetImageInsertSizeValue();
      this.updateImageInsertOptionControls();
    });
    this.elPackFilesDialog.querySelector<HTMLButtonElement>('[data-action="cancel-pack-files"]')!
      .addEventListener('click', () => {
        this.resolvePackFilesDialog(null);
      });
    this.elPackFilesConfirmBtn.addEventListener('click', () => {
      this.resolvePackFilesDialog(this.readPackFilesDialogDecision());
    });
    this.elCopyRenderDialog.querySelector<HTMLButtonElement>('[data-action="cancel-copy-render"]')!
      .addEventListener('click', () => {
        this.copyRenderDialogState?.abort.abort();
      });
    this.elCopyRenderDialog.querySelector<HTMLButtonElement>('[data-action="cancel-copy-ready"]')!
      .addEventListener('click', () => {
        this.copyReadyState = null;
        this.render();
      });
    this.elCopyRenderDialog.querySelector<HTMLButtonElement>('[data-action="confirm-copy-ready"]')!
      .addEventListener('click', () => {
        // Must call the actual write synchronously from this handler (no
        // awaits ahead of it) — this click is the fresh user gesture the
        // Clipboard API needs; losing it to another async hop before the
        // write starts would defeat the entire reason this button exists.
        void this.performReadyCopy();
      });
    this.elCopyRenderDialog.querySelector<HTMLButtonElement>('[data-action="dismiss-copy-render"]')!
      .addEventListener('click', () => {
        this.copyRenderDoneState = null;
        this.render();
      });

    this.elNavMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      const item = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-menu-action]');
      if (!item) {
        return;
      }
      const action = item.dataset['menuAction'] ?? '';
      if (this.contextMenuState?.kind === 'editor') {
        void this.handleEditorMenuAction(action);
      } else if (this.contextMenuState?.kind === 'preview') {
        this.handlePreviewMenuAction(action);
      } else {
        void this.handleNavMenuAction(action);
      }
    });

    // Flyout submenus open to the right and aligned with their parent by
    // default; nudge them within the viewport. Runs on hover (when the submenu
    // is already displayed, so it can be measured): flips left when it would
    // overflow the right edge, and shifts up when a tall list (e.g. the code
    // languages) would run off the bottom.
    this.elNavMenu.addEventListener('pointerover', (e) => {
      const wrap = (e.target as HTMLElement).closest<HTMLElement>('.nav-menu-submenu-wrap');
      if (!wrap) {
        return;
      }
      const submenu = wrap.querySelector<HTMLElement>('.nav-context-submenu');
      if (!submenu) {
        return;
      }
      const win = this.elRoot.ownerDocument.defaultView ?? window;
      const margin = 8;
      const rect = wrap.getBoundingClientRect();
      const width = submenu.offsetWidth || SUBMENU_ESTIMATED_WIDTH;
      wrap.classList.toggle('open-left', rect.right + width > win.innerWidth - margin);

      // Vertical: clamp the flyout's top so its full height stays on-screen.
      // `top` is relative to the parent row (CSS default is -5px).
      const naturalTop = rect.top - 5;
      const clampedTop = Math.max(
        margin,
        Math.min(naturalTop, win.innerHeight - margin - submenu.offsetHeight)
      );
      submenu.style.top = `${clampedTop - rect.top}px`;
    });

    // Chromium treats a Shift+mousedown as "extend the selection", right
    // button included, so Shift+right-click would first stretch the selection
    // from the caret to the click — and the native menu reports no misspelled
    // word (hence no suggestions) unless the selection is collapsed or just
    // the word. Cancelling that mousedown leaves the selection alone and lets
    // the browser resolve the word under the pointer itself. Capture phase so
    // it runs before CodeMirror's own handlers; focus is restored by hand
    // since the cancelled mousedown no longer moves it.
    this.elEditorHost.addEventListener('mousedown', (e) => {
      if (e.button === 2 && e.shiftKey) {
        e.preventDefault();
        this.cmEditor?.focus();
      }
    }, true);

    this.elEditorHost.addEventListener('contextmenu', (e) => {
      // Shift+right-click bypasses our own formatting menu so the host's
      // native context menu (spell-check suggestions, etc.) shows instead —
      // without this, preventDefault() below suppresses it unconditionally.
      if (e.shiftKey) {
        return;
      }
      if (!this.controlPolicy.contextMenu.editor) {
        return;
      }
      const snapshot = this.workspace?.snapshot();
      if (!snapshot || !this.cmEditor) {
        return;
      }
      const selection = this.cmEditor.state.selection.main;
      this.contextMenuState = {
        kind: 'editor',
        from: selection.from,
        to: selection.to,
        x: e.clientX,
        y: e.clientY
      };
      if (this.editorMenuItems(snapshot).length === 0) {
        this.contextMenuState = null;
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      this.render();
    });

    // Ctrl+C on a preview selection copies Formatted Text, like the menu item:
    // clean markup and plain text now (the copy event is synchronous), then,
    // when the selection has images, the same copy again with them embedded,
    // since the preview's own blob: URLs only resolve inside this view.
    doc.addEventListener('copy', (e) => {
      const selection = doc.defaultView?.getSelection();
      if (this.destroyed || !e.clipboardData || !selection || selection.isCollapsed || selection.rangeCount === 0
        || !this.elPreviewContent.contains(selection.anchorNode)
        || this.workspace?.snapshot().currentPathType !== 'markdown') {
        return;
      }
      const range = selection.getRangeAt(0);
      const all = this.previewSelectAll;
      if (all && range.startContainer === all.start && range.startOffset === all.startOffset
        && range.endContainer === all.end && range.endOffset === all.endOffset) {
        // Ctrl+A, Ctrl+C: the whole document as Formatted Text, like Copy All >
        // Formatted Text, so chunks not mounted yet are copied too. Nothing
        // goes on the clipboard synchronously: the mounted part alone would
        // be a silently partial copy.
        e.preventDefault();
        void this.copyAllWithImagesPreviewContent();
        return;
      }
      const { text, html } = this.previewSelectionContent(range);
      if (!html) {
        return;
      }
      e.preventDefault();
      e.clipboardData.setData('text/plain', text);
      e.clipboardData.setData('text/html', html);
      const copyId = (this.previewCopyId += 1);
      if (this.assetSession && /<img\b/i.test(html)) {
        void this.upgradePreviewCopyImages(copyId, html, text);
      }
    });

    this.elPreviewPane.addEventListener('contextmenu', (e) => {
      if (!this.controlPolicy.contextMenu.preview) {
        return;
      }
      // Captured now, not read live in the click handler: clicking the menu
      // button collapses the browser selection before the action runs (same
      // reason the editor menu captures its CodeMirror range up front).
      const domSelection = this.elPreviewPane.ownerDocument.defaultView?.getSelection();
      const selected = domSelection && !domSelection.isCollapsed
        && this.elPreviewContent.contains(domSelection.anchorNode);
      const { text, html } = selected && domSelection.rangeCount > 0
        ? this.previewSelectionContent(domSelection.getRangeAt(0))
        : { text: '', html: '' };
      this.contextMenuState = { kind: 'preview', text, html, x: e.clientX, y: e.clientY };
      if (this.previewMenuItems().length === 0) {
        this.contextMenuState = null;
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      this.render();
    });

    this.elNameInput.addEventListener('input', () => {
      if (!this.nameDialogState) {
        return;
      }
      this.nameDialogState.value = this.elNameInput.value;
      this.nameDialogState.error = this.validateNameDialog(this.nameDialogState);
      this.elNameValidation.hidden = !this.nameDialogState.error;
      this.elNameValidation.textContent = this.nameDialogState.error;
      this.elNameConfirmBtn.disabled = Boolean(this.nameDialogState.error);
    });
    this.elNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        void this.confirmNameDialog();
      }
    });
    this.elNameDialog.querySelector<HTMLButtonElement>('[data-action="cancel-name"]')!
      .addEventListener('click', () => {
        this.nameDialogState = null;
        this.render();
      });
    this.elNameConfirmBtn.addEventListener('click', () => {
      void this.confirmNameDialog();
    });

    this.elConfirmDialog.querySelector<HTMLButtonElement>('[data-action="cancel-confirm"]')!
      .addEventListener('click', () => this.answerConfirm(false));
    this.elConfirmDialogOk.addEventListener('click', () => this.answerConfirm(true));

    this.elDeleteDialog.querySelector<HTMLButtonElement>('[data-action="cancel-delete"]')!
      .addEventListener('click', () => {
        this.deleteDialogState = null;
        this.render();
      });
    this.elDeleteConfirmBtn.addEventListener('click', () => {
      const path = this.deleteDialogState?.path;
      this.deleteDialogState = null;
      this.render();
      if (path) {
        void this.deleteFile(path);
      }
    });

    this.elAddFilesInput.addEventListener('change', () => {
      const files = Array.from(this.elAddFilesInput.files ?? []);
      const dir = this.pendingAddFilesDir;
      this.elAddFilesInput.value = '';
      this.pendingAddFilesDir = null;
      if (files.length > 0 && dir !== null) {
        void this.addDroppedFiles(dir, files);
      }
    });

    this.elReplaceInput.addEventListener('change', () => {
      const file = this.elReplaceInput.files?.[0];
      const path = this.pendingReplacePath;
      this.elReplaceInput.value = '';
      this.pendingReplacePath = null;
      if (file && path) {
        void this.replaceFileFromPicker(path, file);
      }
    });

    const markPreviewGesture = () => {
      this.lastPreviewGestureTime = performance.now();
      this.releaseAnchorPin();
    };
    this.elPreviewPane.addEventListener('wheel', markPreviewGesture, { passive: true });
    this.elPreviewPane.addEventListener('touchstart', markPreviewGesture, { passive: true });
    this.elPreviewPane.addEventListener('mousedown', markPreviewGesture);
    this.elPreviewPane.addEventListener('keydown', markPreviewGesture);
    this.elPreviewPane.addEventListener('scroll', () => this.syncScrollFromPreview());
    // Gives the pane logical focus on click so a subsequent Ctrl/Cmd+A (below)
    // can be scoped to it. tabindex="-1" keeps it out of Tab order; this is
    // the only way it becomes focused.
    this.elPreviewPane.addEventListener('mousedown', () => {
      this.elPreviewPane.focus({ preventScroll: true });
    });
    this.elPreviewPane.addEventListener('click', (event) => {
      // The event's path, not its target: clicks inside an inline SVG's shadow root are
      // retargeted to the host, and SVG links are SVGAElements, not HTMLAnchorElements.
      const link = event.composedPath().find((node): node is HTMLAnchorElement =>
        (node as Node).nodeType === 1 && (node as Element).localName === 'a' && (node as Element).hasAttribute('href')) ?? null;
      const snapshot = this.workspace?.snapshot();
      if (!link || !snapshot) {
        return;
      }
      const href = link.getAttribute('href') ?? '';
      const parsed = parseMdzipLink(href, snapshot.currentPath, snapshot.content.paths);
      if (this.options.onLinkActivated && this.dispatchLinkActivated(event, link, href, parsed, snapshot)) {
        return;
      }
      if (href.startsWith('#')) {
        event.preventDefault();
        void this.scrollPreviewToAnchor(href.slice(1));
        return;
      }
      // A link to a video the preview has a player for plays it there, from
      // the link's time when it has one (`reel.mp4#t=83`, `#t=1:23`).
      // (Link targets resolve to Markdown documents only; a video is an asset.)
      // A video outside the archive (`../reel.mp4`) plays once the reader has
      // allowed it; until then the link scrolls to its player, which names
      // the file. Checked first: archive paths stop at the root, so the same
      // link could otherwise match an archive file of that name.
      const isVideoLink = parsed.kind === 'relative' && isMdzipVideoPath(href);
      const outsideVideoPath = isVideoLink ? mdzipOutsideArchivePath(href, snapshot.currentPath) : null;
      const videoPath = isVideoLink && !outsideVideoPath
        ? this.assetSession?.assetPath(href, snapshot.currentPath)
        : undefined;
      if (outsideVideoPath
        ? seekPreviewVideo(this.elPreviewContent, outsideVideoPath, parseMdzipMediaTime(href), { outside: true })
        : videoPath && seekPreviewVideo(this.elPreviewContent, videoPath, parseMdzipMediaTime(href))) {
        event.preventDefault();
        return;
      }
      if (parsed.targetPath) {
        event.preventDefault();
        const hashIndex = href.indexOf('#');
        const fragment = hashIndex >= 0 ? href.slice(hashIndex + 1) : '';
        void this.openPathAndScrollToAnchor(parsed.targetPath, fragment);
        return;
      }
      // Another file in the archive (a picture, a PDF): open it, as a click in
      // the contents pane does, so a linked picture shows at full size. Left to
      // the browser, the link would resolve against the page hosting the
      // editor, not the archive.
      let entry: { path: string } | null = null;
      try {
        entry = resolveMdzipArchiveLinkEntry(href, snapshot.currentPath, snapshot.content.paths);
      } catch {
        // Malformed percent-encoding: not a file in the archive.
      }
      if (entry) {
        event.preventDefault();
        void this.openPathOnly(entry.path);
        return;
      }
      if (this.options.onUnresolvedLinkClick && isMdzipWorkspaceRelativeLink(href)) {
        event.preventDefault();
        this.options.onUnresolvedLinkClick(href, snapshot);
      }
    });

    this.elRoot.addEventListener('pointerover', (event) => this.handleTooltipPointer(event));
    this.elRoot.addEventListener('pointerout', (event) => {
      const from = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-tooltip]');
      const to = (event.relatedTarget as HTMLElement | null)?.closest<HTMLElement>('[data-tooltip]');
      if (from && from !== to) {
        this.hideTooltip();
      }
    });
    this.elRoot.addEventListener('pointerleave', () => this.hideTooltip());
    this.elRoot.addEventListener('focusin', (event) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-tooltip]');
      if (target) {
        this.showTooltipForElement(target);
      }
    });
    this.elRoot.addEventListener('focusout', () => this.hideTooltip());
    this.elRoot.addEventListener('pointerdown', () => this.hideTooltip());
    this.elRoot.addEventListener('scroll', () => this.hideTooltip(), true);
    window.addEventListener('blur', () => this.hideTooltip());
  }

  private prepareTooltips(): void {
    this.elRoot.querySelectorAll<HTMLElement>('[title]').forEach((element) => {
      const title = element.getAttribute('title');
      if (!title) {
        return;
      }
      if (!element.dataset['tooltip']) {
        element.dataset['tooltip'] = title;
      }
      element.removeAttribute('title');
    });
  }

  private async openPathAndScrollToAnchor(path: string, fragment: string): Promise<void> {
    const generationBefore = this.previewGeneration;
    this.pendingAnchorFragment = fragment || null;
    await this.openPathOnly(path);
    // No new render started (already on that document, or the open failed):
    // nothing will call firePreviewRendered, so apply the anchor now.
    if (this.pendingAnchorFragment !== null && this.previewGeneration === generationBefore) {
      const pending = this.pendingAnchorFragment;
      this.pendingAnchorFragment = null;
      await this.scrollPreviewToAnchor(pending);
    }
  }

  /** Returns true when the host prevented the click, ending all further handling. */
  private dispatchLinkActivated(
    domEvent: MouseEvent,
    link: Element,
    href: string,
    parsed: MdzipParsedLink,
    snapshot: MdzipWorkspaceSnapshot
  ): boolean {
    let prevented = false;
    const event: MdzipLinkActivatedEvent = {
      href,
      text: (link.textContent ?? '').trim(),
      kind: parsed.kind,
      isExternal: parsed.kind === 'external',
      isAnchor: parsed.kind === 'anchor',
      path: parsed.path,
      anchor: parsed.anchor,
      sourcePath: snapshot.currentPath,
      targetPath: parsed.targetPath,
      ctrlKey: domEvent.ctrlKey,
      metaKey: domEvent.metaKey,
      shiftKey: domEvent.shiftKey,
      altKey: domEvent.altKey,
      domEvent,
      snapshot,
      preventDefault: () => {
        prevented = true;
      },
      get defaultPrevented() {
        return prevented;
      }
    };
    try {
      this.options.onLinkActivated?.(event);
    } catch (error) {
      this.options.onFailed?.(error);
    }
    if (prevented) {
      domEvent.preventDefault();
    }
    return prevented;
  }

  /**
   * Scrolls the preview to a heading or an explicit `id`/`name` anchor.
   * Accepts the fragment with or without its leading `#` and matches it the
   * way a clicked `#fragment` link does: case-insensitive, percent-decoded,
   * against both bare and `user-content-`-prefixed heading ids.
   *
   * Safe to call at any point — straight after `open()`/`openWorkspace()`,
   * or from `onPreviewRendered`: it waits for the current document's
   * preview to mount, and under progressive rendering mounts the chunks up
   * to the target first. Resolves `true` when it scrolled to a matching
   * anchor (`''` and `'top'` scroll to the top and resolve `true`), and
   * `false` when nothing matches, an entry renderer owns the pane, or the
   * view is destroyed first.
   *
   * `{ smooth: true }` glides there instead of jumping, as an outline click
   * does; it jumps anyway when the user asked for reduced motion.
   */
  public async scrollToAnchor(anchor: string, options: MdzipScrollToAnchorOptions = {}): Promise<boolean> {
    const fragment = anchor.startsWith('#') ? anchor.slice(1) : anchor;
    // onPreviewRendered runs inside the first chunk batch's completion,
    // before the lazy-continuation sentinel is armed — same race as
    // flushPendingAnchorSoon, so a call from it (or one that had to wait for
    // the mount) is deferred a frame.
    let deferFrame = this.firingPreviewRendered;
    while (!this.destroyed && this.previewMountedGeneration !== this.previewGeneration) {
      deferFrame = true;
      await new Promise<void>((resolve) => this.previewMountWaiters.push(resolve));
    }
    if (this.destroyed) {
      return false;
    }
    if (deferFrame) {
      const generation = this.previewGeneration;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (this.destroyed) {
        return false;
      }
      if (generation !== this.previewGeneration) {
        return this.scrollToAnchor(anchor, options);
      }
    }
    if (this.entryState) {
      return false;
    }
    const found = await this.scrollPreviewToAnchor(fragment, options.smooth === true && !this.prefersReducedMotion());
    return found || !fragment || fragment.toLowerCase() === 'top';
  }

  /** Whether the outline panel is switched on (it shows while a Markdown preview is visible). */
  public get isOutlineVisible(): boolean {
    return this.outlineVisible;
  }

  /** Whether spaces and tabs are shown in the source editor. */
  public get isWhitespaceVisible(): boolean {
    return this.whitespaceVisible;
  }

  /** Shows or hides spaces and tabs in the source editor, as the ¶ toolbar button does (without calling `onWhitespaceVisibilityChanged`). */
  public setWhitespaceVisible(visible: boolean): void {
    if (this.whitespaceVisible === visible) {
      return;
    }
    this.whitespaceVisible = visible;
    this.cmEditor?.dispatch({
      effects: this.whitespaceCompartment.reconfigure(visible ? highlightWhitespace() : [])
    });
    this.render();
  }

  /** Shows or hides the outline panel, as its toolbar button does (without calling `onOutlineVisibilityChanged`). */
  public setOutlineVisible(visible: boolean): void {
    if (this.outlineVisible === visible) {
      return;
    }
    this.outlineVisible = visible;
    this.render();
  }

  /** Which side of the document the outline panel is on. */
  public get outlineSide(): MdzipOutlinePosition {
    return this.outlinePosition;
  }

  /** Puts the outline panel on the left or the right of the document (without calling `onOutlinePositionChanged`). */
  public setOutlinePosition(position: MdzipOutlinePosition): void {
    this.outlinePosition = position === 'left' ? 'left' : 'right';
    this.syncOutlineGeometry();
    this.syncOutlineButton();
  }

  private setOutlineSideFromButton(position: MdzipOutlinePosition): void {
    if (this.outlinePosition === position) {
      return;
    }
    this.setOutlinePosition(position);
    this.options.onOutlinePositionChanged?.(position);
  }

  /**
   * Runs `change` (which shows, hides or moves the outline panel) with
   * movement instead of a jump: the panel slides out toward its side and
   * fades, the document glides to where it now sits, and the panel slides in
   * on its new side. The layout changes once, in the middle, so a long
   * document isn't laid out again on every frame. Instant when the system
   * asks for reduced motion, or where elements can't animate.
   */
  private canAnimateOutline(): boolean {
    return typeof this.elOutlinePane.animate === 'function' && !this.prefersReducedMotion();
  }

  private async animateOutlineChange(change: () => void): Promise<void> {
    const pane = this.elOutlinePane;
    const stack = this.elPaneStack;
    if (!this.canAnimateOutline()) {
      change();
      return;
    }
    const away = (): number => (this.outlinePosition === 'left' ? -16 : 16);
    // The slide-out holds its last frame until the change is made, so the
    // panel can't flash back in between.
    let out: Animation | null = null;
    if (!pane.hidden) {
      out = pane.animate(
        [{ opacity: 1, transform: 'translateX(0)' }, { opacity: 0, transform: `translateX(${away()}px)` }],
        { duration: 120, easing: 'ease-in', fill: 'forwards' }
      );
      await out.finished;
    }
    const before = stack.getBoundingClientRect().left;
    change();
    const dx = before - stack.getBoundingClientRect().left;
    const moves: Promise<unknown>[] = [];
    if (Math.abs(dx) >= 1) {
      moves.push(stack.animate(
        [{ transform: `translateX(${dx}px)` }, { transform: 'translateX(0)' }],
        { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
      ).finished);
    }
    if (!pane.hidden) {
      moves.push(pane.animate(
        [{ opacity: 0, transform: `translateX(${away()}px)` }, { opacity: 1, transform: 'translateX(0)' }],
        { duration: 200, delay: 40, easing: 'ease-out', fill: 'backwards' }
      ).finished);
    }
    out?.cancel();
    await Promise.all(moves);
  }

  // The button cycles off, left, right; its icon shows where the panel is, and
  // its tooltip says what a click does next.
  private syncOutlineButton(): void {
    const state = !this.outlineVisible ? 'off' : this.outlinePosition;
    if (this.elOutlineBtn.dataset['outlineState'] !== state) {
      this.elOutlineBtn.dataset['outlineState'] = state;
      this.elOutlineBtn.innerHTML = state === 'off' ? OUTLINE_ICON_HTML : state === 'left' ? OUTLINE_LEFT_ICON_HTML : OUTLINE_RIGHT_ICON_HTML;
    }
    const next = !this.outlineVisible ? 'show on the left' : this.outlinePosition === 'left' ? 'move to the right' : 'hide';
    this.elOutlineBtn.classList.toggle('active', this.outlineVisible);
    this.elOutlineBtn.setAttribute('aria-pressed', String(this.outlineVisible));
    setTooltip(this.elOutlineBtn, `Outline: ${next}`);
  }

  /** The outline panel's width in pixels, as last set or dragged; null while the style sheet's width applies. */
  public get outlinePaneWidth(): number | null {
    return this.outlineWidth;
  }

  private syncOutlineGeometry(): void {
    this.elRoot.classList.toggle('outline-left', this.outlinePosition === 'left');
    if (this.outlineWidth === null) {
      this.elRoot.style.removeProperty('--mdzip-outline-pane-width');
    } else {
      this.elRoot.style.setProperty('--mdzip-outline-pane-width', `${this.outlineWidth}px`);
    }
  }

  private syncOutlinePane(show: boolean): void {
    this.elRoot.classList.toggle('outline-pane-visible', show);
    this.syncOutlineGeometry();
    if (!show) {
      this.elOutlinePane.hidden = true;
      this.outline?.destroy();
      this.outline = null;
      return;
    }
    if (!this.outline) {
      // The outline hides its container while the document has no headings.
      this.outline = createMdzipHeadingOutline({
        content: this.elPreviewContent,
        container: this.elOutlinePane,
        scrollContainer: this.elPreviewPane,
        label: this.outlineOptions.label ?? 'Outline',
        collapse: this.outlineOptions.collapse,
        offset: 64,
        headings: () => this.outlineHeadings(),
        findElement: (heading) => this.findOutlineElement(heading),
        onNavigate: (heading, event) => {
          event.preventDefault();
          void this.scrollToAnchor(heading.id, { smooth: true });
        }
      });
      this.outlineGeneration = this.previewMountedGeneration;
    } else if (this.outlineGeneration !== this.previewMountedGeneration) {
      this.refreshOutline();
    }
  }

  /** Rebuilds the outline after the preview renders a new version of the document. */
  private refreshOutline(): void {
    if (!this.outline) {
      return;
    }
    this.outlineGeneration = this.previewMountedGeneration;
    this.outline.refresh();
  }

  /**
   * The document's headings for the outline, ids without the
   * `user-content-` prefix. Under progressive rendering they come from the
   * chunks' tokens, so headings in chunks that aren't mounted yet are listed
   * too (without an element until they mount).
   */
  private outlineHeadings(): MdzipOutlineHeading[] {
    if (this.entryState) {
      return [];
    }
    const levels = new Set(this.outlineOptions.levels ?? [1, 2, 3]);
    const state = this.chunkedRenderState;
    if (state && state.generation === this.previewGeneration) {
      return state.records
        .flatMap((record) => collectMdzipHeadings(record.tokens))
        .filter((heading) => levels.has(heading.level))
        .map((heading) => ({ ...heading, element: null }));
    }
    const headings: MdzipOutlineHeading[] = [];
    for (const element of Array.from(this.elPreviewContent.querySelectorAll<HTMLElement>('h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]'))) {
      const level = Number(element.tagName[1]);
      // Only the document's own headings: not the footnotes section's label, say.
      if (!levels.has(level) || !element.id.startsWith(MDZIP_HEADING_ID_PREFIX)) continue;
      const text = textWithMath(element).replace(/\s+/g, ' ').trim();
      if (text) {
        headings.push({ id: element.id.slice(MDZIP_HEADING_ID_PREFIX.length), text, level, element });
      }
    }
    return headings;
  }

  private findOutlineElement(heading: MdzipOutlineHeading): HTMLElement | null {
    const id = MDZIP_HEADING_ID_PREFIX + heading.id;
    for (const element of Array.from(this.elPreviewContent.querySelectorAll<HTMLElement>('h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]'))) {
      if (element.id === id) return element;
    }
    return null;
  }

  /**
   * The anchors {@link scrollToAnchor} can reach in the current preview, in
   * document order: every heading id (without the `user-content-` prefix),
   * including headings in chunks progressive rendering hasn't mounted yet,
   * plus explicit `id`/`name` anchors on links in the mounted preview.
   * Empty before the preview first mounts.
   */
  public getAvailableAnchors(): string[] {
    if (this.entryState) {
      return [];
    }
    const anchors: string[] = [];
    const seen = new Set<string>();
    const add = (value: string | null) => {
      if (!value) return;
      const bare = value.startsWith(MDZIP_HEADING_ID_PREFIX) ? value.slice(MDZIP_HEADING_ID_PREFIX.length) : value;
      if (bare && !seen.has(bare)) {
        seen.add(bare);
        anchors.push(bare);
      }
    };
    const fromDom = (root: Element) => {
      for (const element of Array.from(root.querySelectorAll('h1[id],h2[id],h3[id],h4[id],h5[id],h6[id],a[id],a[name]'))) {
        add(element.getAttribute('id'));
        add(element.getAttribute('name'));
      }
    };
    const state = this.chunkedRenderState;
    if (state && state.generation === this.previewGeneration) {
      // Walk records in order so unmounted chunks' headings land in place.
      state.records.forEach((record) => {
        if (record.root) {
          fromDom(record.root);
        } else {
          collectMdzipHeadingIds(record.tokens).forEach(add);
        }
      });
    } else {
      fromDom(this.elPreviewContent);
    }
    return anchors;
  }

  // Deferred a frame: firePreviewRendered runs inside the first chunk batch's
  // completion callback, before the lazy-continuation sentinel for the rest is
  // armed. Scrolling then (which may need to drain those chunks) would race it.
  private flushPendingAnchorSoon(): void {
    if (this.pendingAnchorFragment === null) {
      return;
    }
    const generation = this.previewGeneration;
    requestAnimationFrame(() => {
      if (generation !== this.previewGeneration || this.pendingAnchorFragment === null) {
        return;
      }
      const pending = this.pendingAnchorFragment;
      this.pendingAnchorFragment = null;
      void this.scrollPreviewToAnchor(pending);
    });
  }

  private findPreviewAnchor(fragment: string): HTMLElement | null {
    const wanted = new Set([fragment, MDZIP_HEADING_ID_PREFIX + fragment]);
    const wantedLower = new Set([...wanted].map((value) => value.toLowerCase()));
    let caseInsensitiveMatch: HTMLElement | null = null;
    for (const element of Array.from(this.elPreviewContent.querySelectorAll<HTMLElement>('[id],[name]'))) {
      for (const value of [element.getAttribute('id'), element.getAttribute('name')]) {
        if (!value) continue;
        if (wanted.has(value)) return element;
        if (!caseInsensitiveMatch && wantedLower.has(value.toLowerCase())) caseInsensitiveMatch = element;
      }
    }
    return caseInsensitiveMatch;
  }

  private recordMayContainAnchor(record: MdzipChunkRecord, fragment: string): boolean {
    const lower = fragment.toLowerCase();
    if (collectMdzipHeadingIds(record.tokens).some((id) => id.toLowerCase() === lower)) {
      return true;
    }
    // The footnotes section (#58) renders footnote-<label> targets.
    if (lower.startsWith('footnote-') && record.tokens.some((token) => token.type === 'footnotes')) {
      return true;
    }
    // An explicit <a id="x"> / <a name="x"> anchor written in the source.
    const escaped = fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:id|name)\\s*=\\s*["']${escaped}["']`, 'i').test(record.key);
  }

  /**
   * Scrolls the preview to the heading (or explicit id/name anchor) a
   * `#fragment` link names. Under progressive rendering the target may sit in
   * a chunk that hasn't been mounted yet, so this mounts everything up to and
   * including that chunk first. Returns whether an anchor was found.
   */
  private prefersReducedMotion(): boolean {
    try {
      return this.elRoot.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    } catch {
      return false;
    }
  }

  private async scrollPreviewToAnchor(rawFragment: string, smooth = false): Promise<boolean> {
    let fragment = rawFragment;
    try {
      fragment = decodeURIComponent(rawFragment);
    } catch {
      // Malformed escape — use it as written.
    }
    let target = fragment ? this.findPreviewAnchor(fragment) : null;

    const pending = this.chunkedRenderState;
    if (!target && fragment && pending && pending.cursor < pending.records.length) {
      const index = pending.records.findIndex(
        (record, i) => i >= pending.cursor && this.recordMayContainAnchor(record, fragment)
      );
      if (index >= 0) {
        await this.drainRemainingChunks(pending, () => {}, new AbortController().signal, index);
        const remaining = this.chunkedRenderState;
        if (remaining && remaining.generation === pending.generation && !remaining.sentinelHandle
          && remaining.cursor < remaining.records.length) {
          this.armChunkSentinel(remaining.records, remaining.cursor, remaining.context, remaining.generation, remaining.animateImageHydration);
        }
        target = this.findPreviewAnchor(fragment);
      }
    }

    const pane = this.elPreviewPane;
    if (!target) {
      // `#` and `#top` mean the top of the document, as in a browser.
      if (!fragment || fragment.toLowerCase() === 'top') {
        this.releaseAnchorPin();
        if (smooth) {
          this.glidePreviewTo(() => 0);
        } else {
          pane.scrollTop = 0;
        }
      }
      return false;
    }
    // Pin first: pinning releases any earlier pin, and with it a glide.
    this.pinPreviewAnchor(target);
    if (smooth) {
      this.glidePreviewTo(() => this.paneTopOf(target));
    } else {
      this.scrollPaneToElement(target);
    }
    return true;
  }

  // The pane's scrollTop that puts `target` at the top, less its
  // scroll-margin-top (preview headings have one), so a heading gone to stops
  // a little below the top, as scrollIntoView() would leave it.
  private paneTopOf(target: Element): number {
    const pane = this.elPreviewPane;
    const style = target.ownerDocument.defaultView?.getComputedStyle(target);
    const margin = Number.parseFloat(style?.scrollMarginTop ?? '') || 0;
    return Math.max(0, pane.scrollTop + target.getBoundingClientRect().top - pane.getBoundingClientRect().top - margin);
  }

  private scrollPaneToElement(target: Element): void {
    this.elPreviewPane.scrollTop = this.paneTopOf(target);
    this.syncScrollFromPreview(true);
  }

  /**
   * Scrolls the preview to `targetTop()` over a few hundred milliseconds.
   * The target is measured again every frame, so images loading above it
   * while it moves bend the path instead of restarting it (the browser's
   * own smooth scroll restarts on every change and stutters). A wheel,
   * touch or click in the pane stops it, as it releases the anchor pin.
   */
  private glidePreviewTo(targetTop: () => number): void {
    this.cancelPreviewGlide();
    const pane = this.elPreviewPane;
    const start = pane.scrollTop;
    const distance = Math.abs(targetTop() - start);
    if (distance < 2) {
      pane.scrollTop = targetTop();
      this.syncScrollFromPreview(true);
      return;
    }
    // Longer for longer trips, within limits that still feel quick.
    const duration = Math.min(700, 250 + distance * 0.12);
    const startTime = performance.now();
    // performance.now(), not the frame's timestamp: the two can count from
    // different origins (another window's requestAnimationFrame, jsdom).
    const step = () => {
      const now = performance.now();
      if (this.destroyed) {
        this.previewGlide = null;
        return;
      }
      const t = Math.min(1, Math.max(0, (now - startTime) / duration));
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      pane.scrollTop = start + (targetTop() - start) * eased;
      // In Split, the source follows along.
      this.syncScrollFromPreview(true);
      this.previewGlide = t < 1 ? requestAnimationFrame(step) : null;
    };
    this.previewGlide = requestAnimationFrame(step);
  }

  private cancelPreviewGlide(): void {
    if (this.previewGlide !== null) {
      cancelAnimationFrame(this.previewGlide);
      this.previewGlide = null;
    }
  }

  /** See `anchorPin`. */
  private pinPreviewAnchor(target: HTMLElement): void {
    this.releaseAnchorPin();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const generation = this.previewGeneration;
    const observer = new ResizeObserver(() => {
      if (generation !== this.previewGeneration || !target.isConnected) {
        this.releaseAnchorPin();
        return;
      }
      if (this.previewGlide === null) {
        // While gliding, each frame measures the target again anyway.
        this.scrollPaneToElement(target);
      }
    });
    observer.observe(this.elPreviewContent);
    this.anchorPin = observer;
  }

  private releaseAnchorPin(): void {
    this.cancelPreviewGlide();
    this.anchorPin?.disconnect();
    this.anchorPin = null;
  }

  /**
   * Opens another file of the current workspace, as clicking it in the file
   * tree does, optionally landing on a heading or anchor in it (#53). Paths
   * match the archive exactly (case-sensitive after NFC normalization).
   *
   * Resolves `true` once the file is shown and, when `anchor` is given, the
   * preview has scrolled to it — with the same pinning as {@link scrollToAnchor}
   * while images above it load. Resolves `false` for a path that isn't in the
   * workspace (the current file stays open) or an anchor that isn't found
   * (the file stays open at its top).
   */
  public async openPath(path: string, options: MdzipOpenPathOptions = {}): Promise<boolean> {
    if (!(await this.openPathOnly(path))) {
      return false;
    }
    return options.anchor === undefined ? true : this.scrollToAnchor(options.anchor);
  }

  /**
   * Changes the file name shown in the title bar and used to save, without
   * reopening the workspace or changing the selected file, e.g. after Save As
   * (#51). Returns false, changing nothing, when no workspace is open or the
   * new name implies a different format (`.md` vs `.mdz`): that needs a reopen.
   */
  public setFileName(fileName: string): boolean {
    const snapshot = this.workspace?.snapshot();
    if (!this.workspace || !snapshot) {
      return false;
    }
    const lower = fileName.toLowerCase();
    const impliedFormat = /\.(?:md|markdown|mdown|mkd)$/.test(lower)
      ? 'markdown'
      : lower.endsWith('.mdz') ? 'mdz' : snapshot.sourceFormat;
    if (impliedFormat !== snapshot.sourceFormat) {
      return false;
    }
    if (this.workspace.setFileName(fileName)) {
      this.render();
    }
    return true;
  }

  /** The archive path of the file currently shown, or null before a workspace opens. */
  public getCurrentPath(): string | null {
    return this.workspace?.snapshot().currentPath ?? null;
  }

  private async openPathOnly(path: string): Promise<boolean> {
    if (!this.workspace) {
      return false;
    }
    try {
      const opened = await this.workspace.openPath(path);
      if (opened) {
        this.layout = this.validLayoutForSnapshot(this.layout, this.workspace.snapshot());
        this.render();
      }
      return opened;
    } catch (error) {
      this.options.onFailed?.(error);
      return false;
    }
  }

  private handleTooltipPointer(event: PointerEvent): void {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-tooltip]');
    if (!target || target.closest('[hidden]')) {
      this.hideTooltip();
      return;
    }
    this.scheduleTooltipForElement(target);
  }

  private showTooltipForElement(element: HTMLElement): void {
    this.scheduleTooltipForElement(element, 0);
  }

  private scheduleTooltipForElement(element: HTMLElement, delay = 350): void {
    if (this.tooltipShowTimer) {
      clearTimeout(this.tooltipShowTimer);
    }
    if (this.tooltipHideTimer) {
      clearTimeout(this.tooltipHideTimer);
      this.tooltipHideTimer = null;
    }
    this.tooltipShowTimer = setTimeout(() => {
      this.tooltipShowTimer = null;
      if (!element.isConnected || element.closest('[hidden]')) {
        return;
      }
      this.showTooltipForElementNow(element);
    }, delay);
  }

  private showTooltipForElementNow(element: HTMLElement): void {
    const rect = element.getBoundingClientRect();
    // A menu item's tip goes beside it, so it doesn't cover the items above:
    // context menus and the toolbar's dropdowns (color scheme, page width).
    const placement = element.closest('.nav-context-menu, .theme-popover, .toolbar-popover') ? 'side' : 'above';
    this.showTooltip(element.dataset['tooltip'] ?? '', rect.left + rect.width / 2, rect.top, placement, rect);
  }

  /**
   * Shows the tooltip centered above (anchorX, anchorY), or, with `side`
   * placement, beside `anchorRect` (to its right, or its left when there's no
   * room), vertically centered on it.
   */
  private showTooltip(
    text: string,
    anchorX: number,
    anchorY: number,
    placement: 'above' | 'side' = 'above',
    anchorRect?: DOMRect
  ): void {
    if (!text) {
      this.hideTooltip();
      return;
    }
    if (this.tooltipHideTimer) {
      clearTimeout(this.tooltipHideTimer);
      this.tooltipHideTimer = null;
    }
    const viewportPadding = 8;
    const offset = 8;
    this.elTooltip.textContent = text;
    this.elTooltip.hidden = false;
    // Measured at the origin, so its previous position doesn't make it wrap early.
    this.elTooltip.style.left = '0px';
    this.elTooltip.style.top = '0px';

    const rect = this.elTooltip.getBoundingClientRect();
    let x: number;
    let y: number;
    if (placement === 'side' && anchorRect) {
      const right = anchorRect.right + offset;
      x = right + rect.width <= window.innerWidth - viewportPadding
        ? right
        : Math.max(viewportPadding, anchorRect.left - offset - rect.width);
      y = Math.max(viewportPadding, Math.min(anchorRect.top + (anchorRect.height - rect.height) / 2,
        window.innerHeight - rect.height - viewportPadding));
    } else {
      x = Math.max(viewportPadding, Math.min(anchorX - rect.width / 2, window.innerWidth - rect.width - viewportPadding));
      y = Math.max(viewportPadding, anchorY - rect.height - offset);
    }

    this.tooltipState = { text, x, y };
    this.elTooltip.style.left = `${Math.round(x)}px`;
    this.elTooltip.style.top = `${Math.round(y)}px`;
  }

  private hideTooltip(): void {
    if (this.tooltipShowTimer) {
      clearTimeout(this.tooltipShowTimer);
      this.tooltipShowTimer = null;
    }
    if (this.tooltipHideTimer) {
      clearTimeout(this.tooltipHideTimer);
    }
    this.tooltipHideTimer = setTimeout(() => {
      this.tooltipState = null;
      this.elTooltip.hidden = true;
      this.elTooltip.textContent = '';
      this.tooltipHideTimer = null;
    }, 40);
  }

  /** Briefly shows a status message (e.g. "Text copied to clipboard") near the bottom of the view, auto-hiding after a couple of seconds. */
  private showCopyToast(message: string): void {
    if (this.copyToastHideTimer) {
      clearTimeout(this.copyToastHideTimer);
    }
    this.elCopyToast.textContent = message;
    this.elCopyToast.hidden = false;
    this.copyToastHideTimer = setTimeout(() => {
      this.elCopyToast.hidden = true;
      this.copyToastHideTimer = null;
    }, 2000);
  }

  private async save(): Promise<void> {
    try {
      const workspace = this.workspace;
      if (!workspace) {
        return;
      }
      const saved = await workspace.flush();
      const bytes = new Uint8Array(await saved.bytes.arrayBuffer());
      const snapshot = workspace.snapshot();

      if (this.options.onSaved) {
        this.options.onSaved(bytes, snapshot);
      } else {
        this.downloadSavedBlob(saved.bytes, snapshot.fileName);
        workspace.markPersisted();
      }
      this.render();
    } catch (error) {
      if (error instanceof MdzipManifestInvalidError) {
        await this.showManifestProblems(error.validity);
      }
      this.options.onFailed?.(error);
    }
  }

  // Saving is blocked by an invalid manifest: show it, with its problems,
  // wherever the user is, so they can see what to fix.
  private async showManifestProblems(validity: MdzipJsonValidity): Promise<void> {
    const snapshot = this.workspace?.snapshot();
    if (snapshot && !isMdzipRootManifestPath(snapshot.currentPath)) {
      await this.openPath('manifest.json');
    }
    this.setJsonValidity(validity, 'manifest.json');
    if (this.layout !== 'source' && this.manifestForm) {
      // The form shows each problem under its field.
      this.manifestForm.flash();
      return;
    }
    this.elJsonStatus.classList.remove('flash');
    void this.elJsonStatus.offsetWidth;
    this.elJsonStatus.classList.add('flash');
  }

  /**
   * Re-indents the open JSON file (2 spaces), changing only whitespace, as
   * the toolbar's Format JSON button and Shift+Alt+F do. One undo step.
   * Returns `false` when no JSON file is open in an editable editor or its
   * text isn't valid JSON.
   */
  public formatJson(): boolean {
    const editor = this.cmEditor;
    const snapshot = this.workspace?.snapshot();
    if (!editor || !snapshot || snapshot.mode === 'read-only' || !isMdzipJsonPath(snapshot.currentPath)) {
      return false;
    }
    const text = editor.state.doc.toString();
    const formatted = formatMdzipJsonText(text);
    if (formatted === null) {
      return false;
    }
    if (formatted !== text) {
      // Replace only what differs, so the cursor keeps its place where it can.
      let start = 0;
      while (start < text.length && start < formatted.length && text[start] === formatted[start]) start += 1;
      let end = 0;
      while (end < text.length - start && end < formatted.length - start
        && text[text.length - 1 - end] === formatted[formatted.length - 1 - end]) end += 1;
      editor.dispatch({
        changes: { from: start, to: text.length - end, insert: formatted.slice(start, formatted.length - end) },
        userEvent: 'input.format',
        scrollIntoView: true
      });
    }
    return true;
  }

  /**
   * The problems of the edited `manifest.json` that block saving, or `null`
   * when the archive can be saved.
   */
  public getManifestValidity(): MdzipJsonValidity | null {
    return this.workspace?.manifestValidity() ?? null;
  }

  // JSON files get JSON highlighting and live validation; everything else
  // keeps the Markdown language, as before.
  private syncEditorLanguage(snapshot: MdzipWorkspaceSnapshot): void {
    const isJson = (snapshot.currentPathType === 'text' || snapshot.currentPathType === 'markdown')
      && isMdzipJsonPath(snapshot.currentPath);
    const language = isJson ? 'json' : 'markdown';
    if (language !== this.cmLanguage && this.cmEditor) {
      this.cmLanguage = language;
      this.cmEditor.dispatch({
        effects: this.languageCompartment.reconfigure(isJson
          // No spellcheck in JSON: keys like "someNewProp" aren't words.
          ? [
            json(),
            syntaxHighlighting(mdzipJsonHighlight),
            this.jsonLinter(),
            bracketMatching(),
            closeBrackets(),
            foldGutter(),
            Prec.high(keymap.of([
              ...closeBracketsKeymap,
              ...foldKeymap,
              { key: 'Shift-Alt-f', run: () => this.formatJson() }
            ])),
            Prec.highest(EditorView.contentAttributes.of({ spellcheck: 'false' }))
          ]
          : markdown())
      });
    }
    if (!isJson) {
      this.setJsonValidity(null, null);
    } else if (this.jsonValidityPath !== snapshot.currentPath && this.workspace) {
      this.setJsonValidity(this.workspace.validateJsonText(snapshot.currentPath, snapshot.currentText), snapshot.currentPath);
    }
  }

  private jsonLinter() {
    return linter((view): Diagnostic[] => {
      const workspace = this.workspace;
      if (!workspace) {
        return [];
      }
      const path = workspace.snapshot().currentPath;
      const validity = workspace.validateJsonText(path, view.state.doc.toString());
      this.setJsonValidity(validity, path);
      const length = view.state.doc.length;
      return validity.problems.map((problem) => {
        const from = Math.min(problem.from, length);
        return {
          from,
          to: Math.max(from, Math.min(problem.to, length)),
          severity: problem.severity,
          message: problem.message
        };
      });
    }, { delay: 300 });
  }

  private setJsonValidity(validity: MdzipJsonValidity | null, path: string | null): void {
    const changed = this.jsonValidityPath !== path
      || JSON.stringify(this.jsonValidity?.problems ?? null) !== JSON.stringify(validity?.problems ?? null);
    this.jsonValidity = validity;
    this.jsonValidityPath = path;
    const status = this.elJsonStatus;
    status.hidden = validity === null || this.options.jsonStatus === false;
    // Format needs valid JSON; a manifest error that isn't about syntax is fine.
    this.elFormatJsonBtn.disabled = validity !== null && validity.value === undefined;
    this.elFormatJsonBtn.title = this.elFormatJsonBtn.disabled
      ? 'Format JSON: fix the syntax error first'
      : 'Format JSON (Shift+Alt+F)';
    if (validity) {
      status.dataset.status = validity.status;
      status.textContent = validity.canSave
        ? describeMdzipJsonValidity(validity)
        : `${describeMdzipJsonValidity(validity)} Saving is blocked until it's fixed.`;
      const custom = validity.customFields.length
        ? `Custom fields, kept as they are: ${validity.customFields.join(', ')}.`
        : '';
      status.title = [
        ...validity.problems.map((problem) => `${problem.severity}: ${problem.message}`),
        custom
      ].filter(Boolean).join('\n');
    } else {
      delete status.dataset.status;
      status.textContent = '';
      status.title = '';
    }
    if (changed) {
      this.options.onJsonValidityChanged?.(validity, path);
    }
  }

  private downloadSavedBlob(blob: Blob, fileName: string): void {
    const doc = this.elRoot.ownerDocument;
    const urlApi = doc.defaultView?.URL;
    if (!urlApi?.createObjectURL) {
      throw new Error('Browser download is unavailable. Provide an onSaved handler to persist the file.');
    }

    const url = urlApi.createObjectURL(blob);
    const anchor = doc.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.hidden = true;
    doc.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    urlApi.revokeObjectURL(url);
  }

  private async saveTitle(): Promise<void> {
    const title = this.titleDraft.trim();
    if (!title) {
      return;
    }
    try {
      await this.workspace?.setManifestTitle(title);
      this.titleDialogOpen = false;
      this.render();
    } catch (error) {
      this.options.onFailed?.(error);
    }
  }

  private renderMetadata(snapshot: MdzipWorkspaceSnapshot): void {
    const manifest = snapshot.content.manifest;
    const isMdz = snapshot.sourceFormat === 'mdz';
    const fields: Array<[string, string]> = [
      ['Filename', snapshot.fileName],
      ['Format', isMdz ? 'MDZ package' : 'Markdown'],
      // For .mdz, archiveBytes really is what a save right now would write —
      // current in-memory bytes, edits included, not a stale re-read of disk.
      // For plain Markdown, archiveBytes is *not* that: it's some internally
      // wrapped representation with its own fixed overhead (verified: a
      // 5-byte markdown document reported 462 "archive" bytes) — use the
      // actual text's encoded size instead, which is what a .md save writes.
      ['Size', formatByteSize(
        isMdz ? snapshot.archiveBytes.length : new TextEncoder().encode(snapshot.currentText).length
      )],
      ['Document title', snapshot.displayTitle],
      ['First heading', snapshot.headingFallback ?? 'Not found'],
      ['Created', formatMetadataValue(manifest?.created)],
      ['Modified', formatMetadataValue(manifest?.modified)],
      ['Entry point', isMdz ? snapshot.content.entryPoint : 'Not applicable'],
      ['Documents', isMdz ? String(snapshot.workspace.documents.length) : 'Not applicable'],
      ['Assets', isMdz ? String(snapshot.workspace.assets.length) : 'Not applicable']
    ];
    // Only shown when actually read-only — most documents are editable, and a
    // "Read-only: No" row for the common case would just be noise. Spelled
    // out as a filesystem condition rather than an editor state: this mode is
    // driven entirely by the host (see MdzipWorkspaceOpenOptions.mode) — most
    // often because a host checked the file's OS/disk permissions, as the
    // vscode extension does — not something toggled inside the editor itself,
    // so the wording should point users at their file, not at this UI.
    if (snapshot.mode === 'read-only') {
      fields.splice(1, 0, ['Read-only', 'Yes — the file on disk (or its host) is not writable']);
    }

    this.elMetadataList.replaceChildren(...fields.map(([label, value]) => {
      return this.createMetadataRow(label, value);
    }));
    const libraries = [
      ...(this.options.libraries ?? []),
      ...MDZIP_RUNTIME_LIBRARIES
    ].filter((library, index, all) =>
      all.findIndex((candidate) => candidate.name === library.name) === index
    );
    this.elLibraryList.replaceChildren(...libraries.map((library) => {
      return this.createLibraryRow(library);
    }));
  }

  private createMetadataRow(label: string, value: string): HTMLElement {
    const row = this.elRoot.ownerDocument.createElement('div');
    row.className = 'metadata-row';
    const term = this.elRoot.ownerDocument.createElement('dt');
    term.textContent = label;
    const detail = this.elRoot.ownerDocument.createElement('dd');
    detail.textContent = value;
    row.append(term, detail);
    return row;
  }

  private createLibraryRow(library: MdzipLibraryInfo): HTMLElement {
    const row = this.elRoot.ownerDocument.createElement('div');
    row.className = 'metadata-row library-row';
    const term = this.elRoot.ownerDocument.createElement('dt');
    const name = this.elRoot.ownerDocument.createElement('span');
    name.className = 'library-name';
    if (library.repositoryUrl) {
      const link = this.elRoot.ownerDocument.createElement('a');
      link.href = library.repositoryUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = library.name;
      link.setAttribute('aria-label', `${library.name} repository`);
      name.append(link);
    } else {
      name.textContent = library.name;
    }
    const version = this.elRoot.ownerDocument.createElement('span');
    version.className = 'library-version';
    version.textContent = library.version;
    term.append(name, version);
    const detail = this.elRoot.ownerDocument.createElement('dd');
    if (library.description) {
      const description = this.elRoot.ownerDocument.createElement('span');
      description.className = 'library-description';
      description.textContent = library.description;
      detail.append(description);
    }
    row.append(term, detail);
    return row;
  }

  private requestMdzConversion(action: MdzipConversionAction): void {
    const snapshot = this.workspace?.snapshot();
    if (!snapshot || snapshot.mode === 'read-only' || snapshot.sourceFormat !== 'markdown') {
      return;
    }
    const hook = this.options.onConversionRequested;
    if (!hook) {
      this.openConversionDialog(action);
      return;
    }
    if (this.conversionHookPending) {
      return;
    }
    this.conversionHookPending = true;
    const context = this.createConversionContext(action);
    void Promise.resolve()
      .then(() => hook(action, context))
      .then((handled) => {
        this.conversionHookPending = false;
        if (!handled) {
          this.openConversionDialog(action);
        }
      })
      .catch((error) => {
        this.conversionHookPending = false;
        this.options.onFailed?.(error);
        this.openConversionDialog(action);
      });
  }

  private createConversionContext(action: MdzipConversionAction): MdzipConversionContext {
    const workspace = this.workspace;
    const snapshot = workspace?.snapshot();
    const selection = this.cmEditor?.state.selection.main;
    const captured = workspace && snapshot ? {
      workspace,
      documentGeneration: this.conversionDocumentGeneration,
      path: snapshot.currentPath,
      text: snapshot.currentText,
      selectionStart: selection?.from,
      selectionEnd: selection?.to
    } : null;
    let consumed = false;

    const take = (): typeof captured => {
      if (consumed || !captured || this.workspace !== captured.workspace
        || this.conversionDocumentGeneration !== captured.documentGeneration) {
        return null;
      }
      const current = captured.workspace.snapshot();
      if (current.mode === 'read-only'
        || current.sourceFormat !== 'markdown'
        || current.currentPath !== captured.path
        || current.currentText !== captured.text) {
        return null;
      }
      consumed = true;
      return captured;
    };

    return {
      promptImageInsert: async (image) => {
        if (!captured || consumed || this.workspace !== captured.workspace
          || this.conversionDocumentGeneration !== captured.documentGeneration) {
          return null;
        }
        return this.resolveImageInsertDecision(
          image.bytes,
          image.mimeType || imageMimeTypeFromFileName(image.fileName ?? ''),
          {
            fileName: image.fileName,
            source: action.kind === 'image-file' ? (action.source ?? 'picker') : 'picker',
            altText: image.altText
          }
        );
      },
      formatImageInsert: (src, decision) => formatImageInsertMarkdown(
        src,
        normalizeImageInsertDecision(decision) ?? { mode: 'markdown', altText: '' },
        captured?.text ?? '',
        captured?.selectionStart ?? 0,
        captured?.selectionEnd ?? captured?.selectionStart ?? 0
      ),
      insertMarkdown: async (text) => {
        const target = take();
        if (!target || target.selectionStart === undefined || target.selectionEnd === undefined) {
          return false;
        }
        const nextText = target.text.slice(0, target.selectionStart)
          + text
          + target.text.slice(target.selectionEnd);
        target.workspace.editText(nextText);
        this.render();
        const editor = await this.ensureCmEditor();
        if (editor) {
          editor.dispatch({ selection: { anchor: target.selectionStart + text.length } });
          editor.focus();
        }
        return true;
      },
      convertToMdz: async () => {
        const target = take();
        if (!target || !await this.convertToMdz()) {
          return false;
        }
        if (action.kind === 'navigation') {
          this.navVisible = true;
          this.render();
          return true;
        }
        const editor = await this.ensureCmEditor();
        if (editor && target.selectionStart !== undefined) {
          editor.dispatch({ selection: { anchor: target.selectionStart } });
        }
        if (action.kind === 'image-file') {
          await this.insertImageFile(action.file, action.source ?? 'picker');
          return true;
        }
        this.elImageInput.click();
        return true;
      }
    };
  }

  private openConversionDialog(action: MdzipConversionAction): void {
    this.conversionAction = action;
    this.render();
    requestAnimationFrame(() => this.elConversionConfirmBtn.focus());
  }

  private async confirmMdzConversion(): Promise<void> {
    const action = this.conversionAction;
    this.conversionAction = null;
    if (!action || !await this.convertToMdz()) {
      this.render();
      return;
    }
    if (action.kind === 'navigation') {
      this.navVisible = true;
      this.render();
      return;
    }
    if (action.kind === 'image-file') {
      await this.insertImageFile(action.file, action.source ?? 'picker');
      return;
    }
    this.elImageInput.click();
  }

  /**
   * Packs an already-collected file list (e.g. from a host folder picker)
   * into a new .mdz workspace. With 0 or 1 Markdown files among `files`,
   * packs Document mode immediately with no prompt. With more than one,
   * asks `onPackRequested` (if set) to decide Document vs. Project mode and
   * the entry point; falls back to a built-in dialog if the hook is absent,
   * declines, or throws. Document mode opens the result in memory; Project
   * mode returns the archive bytes without opening them, since only the
   * host knows where a project archive should be saved.
   */
  public async packFilesAsWorkspace(
    files: readonly MdzipPackFilesInput[],
    options: { title?: string; fileName?: string } = {}
  ): Promise<MdzipPackFilesResult | null> {
    const markdownFiles = files.filter((f) => isMarkdownArchivePath(f.path)).map((f) => f.path);

    if (markdownFiles.length <= 1) {
      const entryPoint = markdownFiles[0] ?? 'index.md';
      return this.applyPackDecision(files, { mode: 'document', entryPoint }, options);
    }

    const suggestedEntryPoint = resolveMarkdownEntryPoint(markdownFiles);
    const request: MdzipPackFilesRequest = { files, markdownFiles, suggestedEntryPoint };
    const hook = this.options.onPackRequested;

    if (hook) {
      const context = this.createPackFilesContext(files, options);
      let applied: MdzipPackFilesResult | null = null;
      const wrappedContext: MdzipPackFilesContext = {
        applyDecision: async (decision) => {
          applied = await context.applyDecision(decision);
          return applied;
        }
      };
      let handled = false;
      try {
        handled = await hook(request, wrappedContext);
      } catch (error) {
        this.options.onFailed?.(error);
      }
      if (handled) {
        return applied;
      }
    }

    const decision = await this.openPackFilesDialog(request);
    return decision ? this.applyPackDecision(files, decision, options) : null;
  }

  private createPackFilesContext(
    files: readonly MdzipPackFilesInput[],
    options: { title?: string; fileName?: string }
  ): MdzipPackFilesContext {
    return { applyDecision: (decision) => this.applyPackDecision(files, decision, options) };
  }

  private async applyPackDecision(
    files: readonly MdzipPackFilesInput[],
    decision: MdzipPackFilesDecision,
    options: { title?: string; fileName?: string }
  ): Promise<MdzipPackFilesResult> {
    const archiveBytes = await buildPackedArchiveBytes(files, {
      mode: decision.mode,
      entryPoint: decision.entryPoint,
      title: options.title ?? 'document'
    });
    if (decision.mode === 'document') {
      await this.open(archiveBytes, { mode: 'editable', fileName: options.fileName ?? 'document.mdz' });
      return { mode: 'document', entryPoint: decision.entryPoint, archiveBytes, opened: true };
    }
    return { mode: 'project', entryPoint: decision.entryPoint, archiveBytes, opened: false };
  }

  private openPackFilesDialog(request: MdzipPackFilesRequest): Promise<MdzipPackFilesDecision | null> {
    return new Promise((resolve) => {
      this.resolvePackFilesDialog(null); // cancel any prior pending dialog, same as image-insert
      this.packFilesDialogState = { request, files: request.files, resolve };
      this.render();
      requestAnimationFrame(() => this.elPackFilesConfirmBtn.focus());
    });
  }

  private resolvePackFilesDialog(decision: MdzipPackFilesDecision | null): void {
    const state = this.packFilesDialogState;
    if (!state) {
      return;
    }
    this.packFilesDialogState = null;
    this.render();
    state.resolve(decision);
  }

  private readPackFilesDialogDecision(): MdzipPackFilesDecision {
    return {
      mode: this.elPackFilesModeProject.checked ? 'project' : 'document',
      entryPoint: this.elPackFilesEntrySelect.value
    };
  }

  private async handlePaste(event: ClipboardEvent): Promise<void> {
    const snapshot = this.workspace?.snapshot();
    if (!snapshot || snapshot.mode === 'read-only' || snapshot.currentPathType !== 'markdown') {
      return;
    }
    try {
      const image = await readBrowserClipboardImage(event.clipboardData);
      if (!image || !this.cmEditor) {
        return;
      }

      // For markdown source, delegate to the conversion dialog instead of
      // silently discarding the paste.
      if (this.workspace?.sourceFormat === 'markdown') {
        const extension = extensionForMime(image.mimeType);
        const pastedFile = new window.File(
          [new Blob([image.bytes as unknown as BlobPart], { type: image.mimeType })],
          `pasted.${extension}`,
          { type: image.mimeType }
        );
        this.requestMdzConversion({ kind: 'image-file', file: pastedFile, source: 'paste' });
        return;
      }

      await this.insertImageBytes(image.bytes, image.mimeType, {
        fileName: `pasted.${extensionForMime(image.mimeType)}`,
        source: 'paste'
      });
    } catch (error) {
      this.options.onFailed?.(error);
    }
  }

  private async insertImageFile(file: File, source: MdzipImageInsertSource = 'picker'): Promise<void> {
    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|gif|webp|svg)$/i.test(file.name)) {
      return;
    }
    try {
      await this.insertImageBytes(
        new Uint8Array(await file.arrayBuffer()),
        file.type || imageMimeTypeFromFileName(file.name),
        { fileName: file.name, source }
      );
    } catch (error) {
      this.options.onFailed?.(error);
    }
  }

  private async insertImageBytes(
    bytes: Uint8Array,
    mimeType: string,
    options: { fileName?: string; source: MdzipImageInsertSource }
  ): Promise<void> {
    const editor = this.cmEditor;
    if (!editor) {
      return;
    }
    const selection = editor.state.selection.main;
    const decision = await this.resolveImageInsertDecision(bytes, mimeType, options);
    if (!decision) {
      return;
    }
    const result = await this.workspace?.pasteImage({
      bytes,
      mimeType,
      selectionStart: selection.from,
      selectionEnd: selection.to,
      markdownImage: (markdownPath) => formatImageInsertMarkdown(
        markdownPath,
        decision,
        editor.state.doc.toString(),
        selection.from,
        selection.to
      )
    });
    if (result && this.cmEditor) {
      this.render();
      this.cmEditor.dispatch({ selection: { anchor: result.cursor } });
      this.cmEditor.focus();
    }
  }

  /**
   * Handles a click on an existing image's edit affordance (see
   * `imageEditAffordanceField`/the `click` domEventHandler in
   * createCmEditor). Only reachable when `imageEditHandler` is set — the
   * click handler that dispatches the affordance already gates on that.
   */
  private async openImageEditFlow(from: number, to: number): Promise<void> {
    const editor = this.cmEditor;
    const handler = this.options.imageEditHandler;
    if (!editor || !handler) {
      return;
    }
    const parsed = findImageReferenceAtOffset(editor.state, from);
    if (!parsed || parsed.from !== from || parsed.to !== to) {
      return;
    }
    const request: MdzipImageEditRequest = {
      src: parsed.src,
      altText: parsed.altText,
      width: parsed.width,
      height: parsed.height,
      position: parsed.position,
      mode: parsed.kind
    };
    let decision: MdzipImageInsertDecision | null;
    try {
      decision = normalizeImageInsertDecision(await handler(request));
    } catch (error) {
      this.options.onFailed?.(error);
      decision = null;
    }
    this.cmEditor?.dispatch({ effects: imageEditAffordanceEffect.of(null) });
    if (!decision) {
      return; // cancelled
    }
    const current = this.cmEditor;
    if (!current) {
      return;
    }
    // The handler may have awaited arbitrarily long — revalidate against the
    // live doc instead of trusting the captured range/text, in case it
    // changed underneath while the dialog was open.
    const revalidated = findImageReferenceAtOffset(current.state, from);
    if (!revalidated || revalidated.raw !== parsed.raw) {
      this.options.onFailed?.(new Error('Image reference changed before the edit could be applied.'));
      return;
    }
    const replacement = formatImageEditMarkdown(revalidated.src, decision);
    current.dispatch({
      changes: { from: revalidated.from, to: revalidated.to, insert: replacement },
      selection: { anchor: revalidated.from + replacement.length }
    });
    current.focus();
  }

  private async resolveImageInsertDecision(
    bytes: Uint8Array,
    mimeType: string,
    options: { fileName?: string; source: MdzipImageInsertSource; altText?: string }
  ): Promise<MdzipImageInsertDecision | null> {
    const size = sniffImageSize(bytes, mimeType);
    const request: MdzipImageInsertRequest = {
      fileName: options.fileName || `pasted.${extensionForMime(mimeType)}`,
      mimeType,
      intrinsicWidth: size?.width,
      intrinsicHeight: size?.height,
      defaultAltText: options.altText ?? 'Pasted image',
      source: options.source
    };
    const handler = this.options.imageInsertHandler;
    if (handler) {
      try {
        const handled = await handler(request);
        if (handled !== undefined) {
          return normalizeImageInsertDecision(handled);
        }
      } catch (error) {
        this.options.onFailed?.(error);
        return null;
      }
    }
    const mode = this.options.imageInsertMode ?? 'markdown';
    if (mode === 'ask') {
      return this.openImageInsertDialog(request);
    }
    return normalizeImageInsertDecision({
      mode: mode === 'html' ? 'html' : 'markdown',
      altText: request.defaultAltText,
      width: mode === 'html' ? request.intrinsicWidth : undefined,
      height: mode === 'html' ? request.intrinsicHeight : undefined,
      position: 'inline'
    });
  }

  private openImageInsertDialog(request: MdzipImageInsertRequest): Promise<MdzipImageInsertDecision | null> {
    return new Promise((resolve) => {
      this.resolveImageInsertDialog(null);
      this.imageInsertDialogState = { request, resolve };
      this.render();
      requestAnimationFrame(() => this.elImageInsertAltInput.focus());
    });
  }

  private resolveImageInsertDialog(decision: MdzipImageInsertDecision | null): void {
    const state = this.imageInsertDialogState;
    if (!state) {
      return;
    }
    this.imageInsertDialogState = null;
    this.render();
    state.resolve(normalizeImageInsertDecision(decision));
  }

  private readImageInsertDialogDecision(): MdzipImageInsertDecision {
    const parseDimension = (value: string): number | undefined => {
      const parsed = Number(value);
      return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : undefined;
    };
    const request = this.imageInsertDialogState?.request;
    const sizeMode = this.elImageInsertSizeModeSelect.value;
    const sizeValue = parseDimension(this.elImageInsertSizeValueInput.value);
    let width: number | undefined;
    let height: number | undefined;
    if (this.elImageInsertModeHtml.checked && sizeValue) {
      if (sizeMode === 'width') {
        width = sizeValue;
      } else if (sizeMode === 'height') {
        height = sizeValue;
      } else if (sizeMode === 'percent' && request?.intrinsicWidth && request.intrinsicHeight) {
        width = Math.max(1, Math.round(request.intrinsicWidth * sizeValue / 100));
        height = Math.max(1, Math.round(request.intrinsicHeight * sizeValue / 100));
      }
    }
    return {
      mode: this.elImageInsertModeHtml.checked ? 'html' : 'markdown',
      altText: this.elImageInsertAltInput.value,
      width,
      height,
      position: this.elImageInsertPositionSelect.value as MdzipImagePosition
    };
  }

  private updateImageInsertOptionControls(): void {
    const htmlMode = this.elImageInsertModeHtml.checked;
    const sizeDisabled = !htmlMode || this.elImageInsertSizeModeSelect.value === 'original';
    this.elImageInsertSizeModeSelect.disabled = !htmlMode;
    this.elImageInsertSizeValueInput.disabled = sizeDisabled;
    this.elImageInsertPositionSelect.disabled = !htmlMode;
    this.elImageInsertSizeModeSelect.closest('.image-insert-field')?.classList.toggle('field-disabled', !htmlMode);
    this.elImageInsertSizeValueInput.closest('.image-insert-field')?.classList.toggle('field-disabled', sizeDisabled);
    this.elImageInsertPositionSelect.closest('.image-insert-field')?.classList.toggle('field-disabled', !htmlMode);
  }

  private resetImageInsertSizeValue(): void {
    const request = this.imageInsertDialogState?.request;
    switch (this.elImageInsertSizeModeSelect.value) {
      case 'width':
        this.elImageInsertSizeValueInput.value = request?.intrinsicWidth ? String(request.intrinsicWidth) : '';
        break;
      case 'height':
        this.elImageInsertSizeValueInput.value = request?.intrinsicHeight ? String(request.intrinsicHeight) : '';
        break;
      case 'percent':
        this.elImageInsertSizeValueInput.value = '100';
        break;
      default:
        this.elImageInsertSizeValueInput.value = '';
        break;
    }
  }

  // Items for the editor selection menu; null entries render as separators.
  // Reads the selection range captured when the menu opened (not the live
  // selection) so the displayed actions match what the handlers will act on.
  private editorMenuItems(snapshot: MdzipWorkspaceSnapshot): Array<MdzipNavMenuItem | null> {
    const state = this.contextMenuState;
    if (!this.cmEditor || state?.kind !== 'editor') {
      return [];
    }
    const hasSelection = state.to > state.from;
    const editable = snapshot.mode !== 'read-only' && snapshot.currentPathType === 'markdown';
    const formatting = this.controlPolicy.formatting;

    const groups: Array<Array<MdzipNavMenuItem>> = [];

    const clipboard: MdzipNavMenuItem[] = [];
    if (hasSelection) {
      if (editable) {
        clipboard.push({ action: 'editor-cut', label: 'Cut', icon: MENU_CUT_ICON_HTML, shortcut: this.editorShortcut('X') });
      }
      clipboard.push({ action: 'editor-copy', label: 'Copy', icon: MENU_COPY_ICON_HTML, shortcut: this.editorShortcut('C') });
    }
    if (editable) {
      clipboard.push({ action: 'editor-paste', label: 'Paste', icon: MENU_PASTE_ICON_HTML, shortcut: this.editorShortcut('V') });
      clipboard.push({ action: 'editor-paste-plain', label: 'Paste as Plain Text', icon: MENU_PASTE_PLAIN_ICON_HTML });
    }
    if (clipboard.length > 0) {
      groups.push(clipboard);
    }

    // Formatting mirrors the toolbar's capabilities so the menu can stand in
    // for it. Inline marks and block commands apply to the current line when
    // there's no selection (same as the toolbar), so only Clear Formatting —
    // which acts on a range — is gated on a selection.
    const anyInline = formatting.bold || formatting.italic || formatting.strikethrough || formatting.inlineCode;
    const anyBlock = formatting.headings.length > 0 || formatting.bulletList
      || formatting.orderedList || formatting.blockquote || formatting.codeBlock || formatting.lineBreak;

    if (editable && anyInline) {
      const inline: MdzipNavMenuItem[] = [];
      if (formatting.bold) {
        inline.push({ action: 'bold', label: 'Bold', icon: MENU_BOLD_ICON_HTML, shortcut: this.editorShortcut('B') });
      }
      if (formatting.italic) {
        inline.push({ action: 'italic', label: 'Italic', icon: MENU_ITALIC_ICON_HTML, shortcut: this.editorShortcut('I') });
      }
      if (formatting.strikethrough) {
        inline.push({ action: 'strikethrough', label: 'Strikethrough', icon: MENU_STRIKE_ICON_HTML });
      }
      inline.push({ action: 'highlight', label: 'Highlight', icon: MENU_HIGHLIGHT_ICON_HTML });
      if (formatting.inlineCode) {
        inline.push({ action: 'inline-code', label: 'Inline Code', icon: MENU_CODE_ICON_HTML });
      }
      groups.push(inline);
    }

    if (editable && anyBlock) {
      const block: MdzipNavMenuItem[] = [];
      if (formatting.headings.length > 0) {
        block.push({
          action: '',
          label: 'Heading',
          icon: MENU_HEADING_PARENT_ICON_HTML,
          submenu: [
            { action: 'paragraph', label: 'Paragraph', icon: MENU_PARAGRAPH_ICON_HTML },
            null,
            ...formatting.headings.map((level) => ({
              action: `heading-${level}`,
              label: `Heading ${level}`,
              icon: MENU_HEADING_ICON_HTML[level]
            }))
          ]
        });
      }
      if (formatting.bulletList) {
        block.push({ action: 'bullet-list', label: 'Bullet List', icon: MENU_BULLET_LIST_ICON_HTML });
      }
      if (formatting.orderedList) {
        block.push({ action: 'ordered-list', label: 'Numbered List', icon: MENU_ORDERED_LIST_ICON_HTML });
      }
      if (formatting.blockquote) {
        block.push({ action: 'blockquote', label: 'Blockquote', icon: MENU_QUOTE_ICON_HTML });
      }
      if (formatting.codeBlock) {
        const languages = this.options.codeBlockLanguages ?? DEFAULT_CODE_BLOCK_LANGUAGES;
        block.push({
          action: '',
          label: 'Code Block',
          icon: MENU_CODE_BLOCK_ICON_HTML,
          submenu: languages.map((lang) => ({
            action: `code-block:${lang.id}`,
            label: lang.label
          }))
        });
      }
      if (formatting.lineBreak) {
        block.push({ action: 'insert-line-break', label: 'Line Break', icon: MENU_LINE_BREAK_ICON_HTML });
      }
      groups.push(block);
    }

    if (editable && (formatting.link || formatting.image)) {
      const insert: MdzipNavMenuItem[] = [];
      if (formatting.link) {
        insert.push({ action: 'link', label: 'Link…', icon: MENU_LINK_ICON_HTML, shortcut: this.editorShortcut('K') });
      }
      if (formatting.image) {
        insert.push({ action: 'insert-image', label: 'Insert Image…', icon: MENU_IMAGE_ICON_HTML });
      }
      groups.push(insert);
    }

    if (editable && hasSelection && (anyInline || anyBlock)) {
      groups.push([{ action: 'editor-clear-format', label: 'Clear Formatting', icon: MENU_CLEAR_FORMAT_ICON_HTML }]);
    }

    groups.push([{ action: 'editor-select-all', label: 'Select All', icon: MENU_SELECT_ALL_ICON_HTML, shortcut: this.editorShortcut('A') }]);

    // This menu replaces the browser's native one, which is the only place
    // spelling suggestions live — there's no API to read the browser's
    // dictionary suggestions into a custom menu. Point at the escape hatch
    // instead of silently dropping the feature.
    if (editable && this.options.showSpellingSuggestionsHint !== false) {
      groups.push([{
        action: 'editor-spelling-suggestions-hint',
        label: 'Spelling Suggestions',
        icon: MENU_SPELLCHECK_ICON_HTML,
        shortcut: 'Shift+Right-Click',
        disabled: true
      }]);
    }

    return groups.flatMap((group, index) => (index === 0 ? group : [null, ...group]));
  }

  private async handleEditorMenuAction(action: string): Promise<void> {
    const state = this.contextMenuState;
    this.contextMenuState = null;
    this.render();
    const editor = this.cmEditor;
    if (!editor || state?.kind !== 'editor') {
      return;
    }
    // Clicking the menu may have moved focus and collapsed the selection, so
    // restore the range captured when the menu opened before acting on it.
    if (action !== 'editor-select-all') {
      editor.dispatch({ selection: { anchor: state.from, head: state.to } });
    }
    // Code Block submenu items carry the chosen language as a suffix.
    if (action.startsWith('code-block:')) {
      this.insertCodeBlock(action.slice('code-block:'.length));
      editor.focus();
      return;
    }
    switch (action) {
      case 'editor-cut':
        await this.cutEditorSelection();
        break;
      case 'editor-copy':
        await this.copyEditorSelection();
        break;
      case 'editor-paste':
      case 'editor-paste-plain':
        await this.pasteIntoEditor();
        break;
      case 'editor-clear-format':
        this.clearSelectionFormatting();
        editor.focus();
        break;
      case 'editor-select-all':
        editor.dispatch({ selection: { anchor: 0, head: editor.state.doc.length } });
        editor.focus();
        break;
      case 'insert-image':
        await this.executeCommand('insert-image');
        break;
      case 'bold':
      case 'italic':
      case 'strikethrough':
      case 'highlight':
      case 'inline-code':
      case 'blockquote':
      case 'bullet-list':
      case 'ordered-list':
      case 'insert-line-break':
      case 'link':
      case 'paragraph':
      case 'heading-1':
      case 'heading-2':
      case 'heading-3':
      case 'heading-4':
      case 'heading-5':
      case 'heading-6':
        this.applyMarkdownFormat(action);
        editor.focus();
        break;
    }
  }

  // Items for the rendered-preview selection menu. Taking over `contextmenu`
  // to offer Copy All also suppresses the browser's native menu — which is
  // the only thing that was otherwise offering Copy on a right-click — so
  // Copy has to be reinstated explicitly whenever there's a selection.
  private previewMenuItems(): Array<MdzipNavMenuItem | null> {
    const state = this.contextMenuState;
    if (state?.kind !== 'preview' || !this.elPreviewContent.textContent?.trim()) {
      return [];
    }
    const items: Array<MdzipNavMenuItem | null> = [];
    const markdown = this.workspace?.snapshot().currentPathType === 'markdown';
    // Copy: the selection, in the same formats as Copy All below (no
    // Markdown: see there). A selection of only an image has no text, but
    // still has markup.
    const copy: Array<MdzipNavMenuItem | null> = [];
    if (state.text.trim()) {
      copy.push({ action: 'preview-copy', label: 'Plain Text', tooltip: PLAIN_TEXT_TOOLTIP });
    }
    if (markdown && state.html) {
      copy.push(
        {
          action: 'preview-copy-selection-formatted',
          label: 'Formatted Text',
          shortcut: this.editorShortcut('C'),
          tooltip: FORMATTED_TEXT_TOOLTIP
        },
        { action: 'preview-copy-selection-html', label: 'HTML', tooltip: "The selection's HTML markup, as text" }
      );
    }
    if (copy.length > 0) {
      items.push({ action: 'preview-copy-menu', label: 'Copy', icon: MENU_COPY_ICON_HTML, submenu: copy }, null);
    }
    // Copy All: the whole document, in the format each item names. Markdown
    // and HTML are source copies (#56); the preview can't map a selection
    // back to exact Markdown (the source pane's own Copy does that).
    const copyAll: Array<MdzipNavMenuItem | null> = [
      { action: 'preview-copy-all', label: 'Plain Text', tooltip: PLAIN_TEXT_TOOLTIP },
      {
        action: 'preview-copy-all-images',
        label: 'Formatted Text',
        shortcut: `${this.editorShortcut('A')}, ${this.editorShortcut('C')}`,
        tooltip: FORMATTED_TEXT_TOOLTIP
      }
    ];
    if (markdown) {
      copyAll.push(
        { action: 'preview-copy-markdown', label: 'Markdown', tooltip: "The document's Markdown source" },
        { action: 'preview-copy-html', label: 'HTML', tooltip: "The document's HTML markup, as text" }
      );
    }
    items.push({ action: 'preview-copy-all-menu', label: 'Copy All', icon: MENU_COPY_ICON_HTML, submenu: copyAll });
    // Same item and group as the source editor's menu.
    items.push(null, { action: 'preview-select-all', label: 'Select All', icon: MENU_SELECT_ALL_ICON_HTML, shortcut: this.editorShortcut('A') });
    return items;
  }

  private handlePreviewMenuAction(action: string): void {
    const state = this.contextMenuState;
    this.contextMenuState = null;
    this.render();
    if (state?.kind !== 'preview') {
      return;
    }
    switch (action) {
      case 'preview-copy-all':
        void this.copyAllPreviewContent();
        break;
      case 'preview-copy-all-images':
        void this.copyAllWithImagesPreviewContent();
        break;
      case 'preview-copy-html':
        void this.copyHtmlPreviewContent();
        break;
      case 'preview-copy-markdown': {
        const markdown = this.workspace?.snapshot().currentText ?? '';
        void this.writeClipboardText(markdown, 'Markdown copied to clipboard')
          .then((outcome) => this.finishCopyNotification(false, outcome));
        break;
      }
      case 'preview-select-all':
        this.elPreviewPane.focus({ preventScroll: true });
        this.selectAllPreview();
        break;
      case 'preview-copy-selection-formatted':
        void this.copyPreviewSelectionFormatted(state.html, state.text)
          .then((outcome) => this.finishCopyNotification(false, outcome));
        break;
      case 'preview-copy-selection-html':
        void this.writeClipboardText(state.html, 'HTML copied to clipboard as text')
          .then((outcome) => this.finishCopyNotification(false, outcome));
        break;
      case 'preview-copy':
        // Partial Copy never shows the render dialog (there's nothing to
        // drain), so its confirmation is always the brief toast.
        void this.copyPreviewSelection(state.text).then((outcome) => this.finishCopyNotification(false, outcome));
        break;
    }
  }

  /**
   * Shows the copy confirmation either as a brief auto-hiding toast (an
   * instant copy — nothing for the user to have looked away from) or, if
   * the render dialog was showing, by switching that same dialog into a
   * dismissable "done" state instead of hiding it — a copy that took long
   * enough to need a progress dialog shouldn't end in a 2-second toast the
   * user may not be looking at. `outcome` null means there was nothing to
   * copy (empty selection) — silently clean up the dialog if one was
   * showing, no confirmation needed. An `error` outcome carries the actual
   * failure text inline (`onFailed` is a host callback with no guaranteed
   * visible surface — this component has no other way to guarantee the
   * user ever sees why it failed).
   */
  private finishCopyNotification(dialogWasShown: boolean, outcome: { message: string } | { error: string } | null): void {
    if (!outcome) {
      if (dialogWasShown) {
        this.copyRenderDialogState = null;
        this.render();
      }
      return;
    }
    const text = 'error' in outcome ? `Copy failed: ${outcome.error}` : outcome.message;
    if (dialogWasShown) {
      this.copyRenderDialogState = null;
      this.copyRenderDoneState = { message: text };
      this.render();
    } else {
      this.showCopyToast(text);
    }
  }

  /** Switches the render dialog into its "ready to copy" state, holding `perform` until the user clicks Copy — see `copyReadyState` for why the write can't just happen automatically here. */
  private armCopyReady(perform: () => Promise<{ message: string } | { error: string } | null>): void {
    this.copyRenderDialogState = null;
    this.copyReadyState = { perform };
    this.render();
  }

  /** Runs the held write from `copyReadyState` — called directly from the dialog's Copy button click, which is what makes the write's own user-activation check pass. */
  private async performReadyCopy(): Promise<void> {
    const ready = this.copyReadyState;
    if (!ready) return;
    this.copyReadyState = null;
    const outcome = await ready.perform();
    // Always the dialog path: copyReadyState only ever gets armed for a
    // copy that already showed the progress dialog.
    this.finishCopyNotification(true, outcome);
  }

  /**
   * Races `promise` against a timer, rejecting with `timeoutMessage` if the
   * timer wins. The async Clipboard API has no built-in timeout, and a
   * write large enough to strain a real OS clipboard (a document with
   * thousands of embedded images can build a HTML payload well over
   * 100MB) can apparently hang indefinitely on some machines rather than
   * rejecting — without this, that leaves the operation permanently
   * pending, and the progress dialog never resolves into either a done or
   * a failure state.
   */
  private async withTimeout<T>(promise: Promise<T>, timeoutMs: number, timeoutMessage: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
    });
    try {
      return await Promise.race([promise, timeout]);
    } finally {
      clearTimeout(timer!);
    }
  }

  /** Writes `text` to the clipboard. Returns null if there was nothing to copy (a true no-op, not a failure); otherwise a success message or the failure text (also reported via `onFailed`, but that's a host callback with no guaranteed visible surface — the caller needs the text itself to show the user). */
  private copyPreviewSelection(text: string): Promise<{ message: string } | { error: string } | null> {
    return this.writeClipboardText(text, 'Plain text copied to clipboard');
  }

  /**
   * A preview selection as the Copy items copy it. `html`: the selected
   * markup inside its enclosing elements (so part of a list item is still
   * `<ul><li>…`), without the editor's own chrome (code-block headers, image
   * slots and edit buttons, chunk wrappers) and with archive images' `src`
   * back to their archive paths instead of blob: URLs. `text`: its plain
   * text, cleaned the same way as Copy All's (see previewPlainText).
   */
  private previewSelectionContent(range: Range): { text: string; html: string } {
    const doc = this.elPreviewContent.ownerDocument;
    let content: Node = range.cloneContents();
    let ancestor: Node | null = range.commonAncestorContainer;
    if (ancestor.nodeType !== 1) {
      ancestor = ancestor.parentNode;
    }
    while (ancestor && ancestor.nodeType === 1 && ancestor !== this.elPreviewContent
      && this.elPreviewContent.contains(ancestor)) {
      const wrapper = ancestor.cloneNode(false);
      wrapper.appendChild(content);
      content = wrapper;
      ancestor = ancestor.parentNode;
    }
    const container = doc.createElement('div');
    container.appendChild(content);
    // A draw.io placeholder copies as the image it stands for.
    for (const card of Array.from(container.querySelectorAll(`.${DRAWIO_PLACEHOLDER_CLASS}`))) {
      const image = doc.createElement('img');
      image.setAttribute(PREVIEW_IMAGE_SOURCE_ATTRIBUTE, card.getAttribute(PREVIEW_IMAGE_SOURCE_ATTRIBUTE) ?? '');
      image.setAttribute('alt', card.getAttribute('data-mdzip-alt') ?? '');
      card.replaceWith(image);
    }
    replaceMathWithMarkdown(container);
    const text = previewPlainText(container);
    for (const element of Array.from(container.querySelectorAll(`[${MDZIP_BLOCK_ATTRIBUTE}]`))) {
      element.removeAttribute(MDZIP_BLOCK_ATTRIBUTE);
    }
    for (const element of Array.from(container.querySelectorAll(PREVIEW_CHROME_REMOVE_SELECTOR))) {
      element.remove();
    }
    for (const element of Array.from(container.querySelectorAll(PREVIEW_CHROME_UNWRAP_SELECTOR))) {
      element.replaceWith(...Array.from(element.childNodes));
    }
    // A video copies with its archive paths, not the preview's blob: URLs.
    for (const media of Array.from(container.querySelectorAll(`video, source[${PREVIEW_MEDIA_SOURCE_ATTRIBUTE}]`))) {
      const source = media.getAttribute(PREVIEW_MEDIA_SOURCE_ATTRIBUTE);
      if (source !== null) {
        media.setAttribute('src', source);
        media.removeAttribute(PREVIEW_MEDIA_SOURCE_ATTRIBUTE);
      }
      const poster = media.getAttribute(PREVIEW_POSTER_SOURCE_ATTRIBUTE);
      if (poster !== null) {
        media.setAttribute('poster', poster);
        media.removeAttribute(PREVIEW_POSTER_SOURCE_ATTRIBUTE);
      }
      // The preview's hover tip (where an outside video is from).
      media.removeAttribute('data-tooltip');
    }
    for (const image of Array.from(container.querySelectorAll('img'))) {
      const source = image.getAttribute(PREVIEW_IMAGE_SOURCE_ATTRIBUTE);
      if (source !== null) {
        image.setAttribute('src', source);
        image.removeAttribute(PREVIEW_IMAGE_SOURCE_ATTRIBUTE);
      }
      for (const name of Array.from(image.classList)) {
        if (name === 'mdzip-image-loading') {
          image.classList.remove(name);
        }
      }
      if (!image.classList.length) {
        image.removeAttribute('class');
      }
    }
    return { text, html: container.innerHTML.trim() };
  }

  /**
   * Selects all of the rendered document (Ctrl+A and the menu's Select All),
   * remembering the selection so Ctrl+C copies the whole document while it's
   * unchanged (see the copy handler).
   */
  private selectAllPreview(): void {
    const doc = this.elPreviewContent.ownerDocument;
    const selection = doc.defaultView?.getSelection();
    if (!selection) {
      return;
    }
    const range = doc.createRange();
    range.selectNodeContents(this.elPreviewContent);
    selection.removeAllRanges();
    selection.addRange(range);
    this.previewSelectAll = {
      start: range.startContainer, startOffset: range.startOffset,
      end: range.endContainer, endOffset: range.endOffset
    };
  }

  /**
   * Some hosts run their own Select All after the key event, even when the
   * editor handled it: a VS Code webview selects the whole page, source pane
   * included. For a moment after Ctrl+A, a selection that reaches outside
   * the preview is put back to the preview's own.
   */
  private keepPreviewSelectAll(): void {
    const doc = this.elPreviewContent.ownerDocument;
    const stop = (): void => doc.removeEventListener('selectionchange', onChange);
    const onChange = (): void => {
      const selection = doc.defaultView?.getSelection();
      if (this.destroyed || !this.previewSelectAll || !selection || selection.rangeCount === 0) {
        stop();
        return;
      }
      const range = selection.getRangeAt(0);
      if (range.intersectsNode(this.elPreviewContent) && !this.elPreviewContent.contains(range.commonAncestorContainer)
        && range.commonAncestorContainer !== this.elPreviewContent) {
        stop();
        this.selectAllPreview();
      }
    };
    doc.addEventListener('selectionchange', onChange);
    setTimeout(stop, 500);
  }

  /**
   * Re-copies a Ctrl+C selection with its images embedded. Best effort: the
   * synchronous copy already on the clipboard stays if this fails, and it's
   * skipped if another copy happened meanwhile.
   */
  private async upgradePreviewCopyImages(copyId: number, html: string, text: string): Promise<void> {
    const snapshot = this.workspace?.snapshot();
    const clipboard = this.editorClipboard();
    const ClipboardItemCtor = (this.elPreviewContent.ownerDocument.defaultView as
      (Window & { ClipboardItem?: typeof ClipboardItem }) | null)?.ClipboardItem;
    if (!this.assetSession || !snapshot || !clipboard || !ClipboardItemCtor || !('write' in clipboard)) {
      return;
    }
    try {
      const embedded = await this.assetSession.rewriteHtmlEmbeddingImages(html, snapshot.currentPath, new AbortController().signal);
      if (copyId !== this.previewCopyId || this.destroyed) {
        return;
      }
      await clipboard.write([new ClipboardItemCtor({
        'text/html': new Blob([embedded], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' })
      })]);
    } catch {
      // The plain copy is already on the clipboard.
    }
  }

  /**
   * Copies a preview selection as formatted text (Copy > Formatted Text, and
   * Ctrl+C's image upgrade): its HTML with archive images embedded as data:
   * URLs, so they survive pasting into Word or email, plus its plain text.
   */
  private async copyPreviewSelectionFormatted(html: string, text: string): Promise<{ message: string } | { error: string } | null> {
    const snapshot = this.workspace?.snapshot();
    let imageCount = 0;
    let embedded = html;
    if (this.assetSession && snapshot && /<img\b/i.test(html)) {
      try {
        embedded = await this.assetSession.rewriteHtmlEmbeddingImages(
          html,
          snapshot.currentPath,
          new AbortController().signal,
          (_done, total) => { imageCount = total; }
        );
      } catch (error) {
        this.options.onFailed?.(error);
      }
    }
    return this.writeRichClipboard(embedded, text, imageCount);
  }

  /** `writeText` with the same timeout and outcome reporting as {@link copyPreviewSelection}; `message` is the success confirmation. */
  private async writeClipboardText(
    text: string,
    message: string
  ): Promise<{ message: string } | { error: string } | null> {
    if (!text) {
      return null;
    }
    try {
      await this.withTimeout(
        Promise.resolve(this.editorClipboard()?.writeText(text)),
        this.clipboardFallbackWriteTimeoutMs,
        'Clipboard write timed out.'
      );
      return { message };
    } catch (error) {
      this.options.onFailed?.(error);
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }

  /**
   * Copies the whole document's rendered HTML markup as plain text (#56), so
   * any paste target, Notepad included, gets the raw `<h1>…</h1><p>…</p>`.
   * Rendered fresh like Copy All with Images, not read from the live preview
   * (which holds hydrated `blob:` image URLs, lazy-mount sentinels and
   * code-block chrome): images keep their archive-relative `src`, and
   * extension `mount()` output (e.g. mermaid diagrams) copies as its
   * pre-render markup. Large documents get the same cancelable progress
   * dialog and "ready to copy" step. A host's custom (non-chunking) renderer
   * renders the document in one pass instead.
   */
  private async copyHtmlPreviewContent(): Promise<void> {
    const snapshot = this.workspace?.snapshot();
    if (!snapshot || snapshot.currentPathType !== 'markdown') {
      return;
    }
    const message = 'HTML copied to clipboard as text';
    const abort = new AbortController();
    let dialogShown = false;
    const showDialogTimer = setTimeout(() => {
      dialogShown = true;
      this.copyRenderDialogState = { done: 0, total: 0, label: 'Rendering the document', abort };
      this.render();
    }, 200);

    let html: string;
    try {
      const context = this.createMarkdownContext(snapshot, abort.signal);
      if (this.renderingService.supportsChunking) {
        const cacheGeneration = this.previewMemoMatchesSnapshot(snapshot) ? this.previewGeneration : null;
        html = await this.renderFullDocumentHtml(snapshot, context, abort.signal, cacheGeneration, (done, total) => {
          if (!dialogShown) return;
          this.copyRenderDialogState = { done, total, label: 'Rendering the document', abort };
          this.updateCopyRenderDialogProgress();
        });
      } else {
        html = await this.renderingService.renderMarkdown(snapshot.currentText, context);
      }
    } catch (error) {
      clearTimeout(showDialogTimer);
      if ((error as { name?: string } | null)?.name === 'AbortError') {
        if (dialogShown) {
          this.copyRenderDialogState = null;
          this.render();
        }
      } else {
        this.finishCopyNotification(dialogShown, { error: error instanceof Error ? error.message : String(error) });
        this.options.onFailed?.(error);
      }
      return;
    }

    clearTimeout(showDialogTimer);
    if (dialogShown) {
      this.armCopyReady(() => this.writeClipboardText(html, message));
      return;
    }
    const outcome = await this.writeClipboardText(html, message);
    this.finishCopyNotification(false, outcome);
  }

  /** Syncs just the copy-render dialog's progress bar/text from `copyRenderDialogState` — see `copyAllPreviewContent` for why this bypasses `render()`. No-op while the dialog isn't showing. */
  private updateCopyRenderDialogProgress(): void {
    if (!this.copyRenderDialogState) {
      return;
    }
    const { done, total, label } = this.copyRenderDialogState;
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;
    this.elCopyRenderProgressBar.style.width = `${percent}%`;
    this.elCopyRenderProgressText.textContent = total > 0 ? `${label} (${done} / ${total})...` : `${label}...`;
  }

  /**
   * Copies the entire rendered document as plain text (same fidelity as
   * `copyPreviewSelection` — no HTML, no `ClipboardItem`), regardless of how
   * much of it is currently mounted under progressive rendering. If
   * everything's already mounted (small doc, eager/non-progressive mount, or
   * the user already scrolled through it) this is instant —
   * `chunkedRenderState` is either null (no markdown open, or a non-default
   * renderer) or has nothing left to mount (`cursor >= records.length`) in
   * exactly that case. Otherwise it force-drains the rest first, showing a
   * cancelable progress dialog once the wait clears a short debounce so fast
   * documents never flicker it into view.
   */
  private async copyAllPreviewContent(): Promise<void> {
    const pending = this.chunkedRenderState;
    if (!pending || pending.cursor >= pending.records.length) {
      const outcome = await this.copyPreviewSelection(previewPlainText(this.elPreviewContent));
      this.finishCopyNotification(false, outcome);
      return;
    }

    const total = pending.records.length;
    const abort = new AbortController();
    let dialogShown = false;
    const label = 'Rendering the full document';
    const showDialogTimer = setTimeout(() => {
      dialogShown = true;
      this.copyRenderDialogState = { done: pending.cursor, total, label, abort };
      this.render();
    }, 200);

    // Progress ticks update the dialog's progress bar/text directly instead
    // of going through the view's full `render()` — profiling a drain on a
    // 15,000-image document showed `render()` alone (it re-syncs the whole
    // shell, e.g. rebuilding the nav tree) costing ~870ms of self-time over
    // a 4s sample even throttled to 10/sec, dwarfing the actual chunk-mount
    // work it was meant to make room for.
    await this.drainRemainingChunks(pending, (done) => {
      if (!dialogShown) return;
      this.copyRenderDialogState = { done, total, label, abort };
      this.updateCopyRenderDialogProgress();
    }, abort.signal);

    clearTimeout(showDialogTimer);

    if (abort.signal.aborted) {
      if (dialogShown) {
        this.copyRenderDialogState = null;
        this.render();
      }
      // Cancelled partway through — whatever's left stays unmounted, so
      // re-arm the usual scroll-driven continuation for it.
      const remaining = this.chunkedRenderState;
      if (remaining && remaining.generation === pending.generation && !remaining.sentinelHandle
        && remaining.cursor < remaining.records.length) {
        this.armChunkSentinel(remaining.records, remaining.cursor, remaining.context, remaining.generation, remaining.animateImageHydration);
      }
      return;
    }

    if (dialogShown) {
      // The prepare phase above can take anywhere from seconds to minutes —
      // long enough that the click which started this has lost its user
      // activation by now, so the actual write waits for a fresh one
      // (the dialog's own Copy button) instead of firing automatically.
      // See copyReadyState's doc comment.
      this.armCopyReady(() => this.copyPreviewSelection(previewPlainText(this.elPreviewContent)));
      return;
    }
    const outcome = await this.copyPreviewSelection(previewPlainText(this.elPreviewContent));
    this.finishCopyNotification(false, outcome);
  }

  /**
   * Renders the *entire* current document to one HTML string, independent
   * of whatever's mounted in `elPreviewContent` — no DOM reads or writes.
   * Copy All with Images needs pristine `<img src="original/path">` markup
   * to hand to `MdzipAssetSession.rewriteHtmlEmbeddingImages`, and an
   * already-mounted, possibly-hydrated `<img>` in the live preview may have
   * had its `src` swapped for a `blob:` URL or stripped entirely pending lazy
   * load — either way the original archive path is gone. Time-budgeted and
   * yielded like `renderAndMountChunkBatch`, for the same reason: some
   * chunks cost far more to render+sanitize than others. Extension `mount()`
   * hooks are not run — they render into a live DOM (e.g. mermaid diagrams
   * turning marked-up code fences into SVG), which this never touches, so a
   * mermaid diagram will paste as its pre-render markup, not a rendered
   * diagram. Only reachable when `renderingService.supportsChunking` is
   * true; the caller checks that first.
   */
  private async renderFullDocumentHtml(
    snapshot: MdzipWorkspaceSnapshot,
    context: MdzipMarkdownRenderContext,
    signal: AbortSignal,
    cacheGeneration: number | null,
    onProgress?: (done: number, total: number) => void
  ): Promise<string> {
    const tokensResult = this.renderingService.tokenizeMarkdown(snapshot.currentText, context);
    const tokens = Array.isArray(tokensResult) ? tokensResult : await tokensResult;
    if (signal.aborted) {
      throw new DOMException('Rendering aborted.', 'AbortError');
    }
    // groupTokensIntoChunks is also called with no options in
    // renderAndMountChunkBatch's caller (mountChunkedPreview) — keep both
    // call sites' chunking in sync, since chunk index is chunkHtmlCache's
    // only key.
    const chunks = groupTokensIntoChunks(tokens, this.chunkOptions());
    const view = this.elPreviewContent.ownerDocument.defaultView;
    const clock = view?.performance ?? performance;
    const BATCH_TIME_BUDGET_MS = 10;
    let html = '';
    let cursor = 0;
    while (cursor < chunks.length) {
      if (signal.aborted) {
        throw new DOMException('Rendering aborted.', 'AbortError');
      }
      const batchStart = clock.now();
      let processedInBatch = 0;
      while (cursor < chunks.length && (processedInBatch === 0 || clock.now() - batchStart < BATCH_TIME_BUDGET_MS)) {
        const chunkIndex = cursor;
        const cacheHit = cacheGeneration !== null && this.chunkHtmlCache?.generation === cacheGeneration
          ? this.chunkHtmlCache.html.get(chunkIndex)
          : undefined;
        let chunkHtml: string;
        if (cacheHit !== undefined) {
          chunkHtml = cacheHit;
        } else {
          // Marked like the preview's chunks: the two share chunkHtmlCache.
          const result = this.renderingService.renderChunk(chunks[chunkIndex], context, { index: chunkIndex, markBlocks: true });
          chunkHtml = typeof result === 'string' ? result : await result;
          // Only populate the shared cache if this generation is *still*
          // the live one at the moment this (possibly async) render
          // finished — checked per-chunk, not once up front, since the
          // outer loop yields via requestAnimationFrame and individual
          // chunk renders (mermaid) can themselves be async. If the
          // document was edited mid-copy, cacheGeneration is now stale
          // even though this render (for the snapshot Copy All captured)
          // legitimately continues to completion — never write it back
          // under a generation number that's no longer current.
          if (cacheGeneration !== null && cacheGeneration === this.previewGeneration) {
            if (this.chunkHtmlCache?.generation !== cacheGeneration) {
              this.chunkHtmlCache = { generation: cacheGeneration, html: new Map() };
            }
            this.chunkHtmlCache.html.set(chunkIndex, chunkHtml);
          }
        }
        html += chunkHtml;
        cursor += 1;
        processedInBatch += 1;
      }
      onProgress?.(cursor, chunks.length);
      if (cursor >= chunks.length) {
        break;
      }
      if (signal.aborted) {
        throw new DOMException('Rendering aborted.', 'AbortError');
      }
      await new Promise<void>((resolve) => {
        if (view?.requestAnimationFrame) view.requestAnimationFrame(() => resolve());
        else setTimeout(resolve, 0);
      });
    }
    // The split view's block marks and drawn formulas are for this page only.
    const portable = stripMdzipBlockMarks(html);
    if (!portable.includes('class="mdzip-math')) {
      return portable;
    }
    const template = this.elPreviewContent.ownerDocument.createElement('template');
    template.innerHTML = portable;
    replaceMathWithMarkdown(template.content);
    return template.innerHTML;
  }

  /**
   * Like `copyAllPreviewContent`, but writes a rich `text/html` clipboard
   * representation (alongside the same `text/plain` fallback) with every
   * archive image re-embedded as a self-contained `data:` URL — the format
   * an external app like Word needs, since this document's own `blob:` URLs
   * only resolve inside this tab. Two phases share one debounced, cancelable
   * dialog: render the document fresh (`renderFullDocumentHtml`), then embed
   * its images (`rewriteHtmlEmbeddingImages`). Falls back to
   * `copyAllPreviewContent`'s plain-text-only behavior when there's no
   * default renderer to re-render from (a host-supplied custom renderer,
   * the same escape hatch `progressiveTextRendering` already has) — or, if
   * the clipboard rejects the rich write for any reason (unsupported
   * browser, payload too large), falls back to a plain-text write so the
   * user still gets *something* rather than nothing.
   */
  private async copyAllWithImagesPreviewContent(): Promise<void> {
    const snapshot = this.workspace?.snapshot();
    if (!snapshot || snapshot.currentPathType !== 'markdown' || !this.renderingService.supportsChunking) {
      await this.copyAllPreviewContent();
      return;
    }

    const abort = new AbortController();
    let dialogShown = false;
    const showDialogTimer = setTimeout(() => {
      dialogShown = true;
      this.copyRenderDialogState = { done: 0, total: 0, label: 'Rendering the document', abort };
      this.render();
    }, 200);
    const updateProgress = (done: number, total: number, label: string): void => {
      if (!dialogShown) return;
      this.copyRenderDialogState = { done, total, label, abort };
      this.updateCopyRenderDialogProgress();
    };

    let finalHtml: string;
    let imageCount = 0;
    try {
      const context = this.createMarkdownContext(snapshot, abort.signal);
      // Only trust chunkHtmlCache if the live preview generation still
      // represents this exact snapshot — if the preview hasn't caught up to
      // it yet, or the document has since changed, render fully fresh
      // rather than risk splicing in HTML for different content.
      const cacheGeneration = this.previewMemoMatchesSnapshot(snapshot) ? this.previewGeneration : null;
      let html = await this.renderFullDocumentHtml(
        snapshot,
        context,
        abort.signal,
        cacheGeneration,
        (done, total) => updateProgress(done, total, 'Rendering the document')
      );
      if (this.assetSession) {
        html = await this.assetSession.rewriteHtmlEmbeddingImages(
          html,
          snapshot.currentPath,
          abort.signal,
          (done, total) => {
            imageCount = total;
            updateProgress(done, total, 'Embedding images');
          }
        );
      }
      finalHtml = html;
    } catch (error) {
      clearTimeout(showDialogTimer);
      if ((error as { name?: string } | null)?.name === 'AbortError') {
        // Deliberate cancel — just close, no failure to report.
        if (dialogShown) {
          this.copyRenderDialogState = null;
          this.render();
        }
      } else {
        this.finishCopyNotification(dialogShown, { error: error instanceof Error ? error.message : String(error) });
        this.options.onFailed?.(error);
      }
      return;
    }

    clearTimeout(showDialogTimer);

    const scratch = this.elPreviewContent.ownerDocument.createElement('div');
    scratch.innerHTML = finalHtml;
    const plainText = previewPlainText(scratch);
    if (dialogShown) {
      // Same reasoning as copyAllPreviewContent: the prepare phase (often
      // the slower of the two here, once image embedding is involved) has
      // long since burned through the click's user activation.
      this.armCopyReady(() => this.writeRichClipboard(finalHtml, plainText, imageCount));
      return;
    }
    const outcome = await this.writeRichClipboard(finalHtml, plainText, imageCount);
    this.finishCopyNotification(false, outcome);
  }

  /**
   * Writes an HTML+plain-text `ClipboardItem` when the browser supports it,
   * falling back to a plain-text-only `writeText` (same as
   * `copyPreviewSelection`, which reports itself as "Plain text") when it
   * doesn't, or if the rich write itself throws (e.g. a payload too large
   * for the OS clipboard) — either way the user ends up with *something* on
   * their clipboard rather than nothing. Returns the confirmation message
   * for the caller to show (see `finishCopyNotification`), naming the
   * actual MIME type that ended up on the clipboard ("HTML" for a
   * successful rich write, "Plain text" for the fallback) so the user knows
   * what they're about to paste — `imageCount` only adds to the "HTML"
   * wording, since even a rich write with zero images is still HTML, not
   * plain text.
   */
  private async writeRichClipboard(html: string, plainText: string, imageCount: number): Promise<{ message: string } | { error: string } | null> {
    const clipboard = this.editorClipboard();
    const view = this.elPreviewContent.ownerDocument.defaultView;
    const ClipboardItemCtor = (view as (Window & { ClipboardItem?: typeof ClipboardItem }) | undefined)?.ClipboardItem;
    if (clipboard && ClipboardItemCtor && 'write' in clipboard) {
      try {
        const item = new ClipboardItemCtor({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plainText], { type: 'text/plain' })
        });
        // A document with thousands of repeated images (e.g. an avatar
        // reused across every row of a chat export) can build a payload
        // well over 100MB, since each occurrence embeds its own full copy
        // — the clipboard format has no way to reference a shared resource.
        // 30s is generous for a legitimate slow write; the real purpose is
        // making sure this can't hang forever with the dialog stuck mid-copy.
        await this.withTimeout(clipboard.write([item]), this.clipboardWriteTimeoutMs, 'Clipboard write timed out.');
        return {
          message: imageCount > 0
            ? `Formatted text with ${imageCount} image${imageCount === 1 ? '' : 's'} copied to clipboard`
            : 'Formatted text copied to clipboard'
        };
      } catch (error) {
        this.options.onFailed?.(error);
        // Fall through to the plain-text fallback rather than surfacing
        // this error directly — if that also fails, its error is more
        // relevant (it's the one actually blocking the user from getting
        // anything at all), and the plain-text path already reports this
        // one to onFailed for anyone watching that.
      }
    }
    return await this.copyPreviewSelection(plainText);
  }

  /**
   * Mounts every chunk from `state.cursor` onward, yielding to a fresh
   * animation frame between batches (unlike the sentinel path's rAF-time-
   * budgeted-per-batch loop, this has no viewport to wait on — it has to
   * plow through the whole rest of the document, so the explicit yield is
   * what keeps a huge draw from locking up the tab while it does). Stops
   * early if `signal` aborts, a newer render generation supersedes this one,
   * or the chunk state's own render context aborts.
   *
   * Deliberately uses `renderAndMountChunkBatch` instead of `mountChunkBatch`
   * and defers image hydration until the whole drain finishes, running it
   * once over every image the drain mounted, instead of once per batch:
   * Copy All only needs the mounted chunks' *text* (`elPreviewContent
   * .textContent`, which images never contribute to), so there's no reason
   * to wait on `hydrateImages`' async image resolution at all here — and
   * racing through batches as fast as this loop can while each one fires
   * its own independent, un-awaited `hydrateImages` background loop (as
   * `mountChunkBatch` does for the scroll-paced callers, where that's fine —
   * scrolling naturally rate-limits how many can ever be in flight at once)
   * lets dozens of those loops pile up concurrently on an image-heavy
   * document, each spending its own `CHUNK_BUDGET_MS` in the same frame —
   * measured 100-200ms frame gaps on a 15,000-image document. One combined
   * pass over every image at the end avoids the pile-up entirely, without
   * making Copy All wait on it.
   */
  private async drainRemainingChunks(
    state: NonNullable<MdzipWorkspaceView['chunkedRenderState']>,
    onProgress: (done: number, total: number) => void,
    signal: AbortSignal,
    stopAfterRecordIndex?: number
  ): Promise<void> {
    const { records, context, generation, animateImageHydration } = state;
    // Draining is instead of the scroll-driven continuation, not alongside
    // it — tearing down any armed sentinel first stops the two from racing
    // and double-mounting the same chunk.
    state.sentinelHandle?.destroy();
    if (this.chunkedRenderState?.generation === generation) {
      this.chunkedRenderState.sentinelHandle = null;
      // Same race the `mounting` field guards against elsewhere: an edit
      // landing mid-drain must not reconcile against a cursor this loop is
      // actively advancing out from under it.
      this.chunkedRenderState.mounting = true;
    }

    const allPending: { image: HTMLImageElement; source: string }[] = [];
    try {
      while (
        this.chunkedRenderState?.generation === generation
        && this.chunkedRenderState.cursor < records.length
        && (stopAfterRecordIndex === undefined || this.chunkedRenderState.cursor <= stopAfterRecordIndex)
      ) {
        if (signal.aborted || generation !== this.previewGeneration || context.signal.aborted) return;
        const cursor = this.chunkedRenderState.cursor;
        const { cursor: newCursor, mountedRoots } = await this.renderAndMountChunkBatch(records, cursor, context, generation);
        if (generation !== this.previewGeneration || context.signal.aborted) return;
        allPending.push(...this.collectPendingImages(mountedRoots, context, generation, animateImageHydration));
        this.recordChunkProgress(generation, records, newCursor);
        onProgress(newCursor, records.length);
        if (signal.aborted) return;
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
    } finally {
      if (this.chunkedRenderState?.generation === generation) {
        this.chunkedRenderState.mounting = false;
      }
      if (generation === this.previewGeneration && !context.signal.aborted) {
        this.hydrateImages(allPending, context, generation, animateImageHydration, NO_SETTLE);
      }
    }
  }

  // Inserts a fenced code block, carrying the chosen language as the fence info
  // string. An empty language produces a plain ```` ``` ```` block.
  private insertCodeBlock(language: string): void {
    if (!this.canExecuteCommand('code-block')) {
      return;
    }
    this.wrapSelection(`\`\`\`${language}\n`, '\n```', 'code');
  }

  // Strips common Markdown formatting from the selection: leading block markers
  // (headings, blockquotes, list bullets) per line, then inline emphasis,
  // highlight, and code spans. Heuristic by nature — it targets the markers the
  // editor itself produces rather than parsing the full grammar.
  private clearSelectionFormatting(): void {
    const editor = this.cmEditor;
    const snapshot = this.workspace?.snapshot();
    if (!editor || !snapshot || snapshot.mode === 'read-only') {
      return;
    }
    const selection = editor.state.selection.main;
    if (selection.empty) {
      return;
    }
    const cleared = editor.state.sliceDoc(selection.from, selection.to)
      .split('\n')
      .map((line) => line
        .replace(/^(\s*)#{1,6}\s+/, '$1')
        .replace(/^(\s*)>\s?/, '$1')
        .replace(/^(\s*)(?:[-*+]|\d+\.)\s+/, '$1'))
      .join('\n')
      .replace(/<\/?mark>/gi, '')
      .replace(/(\*\*|__)(.*?)\1/g, '$2')
      .replace(/(\*|_)(.*?)\1/g, '$2')
      .replace(/~~(.*?)~~/g, '$1')
      .replace(/==(.*?)==/g, '$1')
      .replace(/`([^`]*)`/g, '$1');
    editor.dispatch({
      changes: { from: selection.from, to: selection.to, insert: cleared },
      selection: { anchor: selection.from, head: selection.from + cleared.length }
    });
  }

  private editorClipboard(): Clipboard | undefined {
    return this.elRoot.ownerDocument.defaultView?.navigator?.clipboard;
  }

  // Renders a single-letter shortcut for the host platform: ⌘X on macOS,
  // Ctrl+X elsewhere. Only used for bindings that genuinely fire (the native
  // clipboard keys and `defaultKeymap`'s select-all).
  private editorShortcut(key: string): string {
    const nav = this.elRoot.ownerDocument.defaultView?.navigator;
    const platform = (nav as { userAgentData?: { platform?: string } } | undefined)?.userAgentData?.platform
      ?? nav?.platform
      ?? '';
    return /mac|iphone|ipad|ipod/i.test(platform) ? `⌘${key}` : `Ctrl+${key}`;
  }

  private async copyEditorSelection(): Promise<void> {
    const editor = this.cmEditor;
    if (!editor) {
      return;
    }
    const selection = editor.state.selection.main;
    if (selection.empty) {
      return;
    }
    try {
      await this.editorClipboard()?.writeText(editor.state.sliceDoc(selection.from, selection.to));
    } catch (error) {
      this.options.onFailed?.(error);
    }
    editor.focus();
  }

  private async cutEditorSelection(): Promise<void> {
    const editor = this.cmEditor;
    const snapshot = this.workspace?.snapshot();
    if (!editor || !snapshot || snapshot.mode === 'read-only') {
      return;
    }
    const selection = editor.state.selection.main;
    if (selection.empty) {
      return;
    }
    try {
      await this.editorClipboard()?.writeText(editor.state.sliceDoc(selection.from, selection.to));
    } catch (error) {
      this.options.onFailed?.(error);
      return;
    }
    editor.dispatch({
      changes: { from: selection.from, to: selection.to, insert: '' },
      selection: { anchor: selection.from }
    });
    editor.focus();
  }

  private async pasteIntoEditor(): Promise<void> {
    const editor = this.cmEditor;
    const snapshot = this.workspace?.snapshot();
    if (!editor || !snapshot || snapshot.mode === 'read-only') {
      return;
    }
    let text: string | undefined;
    try {
      text = await this.editorClipboard()?.readText();
    } catch (error) {
      this.options.onFailed?.(error);
      return;
    }
    if (!text) {
      return;
    }
    const selection = editor.state.selection.main;
    editor.dispatch({
      changes: { from: selection.from, to: selection.to, insert: text },
      selection: { anchor: selection.from + text.length }
    });
    editor.focus();
  }

  private applyMarkdownFormat(format: Exclude<MdzipEditorCommand, 'insert-image'>): void {
    const editor = this.cmEditor;
    const snapshot = this.workspace?.snapshot();
    if (!editor || !snapshot || snapshot.mode === 'read-only' || snapshot.currentPathType !== 'markdown') {
      return;
    }

    switch (format) {
      case 'bold':
        this.wrapSelection('**', '**', 'bold text');
        break;
      case 'italic':
        this.wrapSelection('_', '_', 'italic text');
        break;
      case 'strikethrough':
        this.wrapSelection('~~', '~~', 'strikethrough text');
        break;
      case 'highlight':
        this.wrapSelection('<mark>', '</mark>', 'highlighted text');
        break;
      case 'paragraph':
        this.setSelectedLinePrefix('', /^(#{1,6})\s+/);
        break;
      case 'heading-1':
      case 'heading-2':
      case 'heading-3':
      case 'heading-4':
      case 'heading-5':
      case 'heading-6':
        this.setSelectedLinePrefix(
          `${'#'.repeat(Number(format.at(-1)))} `,
          /^(#{1,6})\s+/
        );
        break;
      case 'bullet-list':
        this.prefixSelectedLines('- ', /^(\s*)[-*+]\s+/);
        break;
      case 'ordered-list':
        this.numberSelectedLines();
        break;
      case 'inline-code':
        this.wrapSelection('`', '`', 'code');
        break;
      case 'code-block':
        this.wrapSelection('```\n', '\n```', 'code');
        break;
      case 'blockquote':
        this.prefixSelectedLines('> ', /^(\s*)>\s?/);
        break;
      case 'insert-line-break':
        this.insertLineBreak();
        break;
      case 'link':
        this.insertMarkdownLink();
        break;
      default:
        return;
    }
  }

  private renderFormattingControls(): void {
    const formatting = this.controlPolicy.formatting;
    const visibility: Record<string, boolean> = {
      bold: formatting.bold,
      italic: formatting.italic,
      strikethrough: formatting.strikethrough,
      headings: formatting.headings.length > 0,
      bulletList: formatting.bulletList,
      orderedList: formatting.orderedList,
      code: formatting.inlineCode || formatting.codeBlock,
      blockquote: formatting.blockquote,
      lineBreak: formatting.lineBreak,
      link: formatting.link,
      image: formatting.image
    };
    // Formatting only applies to Markdown; the whitespace toggle to any text the editor shows.
    for (const key of Object.keys(visibility)) {
      visibility[key] = visibility[key]! && this.formattingShown;
    }
    visibility['whitespace'] = this.whitespaceControlShown;
    visibility['formatJson'] = this.formatJsonShown;

    this.elEditToolbar.querySelectorAll<HTMLElement>('[data-format-control]').forEach((element) => {
      element.hidden = !visibility[element.dataset['formatControl'] ?? ''];
    });
    this.elEditToolbar.querySelectorAll<HTMLElement>('[data-heading-level]').forEach((element) => {
      const level = Number(element.dataset['headingLevel']) as MdzipHeadingLevel;
      element.hidden = !formatting.headings.includes(level);
    });
    this.elEditToolbar.querySelector<HTMLElement>('[data-code-kind="inline"]')!.hidden =
      !formatting.inlineCode;
    this.elEditToolbar.querySelector<HTMLElement>('[data-code-kind="block"]')!.hidden =
      !formatting.codeBlock;

    const groups = Array.from(this.elEditToolbar.querySelectorAll<HTMLElement>('.edit-toolbar-group'));
    groups.forEach((group) => {
      group.hidden = !Array.from(group.children).some(
        child => child instanceof HTMLElement && !child.hidden && child.matches('[data-format-control]')
      );
    });
    this.elEditToolbar.querySelectorAll<HTMLElement>('.edit-toolbar-divider').forEach((divider, index) => {
      const hasVisibleBefore = groups.slice(0, index + 1).some(group => !group.hidden);
      const hasVisibleAfter = groups.slice(index + 1).some(group => !group.hidden);
      divider.hidden = !hasVisibleBefore || !hasVisibleAfter;
    });
  }

  private toggleFormatMenu(toggle: HTMLButtonElement): void {
    const menu = toggle.nextElementSibling as HTMLElement | null;
    const willOpen = toggle.getAttribute('aria-expanded') !== 'true';
    this.closeFormatMenus();
    if (!menu || !willOpen) {
      return;
    }
    toggle.setAttribute('aria-expanded', 'true');
    menu.hidden = false;
    menu.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  }

  private closeFormatMenus(): void {
    this.elEditToolbar
      .querySelectorAll<HTMLButtonElement>('[data-format-menu-toggle][aria-expanded="true"]')
      .forEach(toggle => toggle.setAttribute('aria-expanded', 'false'));
    this.elEditToolbar
      .querySelectorAll<HTMLElement>('[data-format-menu]')
      .forEach(menu => { menu.hidden = true; });
  }

  private wrapSelection(prefix: string, suffix: string, placeholder: string): void {
    const editor = this.cmEditor;
    if (!editor) {
      return;
    }
    const selection = editor.state.selection.main;
    const selectedText = editor.state.sliceDoc(selection.from, selection.to);
    const content = selectedText || placeholder;
    const insert = `${prefix}${content}${suffix}`;
    const anchor = selection.from + prefix.length;
    editor.dispatch({
      changes: { from: selection.from, to: selection.to, insert },
      selection: { anchor, head: anchor + content.length },
      scrollIntoView: true
    });
    editor.focus();
  }

  private insertMarkdownLink(): void {
    const editor = this.cmEditor;
    if (!editor) {
      return;
    }
    const selection = editor.state.selection.main;
    const selectedText = editor.state.sliceDoc(selection.from, selection.to);
    const linkText = selectedText || 'link text';
    const urlPlaceholder = 'url';
    const insert = `[${linkText}](${urlPlaceholder})`;
    const anchor = selection.from + linkText.length + 3;
    editor.dispatch({
      changes: { from: selection.from, to: selection.to, insert },
      selection: { anchor, head: anchor + urlPlaceholder.length },
      scrollIntoView: true
    });
    editor.focus();
  }

  private insertLineBreak(): void {
    const editor = this.cmEditor;
    if (!editor) {
      return;
    }
    const selection = editor.state.selection.main;
    const insert = '<br>\n';
    editor.dispatch({
      changes: { from: selection.from, to: selection.to, insert },
      selection: { anchor: selection.from + insert.length },
      scrollIntoView: true
    });
    editor.focus();
  }

  private prefixSelectedLines(prefix: string, existingPrefix: RegExp): void {
    const editor = this.cmEditor;
    if (!editor) {
      return;
    }
    const selection = editor.state.selection.main;
    const firstLine = editor.state.doc.lineAt(selection.from);
    const lastLine = editor.state.doc.lineAt(selection.to);
    const text = editor.state.sliceDoc(firstLine.from, lastLine.to);
    const lines = text.split('\n');
    const allPrefixed = lines.every(line => existingPrefix.test(line) && line.match(existingPrefix)?.[0]);
    const insert = lines.map((line) => {
      const withoutExisting = line.replace(existingPrefix, '$1');
      return allPrefixed ? withoutExisting : `${prefix}${withoutExisting}`;
    }).join('\n');

    editor.dispatch({
      changes: { from: firstLine.from, to: lastLine.to, insert },
      selection: { anchor: firstLine.from, head: firstLine.from + insert.length },
      scrollIntoView: true
    });
    editor.focus();
  }

  private numberSelectedLines(): void {
    const editor = this.cmEditor;
    if (!editor) {
      return;
    }
    const selection = editor.state.selection.main;
    const firstLine = editor.state.doc.lineAt(selection.from);
    const lastLine = editor.state.doc.lineAt(selection.to);
    const text = editor.state.sliceDoc(firstLine.from, lastLine.to);
    const lines = text.split('\n');
    const orderedPrefix = /^(\s*)\d+[.)]\s+/;
    const nonEmptyLines = lines.filter(line => line.trim().length > 0);
    const allNumbered = nonEmptyLines.length > 0 && nonEmptyLines.every(line => orderedPrefix.test(line));
    let number = 1;
    const insert = lines.map((line) => {
      if (!line.trim()) {
        return line;
      }
      const match = line.match(orderedPrefix);
      const indent = match?.[1] ?? line.match(/^\s*/)?.[0] ?? '';
      const content = match ? line.slice(match[0].length) : line.slice(indent.length);
      if (allNumbered) {
        return `${indent}${content}`;
      }
      return `${indent}${number++}. ${content}`;
    }).join('\n');

    editor.dispatch({
      changes: { from: firstLine.from, to: lastLine.to, insert },
      selection: { anchor: firstLine.from, head: firstLine.from + insert.length },
      scrollIntoView: true
    });
    editor.focus();
  }

  private setSelectedLinePrefix(prefix: string, existingPrefix: RegExp): void {
    const editor = this.cmEditor;
    if (!editor) {
      return;
    }
    const selection = editor.state.selection.main;
    const firstLine = editor.state.doc.lineAt(selection.from);
    const lastLine = editor.state.doc.lineAt(selection.to);
    const text = editor.state.sliceDoc(firstLine.from, lastLine.to);
    const insert = text.split('\n')
      .map(line => `${prefix}${line.replace(existingPrefix, '')}`)
      .join('\n');

    editor.dispatch({
      changes: { from: firstLine.from, to: lastLine.to, insert },
      selection: { anchor: firstLine.from, head: firstLine.from + insert.length },
      scrollIntoView: true
    });
    editor.focus();
  }

  private async notifyChanged(
    event: MdzipDocumentChangeEvent,
    { reportBytes = true }: { reportBytes?: boolean } = {}
  ): Promise<void> {
    if (!this.workspace) {
      return;
    }
    try {
      const snapshot = event.snapshot;
      // Manifest-only changes are delegated to onManifestChanged when the
      // host registered it: exporting bytes here would force a full archive
      // rebuild on workspaces opened without archiveBytes.
      const delegatedToManifestHandler = this.options.onManifestChanged
        && event.changes.length === 1
        && event.changes[0] === 'manifest';
      // Opening another path changes nothing in the archive, so there are no
      // new bytes to report. Exporting anyway rebuilt the whole archive on
      // every navigation when opened without archiveBytes — reading every
      // lazy document's text first (752 host round-trips on a 153MB archive,
      // which starved the one read the user actually asked for).
      const selectionOnly = event.changes.every((change) => change === 'selection');
      if (this.options.onChanged && reportBytes && !delegatedToManifestHandler && !selectionOnly) {
        const bytes = await this.workspace.exportBytes();
        this.options.onChanged(bytes, snapshot);
      }
      this.options.onWorkspaceChanged?.(event);
      if (event.changes.includes('document')) {
        this.options.onDocumentChanged?.(event);
      }
      if (event.changes.includes('asset')) {
        this.options.onAssetChanged?.(event);
      }
      if (event.changes.includes('manifest')) {
        this.options.onManifestChanged?.(event);
      }
      this.options.onSnapshotChanged?.(snapshot);
      this.options.onDirtyChanged?.(snapshot);
      this.options.onValidationChanged?.(snapshot);
      if (event.changes.includes('selection')) {
        this.options.onSelectionChanged?.(snapshot);
      }
    } catch (error) {
      this.options.onFailed?.(error);
    }
  }

  private initialWorkspaceEvent(snapshot: MdzipWorkspaceSnapshot): MdzipDocumentChangeEvent {
    return {
      reason: 'reload',
      changes: ['workspace'],
      snapshot
    };
  }

  private setZoom(value: number): void {
    this.zoom = Math.max(0.5, Math.min(2.5, Math.round(value * 100) / 100));
    this.render();
    // render() only updates the --mdz-zoom CSS variable; CodeMirror caches
    // gutter/line-block heights from its own measure pass and has no way to
    // observe a custom-property change (font-size grows but the scroller's
    // own outer box doesn't, so no ResizeObserver fires either). Without
    // this, gutter row heights stay pinned to their pre-zoom pixel values
    // while .cm-line rows reflow normally, drifting the two further apart
    // with every line.
    this.cmEditor?.requestMeasure();
  }

  /**
   * Sets the active color scheme after construction.
   *
   * Use for host-driven theme synchronization — e.g. a VS Code webview
   * reacting to `data-vscode-theme-kind` changes via MutationObserver — so the
   * editor follows the host theme without being recreated (recreation would
   * destroy the CodeMirror instance and lose unsaved edits). No-op when the
   * scheme is unchanged. `'system'` follows the operating system's setting
   * from then on. Does not fire `onColorSchemeChanged` or
   * `onColorSchemePreferenceChanged`, which only report choices made in the
   * built-in toolbar menu.
   */
  public setColorScheme(colorScheme: MdzipColorSchemePreference): void {
    const next = this.resolveColorScheme(colorScheme);
    if (this.colorSchemePreference === colorScheme && this.colorScheme === next) {
      return;
    }
    this.colorSchemePreference = colorScheme;
    this.colorScheme = next;
    this.render();
  }

  /**
   * Sets what the menu's System choice follows: the host theme in `source`
   * (its current scheme, and optionally the choice's name and icon), or the
   * operating system's setting again with `null`. Call it whenever the host
   * theme changes; while System is chosen the preview switches with it,
   * keeping the rendered preview in place. Like `setColorScheme`, it fires
   * no change callbacks.
   */
  public setSystemColorScheme(source: MdzipSystemColorScheme | null): void {
    this.systemColorSource = source;
    this.colorScheme = this.resolveColorScheme(this.colorSchemePreference);
    this.render();
  }

  /** The light/dark scheme a choice means right now; `'system'` reads the host theme or the OS setting. */
  private resolveColorScheme(preference: MdzipColorSchemePreference): MdzipColorScheme {
    if (preference !== 'system') {
      return preference;
    }
    if (this.systemColorSource) {
      return this.systemColorSource.colorScheme;
    }
    return this.systemColorSchemeQuery?.matches ? 'dark' : 'light';
  }

  private themeMenuItems(): Array<[HTMLButtonElement, MdzipColorSchemePreference]> {
    return [
      [this.elLightThemeBtn, 'light'],
      [this.elDarkThemeBtn, 'dark'],
      [this.elSystemThemeBtn, 'system']
    ];
  }

  /** Arrow keys cycle focus through a toolbar menu's items. */
  private moveMenuFocus(e: KeyboardEvent, buttons: HTMLButtonElement[]): void {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
      return;
    }
    e.preventDefault();
    const current = buttons.indexOf(this.elRoot.ownerDocument.activeElement as HTMLButtonElement);
    const step = e.key === 'ArrowDown' ? 1 : -1;
    buttons[(current + step + buttons.length) % buttons.length].focus();
  }

  private widthMenuItems(): Array<[HTMLButtonElement, MdzipPreviewWidthChoice]> {
    return Array.from(this.elWidthPopover.querySelectorAll<HTMLButtonElement>('[data-width]'))
      .map((button) => [button, button.dataset['width'] as MdzipPreviewWidthChoice]);
  }

  /** The menu choice matching the current width, or null for a custom pixel width. */
  private previewWidthChoice(): MdzipPreviewWidthChoice | null {
    if (this.previewMaxWidth === undefined) {
      return 'default';
    }
    return typeof this.previewMaxWidth === 'number' ? null : this.previewMaxWidth;
  }

  /**
   * A choice's label: its own width (base width times zoom) and, when `measure`
   * is set and the preview pane is narrower than that, the width it fits to.
   * Full Width has no number: it is always the pane's width.
   */
  private previewWidthLabel(choice: MdzipPreviewWidthChoice, measure: boolean): string {
    if (choice === 'full') {
      return PREVIEW_WIDTH_LABELS[choice];
    }
    const width = Math.round(PREVIEW_MAX_WIDTH_ALIASES[choice] * this.zoom);
    const pane = measure ? this.elPreviewPane.clientWidth : 0;
    const fit = pane > 0 && pane < width ? `, fits to ${pane} px` : '';
    return `${PREVIEW_WIDTH_LABELS[choice]} (${width} px${fit})`;
  }

  /** Labels each width menu item, and the button, with the pixel width it gives. */
  private updateWidthLabels(measure: boolean): void {
    for (const [button, choice] of this.widthMenuItems()) {
      const label = this.previewWidthLabel(choice, measure);
      setTooltip(button, label);
      button.setAttribute('aria-label', label);
    }
    const choice = this.previewWidthChoice();
    const label = `Page width: ${choice ? this.previewWidthLabel(choice, measure) : `${this.previewMaxWidth as number} px`}`;
    setTooltip(this.elWidthMenuBtn, label);
    this.elWidthMenuBtn.setAttribute('aria-label', label);
  }

  private choosePreviewWidthFromMenu(choice: MdzipPreviewWidthChoice): void {
    const changed = this.previewWidthChoice() !== choice;
    this.previewMaxWidth = choice;
    this.closeWidthMenu(true);
    if (changed) {
      this.options.onPreviewWidthChanged?.(choice);
    }
  }

  /** Closes the page-width menu; `refocus` returns focus to its button (keyboard use). */
  private closeWidthMenu(refocus: boolean): void {
    this.widthMenuOpen = false;
    this.render();
    if (refocus) {
      this.elWidthMenuBtn.focus();
    }
  }

  private chooseColorSchemeFromMenu(preference: MdzipColorSchemePreference): void {
    this.setColorSchemeFromToolbar(preference);
    this.closeThemeMenu(true);
  }

  /** Closes the color scheme menu; `refocus` returns focus to its button (keyboard use). */
  private closeThemeMenu(refocus: boolean): void {
    if (!this.themeMenuOpen) {
      return;
    }
    this.themeMenuOpen = false;
    this.render();
    if (refocus) {
      this.elThemeMenuBtn.focus();
    }
  }

  private setColorSchemeFromToolbar(preference: MdzipColorSchemePreference): void {
    if (this.colorSchemePreference === preference) {
      return;
    }
    const before = this.colorScheme;
    this.setColorScheme(preference);
    this.options.onColorSchemePreferenceChanged?.(preference);
    if (this.colorScheme !== before) {
      this.options.onColorSchemeChanged?.(this.colorScheme);
    }
  }

  /** The layout showing: `'source'` (Edit), `'split'` or `'preview'` (View). */
  public get layoutMode(): MdzipWorkspaceLayout {
    return this.layout;
  }

  /**
   * Switches to Edit (`'source'`), Split or View (`'preview'`), as the
   * toolbar's buttons do, for example to show an imported document in View.
   * A file that can't be shown that way gets the nearest layout it can.
   */
  public async setLayout(requested: MdzipWorkspaceLayout): Promise<void> {
    const snapshot = this.workspace?.snapshot();
    this.layout = snapshot ? this.validLayoutForSnapshot(requested, snapshot) : requested;
    await this.ensureCmEditor();
    this.render();
  }

  private navMenuTargetFromElement(element: HTMLElement | null): MdzipNavMenuTarget | null {
    const snapshot = this.workspace?.snapshot();
    if (!snapshot || snapshot.sourceFormat !== 'mdz' || !element) {
      return null;
    }
    const navFile = element.closest<HTMLElement>('[data-nav-path]');
    if (navFile) {
      return this.fileMenuTarget(navFile.getAttribute('data-nav-path')!, snapshot);
    }
    const directory = element.closest<HTMLElement>('details[data-nav-dir]');
    if (directory) {
      return { kind: 'directory', path: directory.getAttribute('data-nav-dir') ?? '' };
    }
    return { kind: 'directory', path: '' };
  }

  private fileMenuTarget(path: string, snapshot: MdzipWorkspaceSnapshot): MdzipNavMenuTarget | null {
    const entry = snapshot.content.paths.find((item) => samePath(item.path, path));
    if (!entry) {
      return null;
    }
    return {
      kind: 'file',
      path: entry.path,
      orphaned: snapshot.content.orphanedAssetPaths
        .some((orphan) => samePath(orphan, entry.path)),
      isMarkdown: entry.isMarkdown,
      isEntryPoint: samePath(entry.path, snapshot.content.entryPoint),
      isImage: entry.isImage,
      isManifest: isMdzipManifestPath(entry.path)
    };
  }

  private showNavMenuForPath(path: string, event: Event): void {
    const snapshot = this.workspace?.snapshot();
    const target = snapshot ? this.fileMenuTarget(path, snapshot) : null;
    if (target) {
      this.showNavMenu(target, event);
    }
  }

  private showNavMenu(target: MdzipNavMenuTarget, event: Event): void {
    const snapshot = this.workspace?.snapshot();
    if (!snapshot || this.navMenuItems(target, snapshot).length === 0) {
      return;
    }
    const bounds = (event.target as HTMLElement | null)?.getBoundingClientRect();
    const clientX = event instanceof MouseEvent ? event.clientX : (bounds?.left ?? 0);
    const clientY = event instanceof MouseEvent ? event.clientY : (bounds?.bottom ?? 0);
    this.contextMenuState = { kind: 'nav', target, x: clientX, y: clientY };
    this.render();
  }

  // Items for the nav context menu; null entries render as separators.
  private navMenuItems(
    target: MdzipNavMenuTarget,
    snapshot: MdzipWorkspaceSnapshot
  ): Array<MdzipNavMenuItem | null> {
    const canMutate = this.allowFileActions(snapshot);
    if (target.kind === 'selection') {
      return this.extractMenuItems('many', false);
    }
    if (target.kind === 'directory') {
      const hasFiles = this.collectExtractPaths({ files: [], folders: [target.path] }, snapshot).length > 0;
      const extract = hasFiles ? this.extractMenuItems('many', target.path === '') : [];
      if (!canMutate) {
        return extract;
      }
      return [
        { action: 'new-file', label: 'New .md File' },
        { action: 'new-folder', label: 'New Folder' },
        null,
        { action: 'add-files', label: 'Add Files…' },
        ...(extract.length ? [null, ...extract] : [])
      ];
    }

    const hostItems = this.fileActionItems(target);
    if (target.isManifest) {
      return [...hostItems, ...(hostItems.length ? [null] : []), ...this.extractMenuItems('one', false)];
    }

    const groups: Array<Array<MdzipNavMenuItem>> = [];
    if (canMutate) {
      const stateGroup: MdzipNavMenuItem[] = [];
      if (target.isMarkdown && !target.isEntryPoint) {
        stateGroup.push({ action: 'set-entry-point', label: 'Set as Entry Point' });
      }
      if (target.isImage) {
        const cover = snapshot.content.manifest?.cover;
        stateGroup.push(cover && samePath(cover.replace(/^\.\//, ''), target.path)
          ? { action: 'remove-cover', label: 'Remove Cover Image' }
          : { action: 'set-cover', label: 'Set as Cover Image' });
      }
      if (stateGroup.length > 0) {
        groups.push(stateGroup);
      }
    }
    groups.push([{
      action: 'copy-link',
      label: target.isImage ? 'Copy Image Embed' : 'Copy Markdown Link'
    }]);
    if (canMutate) {
      const editGroup: MdzipNavMenuItem[] = [
        { action: 'rename', label: 'Rename…' },
        { action: 'duplicate', label: 'Duplicate' }
      ];
      if (!target.isMarkdown) {
        editGroup.push({ action: 'replace', label: 'Replace…' });
      }
      groups.push(editGroup);
    }
    if (hostItems.length > 0) {
      groups.push(hostItems);
    }
    groups.push(this.extractMenuItems('one', false));
    if (canMutate && !target.isEntryPoint) {
      groups.push([{
        action: 'delete',
        label: target.orphaned ? 'Delete Orphaned Asset' : 'Delete…'
      }]);
    }

    return groups.flatMap((group, index) => index === 0 ? group : [null, ...group]);
  }

  /**
   * Taking files out of the archive: **Extract…** where the host writes
   * them (`onExtractFiles`), else **Download** for one file, and for several
   * **Download as ZIP** plus **Extract to Folder…** where the browser can
   * write to a folder.
   */
  private extractMenuItems(count: 'one' | 'many', all: boolean): MdzipNavMenuItem[] {
    if (this.options.onExtractFiles) {
      return [{ action: 'extract', label: all ? 'Extract All…' : 'Extract…' }];
    }
    if (count === 'one') {
      return [{ action: 'download', label: 'Download' }];
    }
    const items: MdzipNavMenuItem[] = [{ action: 'download-zip', label: all ? 'Download All as ZIP' : 'Download as ZIP' }];
    const win = this.elRoot.ownerDocument.defaultView as (Window & { showDirectoryPicker?: unknown }) | null;
    if (typeof win?.showDirectoryPicker === 'function') {
      items.push({ action: 'extract-folder', label: all ? 'Extract All to Folder…' : 'Extract to Folder…' });
    }
    return items;
  }

  /** Menu items for the host's {@link MdzipFileAction}s that apply to this file. */
  private fileActionItems(target: Extract<MdzipNavMenuTarget, { kind: 'file' }>): MdzipNavMenuItem[] {
    const file = fileActionTarget(target);
    return (this.options.hostFileActions ?? [])
      .filter((item) => item.appliesTo?.(file) ?? true)
      .map((item) => ({ action: `${HOST_FILE_ACTION_PREFIX}${item.id}`, label: fileActionLabel(item, file) }));
  }

  private async handleNavMenuAction(action: string): Promise<void> {
    const state = this.contextMenuState;
    this.contextMenuState = null;
    this.render();
    if (!state || state.kind !== 'nav') {
      return;
    }
    const target = state.target;
    try {
      switch (action) {
        case 'new-file':
          if (target.kind === 'directory') {
            this.openNameDialog({ mode: 'new-file', dir: target.path, value: 'untitled.md' });
          }
          break;
        case 'new-folder':
          if (target.kind === 'directory') {
            this.openNameDialog({ mode: 'new-folder', dir: target.path, value: 'new-folder' });
          }
          break;
        case 'add-files':
          if (target.kind === 'directory') {
            this.pendingAddFilesDir = target.path;
            this.elAddFilesInput.click();
          }
          break;
        case 'rename':
          if (target.kind === 'file') {
            this.openNameDialog({ mode: 'rename', oldPath: target.path, value: target.path });
          }
          break;
        case 'delete':
          if (target.kind === 'file') {
            if (target.orphaned) {
              await this.deleteFile(target.path);
            } else {
              this.deleteDialogState = { path: target.path };
              this.render();
            }
          }
          break;
        case 'set-entry-point':
          if (target.kind === 'file') {
            await this.workspace?.setEntryPoint(target.path);
            this.render();
          }
          break;
        case 'set-cover':
          if (target.kind === 'file') {
            await this.workspace?.setCoverImage(target.path);
            this.render();
          }
          break;
        case 'remove-cover':
          await this.workspace?.setCoverImage(null);
          this.render();
          break;
        case 'copy-link':
          if (target.kind === 'file') {
            await this.copyMarkdownLink(target);
          }
          break;
        case 'download':
          if (target.kind === 'file') {
            await this.downloadArchiveFile(target.path);
          }
          break;
        case 'extract':
        case 'download-zip':
        case 'extract-folder':
          await this.extractNavTarget(target, action);
          break;
        case 'duplicate':
          if (target.kind === 'file') {
            await this.duplicateFile(target.path);
          }
          break;
        case 'replace':
          if (target.kind === 'file') {
            this.pendingReplacePath = target.path;
            this.elReplaceInput.click();
          }
          break;
        default:
          if (action.startsWith(HOST_FILE_ACTION_PREFIX) && target.kind === 'file') {
            const id = action.slice(HOST_FILE_ACTION_PREFIX.length);
            const item = (this.options.hostFileActions ?? []).find((candidate) => candidate.id === id);
            await item?.run(fileActionTarget(target));
          }
          break;
      }
    } catch (error) {
      this.options.onFailed?.(error);
    }
  }

  private openNameDialog(state: { mode: MdzipNameDialogMode; dir?: string; oldPath?: string; value: string }): void {
    this.nameDialogState = {
      mode: state.mode,
      dir: state.dir ?? '',
      oldPath: state.oldPath ?? '',
      value: state.value,
      error: ''
    };
    this.render();
    requestAnimationFrame(() => {
      this.elNameInput.focus();
      const dot = state.mode === 'rename'
        ? -1
        : this.elNameInput.value.lastIndexOf('.');
      this.elNameInput.setSelectionRange(0, dot > 0 ? dot : this.elNameInput.value.length);
    });
  }

  // Returns '' when valid, otherwise the validation message to show.
  private validateNameDialog(state: { mode: MdzipNameDialogMode; dir: string; oldPath: string; value: string }): string {
    const snapshot = this.workspace?.snapshot();
    if (!snapshot) {
      return 'No workspace loaded.';
    }
    const value = state.value.trim();
    if (!value) {
      return 'Name cannot be empty.';
    }
    if (state.mode !== 'rename' && /[\\/]/.test(value)) {
      return 'Name cannot contain slashes.';
    }
    const fullPath = state.mode === 'rename'
      ? value
      : state.dir ? `${state.dir}/${value}` : value;
    const normalized = normalizeArchivePath(fullPath);
    if (!normalized) {
      return 'Not a valid archive path.';
    }
    if (normalized.toLowerCase() === 'manifest.json') {
      return 'That name is reserved for the package manifest.';
    }
    if (state.mode === 'new-folder') {
      return '';
    }
    const finalPath = state.mode === 'new-file' && !/\.[^/.]+$/.test(normalized)
      ? `${normalized}.md`
      : normalized;
    const collision = snapshot.content.paths.some((entry) =>
      entry.path.toLowerCase() === finalPath.toLowerCase()
      && entry.path.toLowerCase() !== state.oldPath.toLowerCase());
    if (collision) {
      return `"${finalPath}" already exists.`;
    }
    return '';
  }

  private async confirmNameDialog(): Promise<void> {
    const state = this.nameDialogState;
    if (!state) {
      return;
    }
    state.error = this.validateNameDialog(state);
    if (state.error) {
      this.render();
      return;
    }
    this.nameDialogState = null;
    const value = state.value.trim();
    try {
      if (state.mode === 'new-folder') {
        const folderPath = normalizeArchivePath(state.dir ? `${state.dir}/${value}` : value)!;
        this.pendingNewFolders.add(folderPath);
        this.render();
        return;
      }
      if (state.mode === 'new-file') {
        let path = normalizeArchivePath(state.dir ? `${state.dir}/${value}` : value)!;
        if (!/\.[^/.]+$/.test(path)) {
          path = `${path}.md`;
        }
        const baseName = path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
        await this.workspace?.addAsset(path, new TextEncoder().encode(`# ${baseName}\n`));
        await this.openPath(path);
        return;
      }
      // rename
      const renamed = await this.workspace?.renameFile(state.oldPath, value);
      if (!renamed) {
        this.nameDialogState = { ...state, error: 'Could not rename the file.' };
      }
      this.render();
    } catch (error) {
      this.render();
      this.options.onFailed?.(error);
    }
  }

  private async deleteFile(path: string): Promise<void> {
    try {
      await this.workspace?.removeFile(path);
      this.render();
    } catch (error) {
      this.options.onFailed?.(error);
    }
  }

  // Builds a `[name](relative/path)` (or `![…]` for images) reference from the
  // currently open document to an archive path.
  private markdownLinkSnippet(
    targetPath: string,
    isImage: boolean,
    snapshot: MdzipWorkspaceSnapshot
  ): string {
    const fromDir = snapshot.currentPath.includes('/')
      ? snapshot.currentPath.slice(0, snapshot.currentPath.lastIndexOf('/'))
      : '';
    const relative = relativeArchivePath(fromDir, targetPath);
    const encoded = relative.split('/').map(encodeURIComponent).join('/');
    const name = targetPath.slice(targetPath.lastIndexOf('/') + 1);
    return isImage ? `![${name}](${encoded})` : `[${name}](${encoded})`;
  }

  private async copyMarkdownLink(target: Extract<MdzipNavMenuTarget, { kind: 'file' }>): Promise<void> {
    const snapshot = this.workspace?.snapshot();
    if (!snapshot) {
      return;
    }
    const markdown = this.markdownLinkSnippet(target.path, target.isImage, snapshot);
    const clipboard = this.elRoot.ownerDocument.defaultView?.navigator.clipboard;
    if (!clipboard) {
      throw new Error('Clipboard access is unavailable in this context.');
    }
    await clipboard.writeText(markdown);
  }

  private canAcceptEditorDrop(): boolean {
    const snapshot = this.workspace?.snapshot();
    return Boolean(
      snapshot
      && this.cmEditor
      && snapshot.mode !== 'read-only'
      && snapshot.currentPathType === 'markdown'
    );
  }

  // Inserts a markdown link/image embed for a nav-tree file dropped onto the
  // editor, at the document position under the pointer.
  private insertArchiveLinkAtCoords(archivePath: string, x: number, y: number): void {
    const editor = this.cmEditor;
    const snapshot = this.workspace?.snapshot();
    if (!editor || !snapshot || snapshot.sourceFormat !== 'mdz') {
      return;
    }
    const entry = snapshot.content.paths.find((item) => samePath(item.path, archivePath));
    if (!entry || isMdzipManifestPath(entry.path)) {
      return;
    }
    const snippet = this.markdownLinkSnippet(entry.path, entry.isImage, snapshot);
    const pos = editor.posAtCoords({ x, y }) ?? editor.state.selection.main.head;
    editor.dispatch({
      changes: { from: pos, insert: snippet },
      selection: { anchor: pos + snippet.length }
    });
    editor.focus();
  }

  // An OS image file dropped onto the editor embeds it like a paste would,
  // anchored at the pointer position (or via the conversion dialog for plain
  // markdown sources).
  private async handleEditorImageDrop(file: File, x: number, y: number): Promise<void> {
    try {
      if (this.workspace?.sourceFormat === 'markdown') {
        this.requestMdzConversion({ kind: 'image-file', file, source: 'drop' });
        return;
      }
      const editor = this.cmEditor;
      if (editor) {
        const pos = editor.posAtCoords({ x, y });
        if (pos !== null) {
          editor.dispatch({ selection: { anchor: pos } });
        }
      }
      await this.insertImageFile(file, 'drop');
    } catch (error) {
      this.options.onFailed?.(error);
    }
  }

  private async downloadArchiveFile(path: string): Promise<void> {
    const bytes = await this.workspace?.readPathBytes(path);
    if (!bytes) {
      return;
    }
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const fileName = path.slice(path.lastIndexOf('/') + 1);
    this.downloadSavedBlob(new Blob([buffer]), fileName);
  }

  /**
   * The files of the archive as `{ path, bytes }`, for a host or a test to
   * write elsewhere (#69). Each path names a file, or a folder (with or
   * without a trailing `/`; `''` is the whole archive) whose files are all
   * included when `includeFolders` isn't false. `manifest.json` comes only
   * when named. In archive order, each file once; paths that match nothing
   * are skipped. Bytes are the file's current content, as Download gives.
   */
  public async extractFiles(
    paths: readonly string[],
    options: { includeFolders?: boolean } = {}
  ): Promise<MdzipExtractedFile[]> {
    const snapshot = this.workspace?.snapshot();
    if (!snapshot) {
      return [];
    }
    const files: string[] = [];
    const folders: string[] = [];
    for (const path of paths) {
      if (snapshot.content.paths.some((entry) => samePath(entry.path, path))) {
        files.push(path);
      } else if (options.includeFolders !== false) {
        folders.push(path.replace(/\/+$/, ''));
      }
    }
    return this.readExtractFiles(this.collectExtractPaths({ files, folders }, snapshot));
  }

  // The archive paths a selection covers, in archive order.
  private collectExtractPaths(selection: { files: string[]; folders: string[] }, snapshot: MdzipWorkspaceSnapshot): string[] {
    return snapshot.content.paths
      .map((entry) => entry.path)
      .filter((path) => selection.files.some((file) => samePath(file, path))
        || (!isMdzipManifestPath(path) && selection.folders.some((folder) => folder === '' || path.startsWith(`${folder}/`))));
  }

  private async readExtractFiles(paths: readonly string[]): Promise<MdzipExtractedFile[]> {
    const workspace = this.workspace;
    const files: MdzipExtractedFile[] = [];
    for (const path of paths) {
      const bytes = await workspace?.readPathBytes(path);
      if (bytes) {
        files.push({ path, bytes });
      }
    }
    return files;
  }

  private async extractNavTarget(target: MdzipNavMenuTarget, action: string): Promise<void> {
    const snapshot = this.workspace?.snapshot();
    if (!snapshot) {
      return;
    }
    const selection = target.kind === 'selection'
      ? { files: target.files, folders: target.folders }
      : target.kind === 'directory'
        ? { files: [], folders: [target.path] }
        : { files: [target.path], folders: [] };
    if (action === 'extract-folder') {
      // Ask for the folder first: the picker needs the click's user activation.
      await this.extractToPickedFolder(selection, snapshot);
      return;
    }
    const files = await this.readExtractFiles(this.collectExtractPaths(selection, snapshot));
    if (!files.length) {
      return;
    }
    if (action === 'extract') {
      await this.options.onExtractFiles?.({ files, selection });
      return;
    }
    const zippable: Zippable = {};
    for (const file of files) {
      // Pictures are compressed already.
      zippable[file.path] = [file.bytes, { level: /\.(png|jpe?g|gif|webp|avif|mp4|webm|zip|mdz)$/i.test(file.path) ? 0 : 6 }];
    }
    const zipped = zipSync(zippable);
    const buffer = zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength) as ArrayBuffer;
    const base = snapshot.fileName.replace(/\.[^.]+$/, '') || 'archive';
    const onlyFolder = selection.files.length === 0 && selection.folders.length === 1 && selection.folders[0] !== ''
      ? selection.folders[0].slice(selection.folders[0].lastIndexOf('/') + 1)
      : null;
    this.downloadSavedBlob(new Blob([buffer], { type: 'application/zip' }), `${onlyFolder ?? base}.zip`);
  }

  // Extract to Folder… in a browser that can write to one: keeps the archive
  // paths below the folder picked, and asks before replacing files.
  private async extractToPickedFolder(
    selection: { files: string[]; folders: string[] },
    snapshot: MdzipWorkspaceSnapshot
  ): Promise<void> {
    interface DirectoryHandle {
      name: string;
      getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryHandle>;
      getFileHandle(name: string, options?: { create?: boolean }): Promise<{
        createWritable(): Promise<{ write(data: Uint8Array): Promise<void>; close(): Promise<void> }>;
      }>;
    }
    const win = this.elRoot.ownerDocument.defaultView as (Window & {
      showDirectoryPicker?: (options?: { mode?: string; id?: string }) => Promise<DirectoryHandle>;
    }) | null;
    if (!win?.showDirectoryPicker) {
      return;
    }
    let root: DirectoryHandle;
    try {
      root = await win.showDirectoryPicker({ mode: 'readwrite', id: 'mdzip-extract' });
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') {
        return;
      }
      throw error;
    }
    const files = await this.readExtractFiles(this.collectExtractPaths(selection, snapshot));
    const folderOf = async (path: string, create: boolean): Promise<DirectoryHandle | null> => {
      let dir = root;
      for (const part of path.split('/').slice(0, -1)) {
        try {
          dir = await dir.getDirectoryHandle(part, { create });
        } catch {
          return null;
        }
      }
      return dir;
    };
    const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
    let existing = 0;
    for (const file of files) {
      const dir = await folderOf(file.path, false);
      if (dir && await dir.getFileHandle(nameOf(file.path)).then(() => true, () => false)) {
        existing += 1;
      }
    }
    if (existing > 0) {
      const ok = await this.askConfirm(
        'Replace Existing Files?',
        `${existing === 1 ? 'One file' : `${existing} files`} of the ${files.length} already ${existing === 1 ? 'exists' : 'exist'} in "${root.name}". Replace ${existing === 1 ? 'it' : 'them'}?`,
        'Replace'
      );
      if (!ok) {
        return;
      }
    }
    for (const file of files) {
      const dir = await folderOf(file.path, true);
      if (!dir) {
        throw new Error(`Could not create the folder for ${file.path}.`);
      }
      const writable = await (await dir.getFileHandle(nameOf(file.path), { create: true })).createWritable();
      await writable.write(file.bytes);
      await writable.close();
    }
    this.showCopyToast(`Extracted ${files.length === 1 ? 'one file' : `${files.length} files`} to "${root.name}"`);
  }

  /** Asks a yes/no question in the editor's own dialog (no browser confirm(), which some hosts block). */
  private askConfirm(title: string, text: string, confirm: string): Promise<boolean> {
    this.confirmDialogState?.resolve(false);
    return new Promise((resolve) => {
      this.confirmDialogState = { title, text, confirm, resolve };
      this.render();
      this.elConfirmDialogOk.focus();
    });
  }

  private answerConfirm(ok: boolean): void {
    const state = this.confirmDialogState;
    this.confirmDialogState = null;
    this.render();
    state?.resolve(ok);
  }

  // The tree's rows in order, as selection keys.
  private navRowKeys(): string[] {
    return Array.from(this.elNavTree.querySelectorAll<HTMLElement>('[data-nav-path], details[data-nav-dir] > summary'))
      // Hidden in a closed folder? (A folder's own row shows while it's closed.)
      .filter((row) => !(row.matches('summary') ? row.parentElement?.parentElement : row)?.closest('details:not([open])'))
      .map((row) => navRowKey(row))
      .filter((key): key is string => key !== null);
  }

  // Shift+click: the rows from the anchor to this one (added to the
  // selection with Ctrl/Cmd).
  private selectNavRange(key: string, add: boolean): void {
    const rows = this.navRowKeys();
    const anchor = this.navSelectionAnchor && rows.includes(this.navSelectionAnchor) ? this.navSelectionAnchor : key;
    const [from, to] = [rows.indexOf(anchor), rows.indexOf(key)].sort((a, b) => a - b);
    const range = rows.slice(from, to + 1);
    this.navSelection = add ? [...new Set([...this.navSelection, ...range])] : range;
    this.navSelectionAnchor = anchor;
  }

  // Marks the selected rows, dropping any no longer in the tree.
  private syncNavSelection(): void {
    const present = new Set(this.navRowKeysAll());
    this.navSelection = this.navSelection.filter((key) => present.has(key));
    const selected = new Set(this.navSelection);
    for (const row of Array.from(this.elNavTree.querySelectorAll<HTMLElement>('[data-nav-path], details[data-nav-dir] > summary'))) {
      const key = navRowKey(row);
      row.classList.toggle('nav-selected', !!key && selected.has(key));
    }
    this.elNavTree.classList.toggle('has-selection', this.navSelection.length > 1);
  }

  private navRowKeysAll(): string[] {
    return Array.from(this.elNavTree.querySelectorAll<HTMLElement>('[data-nav-path], details[data-nav-dir] > summary'))
      .map((row) => navRowKey(row))
      .filter((key): key is string => key !== null);
  }

  private async duplicateFile(path: string): Promise<void> {
    const workspace = this.workspace;
    const snapshot = workspace?.snapshot();
    if (!workspace || !snapshot) {
      return;
    }
    const bytes = await workspace.readPathBytes(path);
    if (!bytes) {
      return;
    }
    const existing = new Set(snapshot.content.paths.map((entry) => entry.path.toLowerCase()));
    const dot = path.lastIndexOf('.');
    const slash = path.lastIndexOf('/');
    const stem = dot > slash ? path.slice(0, dot) : path;
    const extension = dot > slash ? path.slice(dot) : '';
    let counter = 2;
    let candidate = `${stem}-${counter}${extension}`;
    while (existing.has(candidate.toLowerCase())) {
      counter += 1;
      candidate = `${stem}-${counter}${extension}`;
    }
    await workspace.addAsset(candidate, bytes);
    await this.openPath(candidate);
  }

  private async replaceFileFromPicker(path: string, file: File): Promise<void> {
    try {
      await this.workspace?.replaceAsset(path, new Uint8Array(await file.arrayBuffer()));
      this.render();
    } catch (error) {
      this.options.onFailed?.(error);
    }
  }

  private attachNavDragAndDrop(): void {
    this.elNavTree.addEventListener('dragstart', (e) => {
      const navFile = (e.target as HTMLElement).closest<HTMLElement>('[data-nav-path][draggable="true"]');
      const snapshot = this.workspace?.snapshot();
      if (!navFile || !snapshot
        || snapshot.mode === 'read-only' || snapshot.sourceFormat !== 'mdz') {
        return;
      }
      this.dragSourcePath = navFile.getAttribute('data-nav-path');
      e.dataTransfer?.setData('application/x-mdzip-path', this.dragSourcePath ?? '');
      if (e.dataTransfer) {
        // Must permit both effects: tree drops are 'move', editor drops are
        // 'copy'. A dropEffect outside effectAllowed makes the browser cancel
        // the drop without firing the drop event at all.
        e.dataTransfer.effectAllowed = 'copyMove';
      }
    });
    this.elNavTree.addEventListener('dragend', () => {
      this.dragSourcePath = null;
      this.setDragOverElement(null);
    });

    this.elNavPane.addEventListener('dragover', (e) => {
      const snapshot = this.workspace?.snapshot();
      if (!snapshot || !this.allowFileActions(snapshot)) {
        return;
      }
      const internal = this.dragSourcePath !== null
        || (e.dataTransfer?.types.includes('application/x-mdzip-path') ?? false);
      const external = (e.dataTransfer?.types.includes('Files') ?? false)
        || (this.options.resolveDroppedUris !== undefined && droppedUriListType(e.dataTransfer) !== null);
      if (!internal && !external) {
        return;
      }
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = internal ? 'move' : 'copy';
      }
      const directory = (e.target as HTMLElement).closest<HTMLElement>('details[data-nav-dir]');
      this.setDragOverElement(directory ?? this.elNavTree);
    });
    this.elNavPane.addEventListener('dragleave', (e) => {
      if (!this.elNavPane.contains(e.relatedTarget as Node | null)) {
        this.setDragOverElement(null);
      }
    });
    this.elNavPane.addEventListener('drop', (e) => {
      const snapshot = this.workspace?.snapshot();
      this.setDragOverElement(null);
      if (!snapshot || !this.allowFileActions(snapshot)) {
        return;
      }
      const directory = (e.target as HTMLElement).closest<HTMLElement>('details[data-nav-dir]');
      const targetDir = directory?.getAttribute('data-nav-dir') ?? '';
      const internalPath = e.dataTransfer?.getData('application/x-mdzip-path') || this.dragSourcePath;
      this.dragSourcePath = null;
      if (internalPath) {
        e.preventDefault();
        void this.moveFileToDirectory(internalPath, targetDir);
        return;
      }
      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        e.preventDefault();
        void this.addDroppedFiles(targetDir, Array.from(files));
        return;
      }
      const uriListType = droppedUriListType(e.dataTransfer);
      const resolveUris = this.options.resolveDroppedUris;
      if (uriListType && resolveUris) {
        e.preventDefault();
        const uris = parseUriList(e.dataTransfer?.getData(uriListType) ?? '');
        if (uris.length > 0) void this.addDroppedUris(targetDir, uris, resolveUris);
      }
    });
  }

  private setDragOverElement(element: HTMLElement | null): void {
    if (this.dragOverElement === element) {
      return;
    }
    this.dragOverElement?.classList.remove('drag-over');
    this.dragOverElement = element;
    element?.classList.add('drag-over');
  }

  private async moveFileToDirectory(path: string, targetDir: string): Promise<void> {
    const baseName = path.slice(path.lastIndexOf('/') + 1);
    const newPath = targetDir ? `${targetDir}/${baseName}` : baseName;
    if (newPath === path) {
      return;
    }
    try {
      await this.workspace?.renameFile(path, newPath);
      this.render();
    } catch (error) {
      this.options.onFailed?.(error);
    }
  }

  private async addDroppedUris(
    targetDir: string,
    uris: string[],
    resolveUris: NonNullable<MdzipWorkspaceViewOptions['resolveDroppedUris']>
  ): Promise<void> {
    try {
      const resolved = await resolveUris(uris);
      // `File` here is an imported icon; take the browser's class from the page's window.
      const FileClass = this.elPreviewContent.ownerDocument.defaultView?.File ?? globalThis.File;
      const files = resolved.map(({ name, bytes }) => new FileClass([bytes as BlobPart], name));
      if (files.length > 0) await this.addDroppedFiles(targetDir, files);
    } catch (error) {
      this.options.onFailed?.(error);
    }
  }

  private async addDroppedFiles(targetDir: string, files: File[]): Promise<void> {
    const workspace = this.workspace;
    if (!workspace) {
      return;
    }
    try {
      for (const file of files) {
        const normalized = normalizeArchivePath(targetDir ? `${targetDir}/${file.name}` : file.name);
        if (!normalized || normalized.toLowerCase() === 'manifest.json') {
          continue;
        }
        const existing = new Set(
          workspace.snapshot().content.paths.map((entry) => entry.path.toLowerCase())
        );
        const dot = normalized.lastIndexOf('.');
        const slash = normalized.lastIndexOf('/');
        const stem = dot > slash ? normalized.slice(0, dot) : normalized;
        const extension = dot > slash ? normalized.slice(dot) : '';
        let candidate = normalized;
        let counter = 2;
        while (existing.has(candidate.toLowerCase())) {
          candidate = `${stem}-${counter}${extension}`;
          counter += 1;
        }
        await workspace.addAsset(candidate, new Uint8Array(await file.arrayBuffer()));
      }
      this.render();
    } catch (error) {
      this.options.onFailed?.(error);
    }
  }

  // The layout as drawn for the open file. Split shows the editor alone for
  // non-Markdown text (JSON, CSS, …), whose preview would only repeat the
  // text; this.layout keeps the choice, so Markdown files open split again.
  private shownLayout(snapshot: MdzipWorkspaceSnapshot): MdzipWorkspaceLayout {
    return this.layout === 'split' && snapshot.currentPathType === 'text' && !this.isManifestFormPath(snapshot)
      ? 'source'
      : this.layout;
  }

  // The archive's own manifest.json, which View shows as a form.
  private isManifestFormPath(snapshot: MdzipWorkspaceSnapshot): boolean {
    return snapshot.sourceFormat === 'mdz'
      && snapshot.currentPathType === 'text'
      && isMdzipRootManifestPath(snapshot.currentPath);
  }

  // Moving into or out of manifest.json swaps in that side's remembered
  // layout, so the form (View) and a document's Split don't override each other.
  private swapManifestLayout(snapshot: MdzipWorkspaceSnapshot): void {
    const isManifest = this.isManifestFormPath(snapshot);
    if (isManifest === this.layoutIsManifest) {
      return;
    }
    this.layoutIsManifest = isManifest;
    if (isManifest) {
      this.documentLayout = this.layout;
      this.layout = this.manifestLayout;
    } else {
      this.manifestLayout = this.layout;
      this.layout = this.documentLayout;
    }
    if (this.layout !== 'preview' && !this.cmEditor) {
      // The editor is created on demand; draw again once it exists.
      void this.ensureCmEditor().then(() => this.render());
    }
  }

  private mountManifestForm(snapshot: MdzipWorkspaceSnapshot): void {
    const workspace = this.workspace;
    if (!workspace) {
      return;
    }
    if (!this.manifestForm || !this.elPreviewContent.contains(this.manifestForm.root)) {
      this.manifestForm = new MdzipManifestForm(this.elRoot.ownerDocument, {
        editable: snapshot.mode !== 'read-only',
        markdownPaths: snapshot.content.paths.filter((entry) => entry.isMarkdown).map((entry) => entry.path),
        onChange: (path, value) => this.setManifestValue(path, value),
        onEditJson: () => {
          // In Split the JSON is already beside the form: just go to it.
          const show = this.layout === 'split' ? Promise.resolve() : this.setLayout('source');
          void show.then(() => this.cmEditor?.focus());
        }
      });
      this.elPreviewContent.replaceChildren(this.manifestForm.root);
    }
    // Edit as JSON only with a way back to the form: the toolbar's View button.
    // (In Split, where the JSON is beside the form, the CSS hides it anyway.)
    this.manifestForm.setEditJsonAvailable(this.controlPolicy.layout.preview);
    const validity = workspace.validateJsonText(snapshot.currentPath, snapshot.currentText);
    this.manifestForm.update(validity);
    this.setJsonValidity(validity, snapshot.currentPath);
  }

  // A change made in the form: one value set in the JSON text, through the
  // editor when there is one (so Ctrl+Z undoes it), else the workspace.
  private setManifestValue(path: readonly string[], value: unknown): void {
    const workspace = this.workspace;
    if (!workspace) {
      return;
    }
    const current = this.cmEditor && this.layout !== 'preview'
      ? this.cmEditor.state.doc.toString()
      : workspace.snapshot().currentText;
    const next = setMdzipJsonMember(current, path, value);
    if (next === null || next === current) {
      return;
    }
    const editor = this.cmEditor;
    if (editor && editor.state.doc.toString() === current) {
      editor.dispatch({ changes: { from: 0, to: current.length, insert: next }, userEvent: 'input.form' });
    } else {
      try {
        workspace.editText(next);
      } catch (error) {
        this.options.onFailed?.(error);
      }
    }
  }

  private validLayoutForSnapshot(
    requested: MdzipWorkspaceLayout,
    snapshot: MdzipWorkspaceSnapshot
  ): MdzipWorkspaceLayout {
    if (requested === 'source' || requested === 'split') {
      return canShowSourceLayout(snapshot) ? requested : 'preview';
    }
    return requested;
  }

  /**
   * In Split, scrolls the source to match the preview. Normally only after
   * the reader scrolled the preview themselves; `driven` is for the editor's
   * own moves (going to a heading from the outline or a link), which no
   * gesture precedes.
   */
  private syncScrollFromPreview(driven = false): void {
    if (this.syncing || !this.cmEditor || this.layout !== 'split' || this.layoutIsManifest) {
      return;
    }
    if (!driven && performance.now() - this.lastPreviewGestureTime > MdzipWorkspaceView.SCROLL_SYNC_GESTURE_WINDOW_MS) {
      return;
    }
    if (performance.now() - this.lastContentChangeTime < MdzipWorkspaceView.SCROLL_SYNC_SETTLE_MS) {
      return;
    }
    const currentTop = this.elPreviewPane.scrollTop;
    // Recognize this event as the echo of our own prior write (from
    // syncScrollToPreview) by comparing values instead of racing timing.
    // Setting scrollTop fires the target's own 'scroll' event
    // asynchronously, and how many frames later varies by platform — an
    // earlier version of this guard cleared a `syncing` flag on the next
    // requestAnimationFrame, which covered Chromium's timing but arrived too
    // early on Firefox/Linux, let the echo through, and re-triggered a sync
    // back in the other direction, compounding into visible drift. Comparing
    // against the exact value we last wrote to this exact property makes the
    // check independent of how long the echo takes to arrive.
    if (this.lastSyncedPreviewScrollTop !== null && Math.abs(currentTop - this.lastSyncedPreviewScrollTop) < 2) {
      return;
    }
    this.syncing = true;
    const cmScroller = this.cmEditor.dom.querySelector('.cm-scroller');
    if (cmScroller) {
      const anchors = this.splitScrollAnchors('preview', currentTop);
      let target: number;
      if (anchors) {
        target = mapScrollPosition(currentTop, anchors.map(([editor, preview]) => [preview, editor] as const), this.elPreviewPane, cmScroller);
      } else {
        const previewHeight = this.elPreviewPane.scrollHeight - this.elPreviewPane.clientHeight;
        const scrollRatio = previewHeight > 0 ? currentTop / previewHeight : 0;
        target = scrollRatio * (cmScroller.scrollHeight - cmScroller.clientHeight);
      }
      this.lastSyncedEditorScrollTop = target;
      cmScroller.scrollTop = target;
    }
    this.syncing = false;
  }

  private syncScrollToPreview(): void {
    if (this.syncing || !this.cmEditor || this.layout !== 'split' || this.layoutIsManifest) {
      return;
    }
    if (performance.now() - this.lastEditorGestureTime > MdzipWorkspaceView.SCROLL_SYNC_GESTURE_WINDOW_MS) {
      return;
    }
    if (performance.now() - this.lastContentChangeTime < MdzipWorkspaceView.SCROLL_SYNC_SETTLE_MS) {
      return;
    }
    const cmScroller = this.cmEditor.dom.querySelector('.cm-scroller');
    if (!cmScroller) {
      return;
    }
    const currentTop = cmScroller.scrollTop;
    // See syncScrollFromPreview: same echo-recognition approach, mirrored.
    if (this.lastSyncedEditorScrollTop !== null && Math.abs(currentTop - this.lastSyncedEditorScrollTop) < 2) {
      return;
    }
    const editorHeight = cmScroller.scrollHeight - cmScroller.clientHeight;
    // The editor is at its true bottom, but under progressive rendering the
    // preview's scrollHeight only accounts for chunks mounted so far — a
    // plain ratio jump would only reach the bottom of whatever happens to be
    // mounted right now, not the document's actual end. Force-drain the rest
    // first so this edge is reliable regardless of how much has been
    // scrolled-into-view on the preview side.
    //
    // "At the bottom" is detected via CodeMirror's own viewport, not a
    // scrollHeight/scrollTop pixel comparison: CodeMirror estimates the
    // height of not-yet-measured (virtualized) lines, and on a huge document
    // that estimate can be tens of pixels off from where it actually clamps
    // scrollTop — confirmed live against a real 88,000-line file, where a
    // small fixed pixel epsilon never matched. `viewport.to` is what
    // CodeMirror has actually decided to draw for the current scroll
    // position, so comparing it to the document length is exact regardless
    // of any height estimation drift.
    //
    // `viewport.to >= doc.length` alone is a false positive whenever the
    // whole document already fits within the editor's visible area — there
    // is no scrolling at all in that case, so `viewport.to` trivially covers
    // the full document from position 0 regardless of scroll intent. Without
    // the overflow check below, a short-to-medium document (especially one
    // with images, which slow down per-chunk mounting enough to leave a real
    // window where `cursor < records.length`) could hit this branch off of
    // an incidental scroll event fired mid-edit — e.g. focus or cursor
    // movement nudging `scrollTop` by a sub-pixel amount — and force-drain
    // plus jump the preview to its bottom for no reason the user asked for,
    // which (via the echo-breaking reflow that follows, since late-arriving
    // image layout shifts the "bottom" after the jump) can drag the editor's
    // own scroll down to match through `syncScrollFromPreview`'s echo path.
    const hasScrollableOverflow = editorHeight > 0;
    const atDocEnd = hasScrollableOverflow && this.cmEditor.viewport.to >= this.cmEditor.state.doc.length;
    if (atDocEnd && this.chunkedRenderState && this.chunkedRenderState.cursor < this.chunkedRenderState.records.length) {
      void this.syncScrollToPreviewBottom();
      return;
    }
    this.syncing = true;
    const anchors = this.splitScrollAnchors('editor', currentTop);
    let target: number;
    if (anchors) {
      target = mapScrollPosition(currentTop, anchors, cmScroller, this.elPreviewPane);
    } else {
      const scrollRatio = editorHeight > 0 ? currentTop / editorHeight : 0;
      target = scrollRatio * (this.elPreviewPane.scrollHeight - this.elPreviewPane.clientHeight);
    }
    this.lastSyncedPreviewScrollTop = target;
    this.elPreviewPane.scrollTop = target;
    this.syncing = false;
  }

  /**
   * The two pairs of [offset in the editor, offset in the preview] for the
   * same content around `scrollTop` of one pane (#13), for
   * `mapScrollPosition` to interpolate between: the mounted top-level
   * blocks the renderer marked (`data-mdzip-block`), each at its token's
   * first source line. The panes stay together past a tall image, table or
   * code block, where one ratio for the whole document drifts. Null when
   * nothing is marked (a custom renderer) or the preview isn't laid out:
   * the sync falls back to that ratio.
   *
   * Only the two blocks around the position are measured, found by binary
   * search (both panes keep blocks in document order), so a scroll costs
   * the same in a document of any length.
   */
  private splitScrollAnchors(from: 'editor' | 'preview', scrollTop: number): ScrollAnchor[] | null {
    const editor = this.cmEditor;
    const blocks = this.splitScrollBlocks();
    if (!editor || !blocks || !this.elPreviewContent.offsetHeight) {
      return null;
    }
    const scroller = editor.scrollDOM;
    const pane = this.elPreviewPane;
    const previewOrigin = pane.scrollTop - pane.getBoundingClientRect().top;
    const editorOrigin = editor.documentTop - scroller.getBoundingClientRect().top + scroller.scrollTop;
    const editorTop = (i: number) => editor.lineBlockAt(Math.min(blocks.offsets[i], editor.state.doc.length)).top + editorOrigin;
    const previewTop = (i: number) => blocks.elements[i].getBoundingClientRect().top + previewOrigin;
    const top = from === 'editor' ? editorTop : previewTop;
    // The last block at or above scrollTop (-1: above the first).
    let low = 0;
    let high = blocks.offsets.length - 1;
    let at = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (top(mid) <= scrollTop) {
        at = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    const anchors: ScrollAnchor[] = [];
    for (const i of [at, at + 1]) {
      if (i >= 0 && i < blocks.offsets.length) {
        anchors.push([editorTop(i), previewTop(i)]);
      }
    }
    return anchors;
  }

  /**
   * The preview's mounted, marked blocks in order, each with its token's
   * offset in the editor's text. Offsets come from each token's `raw` text,
   * found in order in the editor's current text rather than counted from
   * the tokens: front matter is stripped before tokenizing, and the preview
   * can be a render behind the editor while typing (a block not found is
   * left out). Kept until the text or the mounted chunks change; no layout
   * is read here.
   */
  private splitScrollBlocks(): { offsets: number[]; elements: Element[] } | null {
    const editor = this.cmEditor;
    const state = this.chunkedRenderState;
    if (!editor || !state) {
      return null;
    }
    const cached = this.splitBlockCache;
    if (cached && cached.doc === editor.state.doc && cached.records === state.records && cached.cursor === state.cursor) {
      return cached.blocks;
    }
    const text = editor.state.doc.toString();
    const offsets: number[] = [];
    const elements: Element[] = [];
    let cursor = 0;
    let located = false;
    for (const record of state.records) {
      const tokenOffsets: number[] = [];
      for (const token of record.tokens) {
        const raw = token.raw;
        let at = -1;
        if (raw) {
          if (text.startsWith(raw, cursor)) {
            at = cursor;
          } else if (!located) {
            // The first block can come after front matter of any length.
            at = text.indexOf(raw, cursor);
          } else {
            // Later, only look a little ahead: a block edited since the
            // preview rendered isn't in the text, and mustn't cost a scan
            // of the rest of the document.
            const found = text.slice(cursor, cursor + raw.length + 4096).indexOf(raw);
            at = found < 0 ? -1 : cursor + found;
          }
        }
        tokenOffsets.push(at);
        if (at >= 0) {
          located = true;
          cursor = at + raw.length;
        }
      }
      if (!record.root) {
        continue;
      }
      // At any depth: the preview wraps some blocks after mounting (a code
      // block in its header box). Not inside another block, though: only
      // raw HTML written that way could put one there.
      for (const element of Array.from(record.root.querySelectorAll(`[${MDZIP_BLOCK_ATTRIBUTE}]`))) {
        if (element.parentElement?.closest(`[${MDZIP_BLOCK_ATTRIBUTE}]`)) {
          continue;
        }
        const index = Number(element.getAttribute(MDZIP_BLOCK_ATTRIBUTE) ?? NaN);
        const offset = Number.isInteger(index) ? tokenOffsets[index] ?? -1 : -1;
        if (offset >= 0) {
          offsets.push(offset);
          elements.push(element);
        }
      }
    }
    const blocks = offsets.length ? { offsets, elements } : null;
    this.splitBlockCache = { doc: editor.state.doc, records: state.records, cursor: state.cursor, blocks };
    return blocks;
  }

  /**
   * Handles syncScrollToPreview's bottom edge when the preview still has
   * unmounted chunks: force-mounts the rest (same drain Copy All uses) so
   * the preview's scrollHeight reflects the whole document, then jumps to
   * its real bottom — instead of the ordinary ratio-based jump, which would
   * only land at the bottom of whatever was mounted the instant the sync
   * fired. Re-checks that the editor is still at its bottom and the document
   * hasn't changed before applying the jump, since the drain can take long
   * enough on a huge document for either to no longer hold.
   *
   * On the most extreme real documents this drain has been measured at
   * ~106s (thousands of chunks, tens of thousands of images each needing a
   * real DOM slot + IntersectionObserver registration) — long enough that a
   * silent wait looks indistinguishable from a frozen preview pane. Past a
   * short debounce (so ordinary documents never see it), a small status
   * toast shows progress, reusing the same element Copy All's confirmation
   * messages use.
   */
  private async syncScrollToPreviewBottom(): Promise<void> {
    const state = this.chunkedRenderState;
    if (!state || this.bottomDrainGeneration === state.generation) {
      return;
    }
    const generation = state.generation;
    this.bottomDrainGeneration = generation;
    if (this.copyToastHideTimer) {
      clearTimeout(this.copyToastHideTimer);
      this.copyToastHideTimer = null;
    }
    let showToastTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      showToastTimer = null;
      this.scrollCatchUpState = { done: state.cursor, total: state.records.length };
      this.updateScrollCatchUpToast();
    }, 200);
    try {
      await this.drainRemainingChunks(state, (done, total) => {
        if (!this.scrollCatchUpState) return;
        this.scrollCatchUpState = { done, total };
        this.updateScrollCatchUpToast();
      }, new AbortController().signal);
    } finally {
      if (showToastTimer) {
        clearTimeout(showToastTimer);
      }
      if (this.scrollCatchUpState) {
        this.scrollCatchUpState = null;
        this.elCopyToast.hidden = true;
      }
      if (this.bottomDrainGeneration === generation) {
        this.bottomDrainGeneration = null;
      }
    }
    if (generation !== this.previewGeneration || this.layout !== 'split' || !this.cmEditor) {
      return;
    }
    // See the comment in syncScrollToPreview on why this is viewport-based
    // rather than a scrollHeight/scrollTop pixel comparison.
    if (this.cmEditor.viewport.to < this.cmEditor.state.doc.length) {
      return;
    }
    this.syncing = true;
    const target = this.elPreviewPane.scrollHeight - this.elPreviewPane.clientHeight;
    this.lastSyncedPreviewScrollTop = target;
    this.elPreviewPane.scrollTop = target;
    this.syncing = false;
  }

  /** Syncs the catch-up toast's text from `scrollCatchUpState`, bypassing `render()` — see `updateCopyRenderDialogProgress` for why. No-op while the toast isn't showing. */
  private updateScrollCatchUpToast(): void {
    if (!this.scrollCatchUpState) {
      return;
    }
    const { done, total } = this.scrollCatchUpState;
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;
    this.elCopyToast.textContent = total > 0 ? `Catching up the preview... (${percent}%)` : 'Catching up the preview...';
    this.elCopyToast.hidden = false;
  }
}

function canShowSourceLayout(snapshot: MdzipWorkspaceSnapshot): boolean {
  return canEditMdzipPath(snapshot.currentPathType, snapshot.currentPath, 'editable');
}

function hasFormattingControls(policy: MdzipResolvedFormattingControlPolicy): boolean {
  return policy.bold
    || policy.italic
    || policy.strikethrough
    || policy.headings.length > 0
    || policy.bulletList
    || policy.orderedList
    || policy.inlineCode
    || policy.codeBlock
    || policy.blockquote
    || policy.lineBreak
    || policy.link
    || policy.image;
}

function markdownCommandFromToolbarFormat(format: string): MdzipEditorCommand | null {
  switch (format) {
    case 'bold':
    case 'italic':
    case 'paragraph':
    case 'heading-1':
    case 'heading-2':
    case 'heading-3':
    case 'heading-4':
    case 'heading-5':
    case 'heading-6':
    case 'bullet-list':
    case 'ordered-list':
    case 'code-block':
    case 'link':
      return format;
    case 'line-break':
      return 'insert-line-break';
    case 'strike':
      return 'strikethrough';
    case 'code':
      return 'inline-code';
    case 'quote':
      return 'blockquote';
    default:
      return null;
  }
}

function imageMimeTypeFromFileName(fileName: string): string {
  const extension = fileName.toLowerCase().split('.').pop();
  switch (extension) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'gif':
      return 'image/gif';
    case 'webp':
      return 'image/webp';
    case 'svg':
      return 'image/svg+xml';
    case 'png':
    default:
      return 'image/png';
  }
}

function normalizeImageInsertDecision(
  decision: MdzipImageInsertDecision | null | undefined
): MdzipImageInsertDecision | null {
  if (!decision) {
    return null;
  }
  const normalizeDimension = (value: number | undefined): number | undefined =>
    value !== undefined && Number.isFinite(value) && value > 0
      ? Math.round(value)
      : undefined;
  return {
    mode: decision.mode === 'html' ? 'html' : 'markdown',
    altText: decision.altText ?? '',
    width: normalizeDimension(decision.width),
    height: normalizeDimension(decision.height),
    position: normalizeImagePosition(decision.position)
  };
}

function normalizeImagePosition(position: MdzipImagePosition | undefined): MdzipImagePosition {
  switch (position) {
    case 'left':
    case 'center':
    case 'right':
    case 'wrap-left':
    case 'wrap-right':
      return position;
    default:
      return 'inline';
  }
}

function formatImageInsertMarkdown(
  markdownPath: string,
  decision: MdzipImageInsertDecision,
  currentText = '',
  selectionStart = 0,
  selectionEnd = selectionStart
): string {
  if (decision.mode === 'html') {
    const attrs = [
      `src="${escapeHtml(markdownPath)}"`,
      `alt="${escapeHtml(decision.altText)}"`
    ];
    if (decision.width) {
      attrs.push(`width="${decision.width}"`);
    }
    if (decision.height) {
      attrs.push(`height="${decision.height}"`);
    }
    if (decision.position === 'wrap-left' || decision.position === 'wrap-right') {
      attrs.push(`align="${decision.position === 'wrap-left' ? 'left' : 'right'}"`);
    }
    const image = `<img ${attrs.join(' ')}>`;
    if (decision.position === 'left' || decision.position === 'center' || decision.position === 'right') {
      return padHtmlImageBlock(`<p align="${decision.position}">${image}</p>`, currentText, selectionStart, selectionEnd);
    }
    return padHtmlImageBlock(image, currentText, selectionStart, selectionEnd);
  }
  return `![${escapeMarkdownImageAlt(decision.altText)}](${markdownPath})`;
}

function padHtmlImageBlock(
  html: string,
  currentText: string,
  selectionStart: number,
  selectionEnd: number
): string {
  const before = currentText.slice(0, Math.max(0, selectionStart));
  const after = currentText.slice(Math.max(selectionStart, selectionEnd));
  const prefix = before.length === 0 || before.endsWith('\n\n')
    ? ''
    : before.endsWith('\n') ? '\n' : '\n\n';
  const suffix = after.startsWith('\n\n')
    ? ''
    : after.startsWith('\n') ? '\n' : '\n\n';
  return `${prefix}${html}${suffix}`;
}

function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return 'Not available';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  // One decimal below 10 of a unit (e.g. "1.4 MB"), none above (e.g. "23 MB") —
  // matches how OS file managers commonly round these.
  const formatted = value < 10 ? value.toFixed(1) : Math.round(value).toString();
  return `${formatted} ${units[unitIndex]}`;
}

function formatMetadataValue(value: unknown): string {
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  if (value && typeof value === 'object' && 'when' in value) {
    const when = (value as { when?: unknown }).when;
    return typeof when === 'string' && when.trim() ? when : 'Not available';
  }
  return 'Not available';
}

const SHELL_HTML = `
<section class="mdzip-root">
  <div class="document-strip" data-ref="document-strip" hidden>
    <button type="button" class="title-button" data-ref="title-btn"></button>
    <button type="button" class="document-info-button" data-ref="document-info-btn"
      title="Document information" aria-label="Document information">
      ${INFO_ICON_HTML}
    </button>
  </div>

  <header class="toolbar" data-ref="toolbar" hidden>
    <div class="toolbar-start">
      <div class="toolbar-left">
        <button type="button" class="icon-toggle nav-toggle" data-ref="nav-btn" title="Toggle contents" aria-label="Toggle contents">
          ${NAV_TOGGLE_ICON_HTML}
        </button>
      </div>

      <div class="edit-toolbar" data-ref="edit-toolbar" role="toolbar" aria-label="Editing">
        <div class="edit-toolbar-group">
          <button type="button" data-format="bold" data-format-control="bold" title="Bold" aria-label="Bold">${BOLD_ICON_HTML}</button>
          <button type="button" data-format="italic" data-format-control="italic" title="Italic" aria-label="Italic">${ITALIC_ICON_HTML}</button>
          <button type="button" data-format="strike" data-format-control="strikethrough" title="Strikethrough" aria-label="Strikethrough">${STRIKE_ICON_HTML}</button>
          <div class="format-menu" data-format-control="headings">
            <button type="button" class="format-menu-toggle" data-format-menu-toggle
              aria-label="Heading" aria-haspopup="menu" aria-expanded="false">
              ${HEADING_ICON_HTML}${CHEVRON_ICON_HTML}
            </button>
            <div class="format-menu-popover" data-format-menu role="menu" aria-label="Heading level" hidden>
              <button type="button" role="menuitem" data-format="paragraph">Paragraph</button>
              <button type="button" role="menuitem" data-format="heading-1" data-heading-level="1"><strong>H1</strong> Heading 1</button>
              <button type="button" role="menuitem" data-format="heading-2" data-heading-level="2"><strong>H2</strong> Heading 2</button>
              <button type="button" role="menuitem" data-format="heading-3" data-heading-level="3"><strong>H3</strong> Heading 3</button>
              <button type="button" role="menuitem" data-format="heading-4" data-heading-level="4"><strong>H4</strong> Heading 4</button>
              <button type="button" role="menuitem" data-format="heading-5" data-heading-level="5"><strong>H5</strong> Heading 5</button>
              <button type="button" role="menuitem" data-format="heading-6" data-heading-level="6"><strong>H6</strong> Heading 6</button>
            </div>
          </div>
        </div>
        <span class="edit-toolbar-divider" aria-hidden="true"></span>
        <div class="edit-toolbar-group">
          <button type="button" data-format="bullet-list" data-format-control="bulletList" title="Bulleted list" aria-label="Bulleted list">${BULLET_LIST_ICON_HTML}</button>
          <button type="button" data-format="ordered-list" data-format-control="orderedList" title="Numbered list" aria-label="Numbered list">${ORDERED_LIST_ICON_HTML}</button>
          <div class="format-menu" data-format-control="code">
            <button type="button" class="format-menu-toggle" data-format-menu-toggle
              aria-label="Code" aria-haspopup="menu" aria-expanded="false">
              ${CODE_ICON_HTML}${CHEVRON_ICON_HTML}
            </button>
            <div class="format-menu-popover" data-format-menu role="menu" aria-label="Code format" hidden>
              <button type="button" role="menuitem" data-format="code" data-code-kind="inline">Inline code</button>
              <button type="button" role="menuitem" data-format="code-block" data-code-kind="block">Code block</button>
            </div>
          </div>
          <button type="button" data-format="quote" data-format-control="blockquote" title="Blockquote" aria-label="Blockquote">${QUOTE_ICON_HTML}</button>
          <button type="button" data-format="line-break" data-format-control="lineBreak" title="Line break" aria-label="Line break">${LINE_BREAK_ICON_HTML}</button>
        </div>
        <span class="edit-toolbar-divider" aria-hidden="true"></span>
        <div class="edit-toolbar-group">
          <button type="button" data-format="link" data-format-control="link" title="Link" aria-label="Link">${LINK_ICON_HTML}</button>
          <button type="button" data-format="image" data-format-control="image" title="Image" aria-label="Image">${IMAGE_FORMAT_ICON_HTML}</button>
          <input type="file" data-ref="image-input" accept="image/*" hidden />
        </div>
        <span class="edit-toolbar-divider" aria-hidden="true"></span>
        <div class="edit-toolbar-group">
          <button type="button" data-ref="format-json-btn" data-format-control="formatJson"
            title="Format JSON (Shift+Alt+F)" aria-label="Format JSON">${FORMAT_JSON_ICON_HTML}</button>
          <button type="button" class="edit-toolbar-toggle" data-ref="whitespace-btn" data-format-control="whitespace"
            title="Show whitespace" aria-label="Show whitespace" aria-pressed="false">${WHITESPACE_ICON_HTML}</button>
        </div>
      </div>
    </div>

    <div class="toolbar-buttons view-mode-toggle-group" data-ref="layout-controls" role="group" aria-label="Editor layout">
      <button type="button" class="icon-toggle view-mode-toggle" data-ref="source-btn" title="Edit" aria-label="Edit" aria-pressed="false">
        <span class="commandbar-flex-container" data-ref="source-icon">${SOURCE_EDIT_ICON_HTML}</span>
      </button>
      <button type="button" class="icon-toggle view-mode-toggle" data-ref="split-btn" title="Split" aria-label="Split" aria-pressed="false">
        <span class="commandbar-flex-container">
          ${SPLIT_ICON_HTML}
        </span>
      </button>
      <button type="button" class="icon-toggle view-mode-toggle" data-ref="preview-btn" title="View" aria-label="View" aria-pressed="false">
        <span class="commandbar-flex-container">
          ${PREVIEW_ICON_HTML}
        </span>
      </button>
    </div>

    <div class="toolbar-controls" data-ref="toolbar-controls">
      <button type="button" class="icon-toggle outline-toggle" data-ref="outline-btn" title="Outline" aria-label="Outline" aria-pressed="false">
        ${OUTLINE_ICON_HTML}
      </button>
      <button type="button" class="icon-toggle" data-ref="search-btn" title="Find/replace" aria-label="Find/replace">
        ${SEARCH_ICON_HTML}
      </button>
      <button type="button" class="icon-toggle" data-ref="save-btn" title="Save" aria-label="Save">
        ${SAVE_ICON_HTML}
      </button>
      <button type="button" class="icon-toggle zoom-toggle" data-ref="zoom-btn" title="Zoom controls" aria-label="Zoom controls">
        ${ZOOM_ICON_HTML}
      </button>
      <div class="toolbar-menu width-menu" data-ref="width-controls">
        <button type="button" class="icon-toggle toolbar-menu-toggle" data-ref="width-menu-btn"
          title="Page width" aria-label="Page width" aria-haspopup="menu" aria-expanded="false">
          <span class="toolbar-menu-icon" data-ref="width-menu-icon">${PAGE_WIDTH_DEFAULT_ICON_HTML}</span>
        </button>
        <div class="toolbar-popover" data-ref="width-popover" role="menu" aria-label="Page width" hidden>
          ${(['narrow', 'default', 'wide', 'full'] as const).map((choice) => `
          <button type="button" role="menuitemradio" class="icon-toggle toolbar-menu-item" data-width="${choice}"
            title="${PREVIEW_WIDTH_LABELS[choice]}" aria-label="${PREVIEW_WIDTH_LABELS[choice]}" aria-checked="false">
            ${PREVIEW_WIDTH_ICONS_HTML[choice]}
          </button>`).join('')}
        </div>
      </div>
      <div class="theme-menu" data-ref="theme-controls">
        <button type="button" class="icon-toggle theme-menu-toggle" data-ref="theme-menu-btn"
          title="Color scheme" aria-label="Color scheme" aria-haspopup="menu" aria-expanded="false">
          <span class="theme-menu-icon" data-ref="theme-menu-icon">${SYSTEM_THEME_ICON_HTML}</span>
        </button>
        <div class="theme-popover" data-ref="theme-popover" role="menu" aria-label="Color scheme" hidden>
          <button type="button" role="menuitemradio" class="icon-toggle theme-toggle" data-ref="light-theme-btn"
            title="Light mode" aria-label="Light mode" aria-checked="false">
            ${LIGHT_THEME_ICON_HTML}
          </button>
          <button type="button" role="menuitemradio" class="icon-toggle theme-toggle" data-ref="dark-theme-btn"
            title="Dark mode" aria-label="Dark mode" aria-checked="false">
            ${DARK_THEME_ICON_HTML}
          </button>
          <button type="button" role="menuitemradio" class="icon-toggle theme-toggle" data-ref="system-theme-btn"
            title="System setting" aria-label="System setting" aria-checked="false">
            ${SYSTEM_THEME_ICON_HTML}
          </button>
        </div>
      </div>
      <div class="zoom-popover" data-ref="zoom-popover" hidden role="group" aria-label="Zoom">
        <span class="zoom-level" data-ref="zoom-level">100%</span>
        <span class="zoom-stepper">
          <button type="button" data-action="zoom-out" title="Zoom out" aria-label="Zoom out">-</button>
          <button type="button" data-action="zoom-in" title="Zoom in" aria-label="Zoom in">+</button>
        </span>
        <button type="button" class="zoom-reset" data-action="zoom-reset" title="Reset zoom">Reset</button>
      </div>
    </div>
  </header>

  <div class="workspace-shell" data-ref="workspace-shell" hidden>
    <aside class="nav-pane" data-ref="nav-pane" aria-label="Package contents">
      <div class="nav-tree" data-ref="nav-tree"></div>
    </aside>
    <div class="nav-resizer" data-ref="nav-resizer"
      role="separator" aria-orientation="vertical" aria-label="Resize contents pane"></div>

    <div class="pane-stack" data-ref="pane-stack">
      <section class="pane edit-pane" data-ref="edit-pane">
        <div class="editor-host" data-ref="editor-host"></div>
        <div class="json-status" data-ref="json-status" role="status" aria-live="polite" hidden></div>
      </section>
      <div class="split-resizer" data-ref="split-resizer"
        role="separator" aria-orientation="vertical" aria-label="Resize split panes"></div>
      <section class="pane preview-pane" data-ref="preview-pane" tabindex="-1">
        <article class="preview-content" data-ref="preview-content"></article>
      </section>
      <div class="preview-find" data-ref="preview-find" role="search" aria-label="Find in document" hidden>
        <input type="text" class="preview-find-input" data-ref="preview-find-input"
          placeholder="Find" aria-label="Find in document" spellcheck="false" autocomplete="off" />
        <span class="preview-find-count" data-ref="preview-find-count" aria-live="polite"></span>
        <button type="button" class="preview-find-button" data-ref="preview-find-case"
          aria-pressed="false" title="Match case" aria-label="Match case">${FIND_CASE_ICON_HTML}</button>
        <button type="button" class="preview-find-button" data-ref="preview-find-previous"
          title="Previous match (Shift+Enter)" aria-label="Previous match">${FIND_PREVIOUS_ICON_HTML}</button>
        <button type="button" class="preview-find-button" data-ref="preview-find-next"
          title="Next match (Enter)" aria-label="Next match">${FIND_NEXT_ICON_HTML}</button>
        <button type="button" class="preview-find-button" data-ref="preview-find-close"
          title="Close (Escape)" aria-label="Close find">${FIND_CLOSE_ICON_HTML}</button>
      </div>
      <section class="pane entry-pane" data-ref="entry-pane"></section>
    </div>
    <aside class="outline-pane" data-ref="outline-pane" hidden></aside>
    <div class="outline-resizer" data-ref="outline-resizer"
      role="separator" aria-orientation="vertical" aria-label="Resize outline"></div>
  </div>

  <div class="title-dialog-backdrop" data-ref="title-dialog" hidden
    role="dialog" aria-modal="true" aria-labelledby="mdzip-title-dialog-heading">
    <div class="title-dialog">
      <h3 id="mdzip-title-dialog-heading">Set Document Title</h3>
      <p>This is the package-level title stored in manifest.json.</p>
      <input type="text" maxlength="120" data-ref="title-input" aria-label="Document title" />
      <p class="title-dialog-validation" data-ref="title-validation" hidden>Title cannot be empty.</p>
      <p>If unset, consumers may fall back to entry point, filename, or first heading.</p>
      <div class="title-dialog-actions">
        <button type="button" class="reset-title" data-ref="title-reset-btn">Reset</button>
        <button type="button" data-action="cancel-title">Cancel</button>
        <button type="button" class="save-title" data-ref="title-save-btn">Save</button>
      </div>
    </div>
  </div>

  <div class="title-dialog-backdrop" data-ref="conversion-dialog" hidden
    role="dialog" aria-modal="true" aria-labelledby="mdzip-conversion-dialog-heading">
    <div class="title-dialog">
      <h3 id="mdzip-conversion-dialog-heading">Convert to MDZ?</h3>
      <p>
        Regular Markdown files contain only text. Convert this document to an
        MDZ package to add images, package navigation, and document metadata.
      </p>
      <p>The next save will produce an .mdz file.</p>
      <div class="title-dialog-actions">
        <button type="button" data-action="cancel-conversion">Cancel</button>
        <button type="button" class="save-title" data-ref="conversion-confirm-btn">Convert</button>
      </div>
    </div>
  </div>

  <div class="title-dialog-backdrop" data-ref="image-insert-dialog" hidden
    role="dialog" aria-modal="true" aria-labelledby="mdzip-image-insert-dialog-heading">
    <div class="title-dialog image-insert-dialog">
      <h3 id="mdzip-image-insert-dialog-heading">Insert Image</h3>
      <p>Choose the Markdown inserted for this image.</p>
      <fieldset class="image-insert-options">
        <legend>Output</legend>
        <label>
          <input type="radio" name="mdzip-image-insert-mode" value="markdown"
            data-ref="image-insert-mode-markdown" checked />
          Markdown image
        </label>
        <label>
          <input type="radio" name="mdzip-image-insert-mode" value="html"
            data-ref="image-insert-mode-html" />
          HTML &lt;img&gt; with sizing
        </label>
      </fieldset>
      <label class="image-insert-field">
        <span>Alt text</span>
        <input type="text" data-ref="image-insert-alt" />
      </label>
      <div class="image-insert-grid">
        <label class="image-insert-field">
          <span>Size by</span>
          <select data-ref="image-insert-size-mode">
            <option value="original">Original size</option>
            <option value="width" selected>Width</option>
            <option value="height">Height</option>
            <option value="percent">Percent</option>
          </select>
        </label>
        <label class="image-insert-field">
          <span>Value</span>
          <input type="number" min="1" step="1" data-ref="image-insert-size-value" />
        </label>
      </div>
      <label class="image-insert-field">
        <span>Position</span>
        <select data-ref="image-insert-position">
          <option value="inline">Inline/default</option>
          <option value="left">Left</option>
          <option value="center">Center</option>
          <option value="right">Right</option>
          <option value="wrap-left">Wrap left</option>
          <option value="wrap-right">Wrap right</option>
        </select>
      </label>
      <div class="title-dialog-actions">
        <button type="button" data-action="cancel-image-insert">Cancel</button>
        <button type="button" class="save-title" data-ref="image-insert-confirm-btn">Insert</button>
      </div>
    </div>
  </div>

  <div class="title-dialog-backdrop" data-ref="pack-files-dialog" hidden
    role="dialog" aria-modal="true" aria-labelledby="mdzip-pack-files-dialog-heading">
    <div class="title-dialog pack-files-dialog">
      <h3 id="mdzip-pack-files-dialog-heading">Package Markdown Files</h3>
      <p>These files contain more than one Markdown document. Choose how to package them.</p>
      <fieldset class="pack-files-options">
        <legend>Mode</legend>
        <label>
          <input type="radio" name="mdzip-pack-files-mode" value="document"
            data-ref="pack-files-mode-document" checked />
          Document — one primary page; the rest are attached
        </label>
        <label>
          <input type="radio" name="mdzip-pack-files-mode" value="project"
            data-ref="pack-files-mode-project" />
          Project — a set of related documents
        </label>
      </fieldset>
      <label class="pack-files-field">
        <span>Entry point</span>
        <select data-ref="pack-files-entry"></select>
      </label>
      <div class="title-dialog-actions">
        <button type="button" data-action="cancel-pack-files">Cancel</button>
        <button type="button" class="save-title" data-ref="pack-files-confirm-btn">Package</button>
      </div>
    </div>
  </div>

  <div class="title-dialog-backdrop" data-ref="copy-render-dialog" hidden
    role="dialog" aria-modal="true" aria-labelledby="mdzip-copy-render-dialog-heading">
    <div class="title-dialog copy-render-dialog">
      <h3 id="mdzip-copy-render-dialog-heading" data-ref="copy-render-heading">Copying document...</h3>
      <div data-ref="copy-render-progress-section">
        <p data-ref="copy-render-progress-text">Rendering the full document...</p>
        <div class="copy-render-progress-track">
          <div class="copy-render-progress-bar" data-ref="copy-render-progress-bar"></div>
        </div>
      </div>
      <p data-ref="copy-render-ready-text" hidden>
        The document is ready. Browsers only allow a clipboard write right after a click, so this needs one more —
        click Copy to finish.
      </p>
      <p data-ref="copy-render-done-text" hidden></p>
      <div class="title-dialog-actions">
        <button type="button" data-action="cancel-copy-render" data-ref="copy-render-cancel-btn">Cancel</button>
        <button type="button" data-action="cancel-copy-ready" data-ref="copy-render-ready-cancel-btn" hidden>Cancel</button>
        <button type="button" class="save-title" data-action="confirm-copy-ready" data-ref="copy-render-confirm-btn" hidden>Copy</button>
        <button type="button" class="save-title" data-action="dismiss-copy-render" data-ref="copy-render-dismiss-btn" hidden>Dismiss</button>
      </div>
    </div>
  </div>

  <div class="title-dialog-backdrop" data-ref="metadata-dialog" hidden
    role="dialog" aria-modal="true" aria-labelledby="mdzip-metadata-dialog-heading">
    <div class="title-dialog metadata-dialog">
      <h3 id="mdzip-metadata-dialog-heading">Document Information</h3>
      <dl data-ref="metadata-list"></dl>
      <h4>Libraries</h4>
      <dl data-ref="library-list"></dl>
      <div class="title-dialog-actions">
        <button type="button" class="save-title" data-action="close-metadata">Close</button>
      </div>
    </div>
  </div>

  <div class="title-dialog-backdrop" data-ref="name-dialog" hidden
    role="dialog" aria-modal="true" aria-labelledby="mdzip-name-dialog-heading">
    <div class="title-dialog">
      <h3 id="mdzip-name-dialog-heading" data-ref="name-dialog-heading">New Markdown File</h3>
      <input type="text" maxlength="260" data-ref="name-input" aria-label="File name" />
      <p class="title-dialog-validation" data-ref="name-validation" hidden></p>
      <div class="title-dialog-actions">
        <button type="button" data-action="cancel-name">Cancel</button>
        <button type="button" class="save-title" data-ref="name-confirm-btn">Create</button>
      </div>
    </div>
  </div>

  <div class="title-dialog-backdrop" data-ref="delete-dialog" hidden
    role="dialog" aria-modal="true" aria-labelledby="mdzip-delete-dialog-heading">
    <div class="title-dialog">
      <h3 id="mdzip-delete-dialog-heading">Delete File?</h3>
      <p data-ref="delete-dialog-text"></p>
      <div class="title-dialog-actions">
        <button type="button" data-action="cancel-delete">Cancel</button>
        <button type="button" class="danger-action" data-ref="delete-confirm-btn">Delete</button>
      </div>
    </div>
  </div>

  <div class="title-dialog-backdrop" data-ref="confirm-dialog" hidden
    role="dialog" aria-modal="true" aria-labelledby="mdzip-confirm-dialog-heading">
    <div class="title-dialog">
      <h3 id="mdzip-confirm-dialog-heading" data-ref="confirm-dialog-title"></h3>
      <p data-ref="confirm-dialog-text"></p>
      <div class="title-dialog-actions">
        <button type="button" data-action="cancel-confirm">Cancel</button>
        <button type="button" class="danger-action" data-ref="confirm-dialog-ok"></button>
      </div>
    </div>
  </div>

  <input type="file" data-ref="replace-input" hidden />
  <input type="file" data-ref="add-files-input" multiple hidden />

  <div class="nav-context-menu" data-ref="nav-menu" hidden role="menu"></div>

  <div class="mdzip-tooltip" data-ref="tooltip" role="tooltip" hidden></div>

  <div class="mdzip-copy-toast" data-ref="copy-toast" role="status" aria-live="polite" hidden></div>

  <p class="mdzip-empty" data-ref="empty-state">No MDZip workspace loaded.</p>
</section>
`;
