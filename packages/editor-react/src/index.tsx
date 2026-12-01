import { forwardRef, useEffect, useImperativeHandle, useRef, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MdzipWorkspaceView } from '@mdzip/editor';
import { PACKAGE_INFO } from './package-info.js';
import type {
  MdzipControlPolicy,
  MdzipControlPreset,
  MdzipContentDensity,
  MdzipColorScheme,
  MdzipColorSchemePreference,
  MdzipPreviewMaxWidth,
  MdzipPreviewWidthChoice,
  MdzipSystemColorScheme,
  MdzipConversionAction,
  MdzipConversionContext,
  MdzipDocumentChangeEvent,
  MdzipEditorCommand,
  MdzipOpenPathOptions,
  MdzipEditorSnapshot,
  MdzipEntryRenderContext,
  MdzipEntryRenderer,
  MdzipExternalLinkPolicy,
  MdzipFrontMatterOptions,
  MdzipLinkActivatedEvent,
  MdzipImageEditHandler,
  MdzipImageHydrationAnimation,
  MdzipImageInsertHandler,
  MdzipImageInsertMode,
  MdzipPackFilesContext,
  MdzipPackFilesInput,
  MdzipPackFilesRequest,
  MdzipPackFilesResult,
  MdzipMarkdownRenderExtension,
  MdzipMarkdownRenderer,
  MdzipNavigationMode,
  MdzipRemoveAssetOptions,
  MdzipSourceFormat,
  MdzipToolbarDensity,
  MdzipWorkspaceChange,
  MdzipWorkspaceLayout,
  MdzipWorkspaceMode,
  MdzipWorkspaceSave,
  MdzipWorkspaceSnapshot,
  MdzipAssetsProgress,
  MdzWorkspace,
  MdzWorkspaceAsset,
  MdzipFileAction,
  MdzipFileActionTarget,
  MdzipOutsideVideo,
  MdzipFileCardHelp,
  MdzipExtractedFile,
  MdzipExtractRequest,
  MdzipJsonValidity,
  MdzipOutlinePosition,
  MdzipOutlineViewOptions,
} from '@mdzip/editor';

/**
 * Catch-all entry render function. Returning a React node claims the entry's
 * content area; returning `undefined` delegates to the next registered entry
 * renderer or the built-in rendering.
 */
export type MdzipRenderEntry = (context: MdzipEntryRenderContext) => ReactNode | undefined;

// Identity-insensitive key for the rendering props: extensions and entry
// renderers are diffed by their stable name/id (and priority), so inline
// array literals with equivalent contents never trigger an update.
function renderingConfigKey(
  extensions: readonly MdzipMarkdownRenderExtension[] | undefined,
  entryRenderers: readonly MdzipEntryRenderer[] | undefined,
  frontMatter: MdzipFrontMatterOptions | undefined
): string {
  return JSON.stringify([
    (extensions ?? []).map((extension) => extension.name),
    (entryRenderers ?? []).map((renderer) => [renderer.id, renderer.priority ?? 0]),
    // frontMatter carries no functions, so plain deep equality via
    // JSON.stringify is enough — no need for the name/id treatment above.
    frontMatter ?? null,
  ]);
}

/**
 * Adapts the `renderEntry` render prop onto the framework-independent
 * `MdzipEntryRenderer` contract. The wrapper owns the React root: it is
 * created on mount, re-rendered on context updates and on every parent
 * commit (so entry content stays live with parent state), and unmounted on
 * destroy. The latest `renderEntry` closure is always read through this
 * adapter, so new function identities never re-mount anything.
 */
class ReactEntryAdapter implements MdzipEntryRenderer {
  public readonly id = 'mdzip-react-render-entry';
  public priority = 0;

  private renderEntry: MdzipRenderEntry | undefined;
  private root: Root | null = null;
  private context: MdzipEntryRenderContext | null = null;

  public matches(context: MdzipEntryRenderContext): boolean {
    return this.renderEntry ? this.renderEntry(context) !== undefined : false;
  }

  public mount(container: HTMLElement, context: MdzipEntryRenderContext) {
    this.context = context;
    this.root = createRoot(container);
    this.renderIntoRoot();
    return {
      update: (next: MdzipEntryRenderContext) => {
        this.context = next;
        this.renderIntoRoot();
      },
      destroy: () => {
        const root = this.root;
        this.root = null;
        this.context = null;
        // React warns when a root unmounts synchronously while another tree
        // renders; the core may destroy during a render-triggered teardown.
        queueMicrotask(() => root?.unmount());
      }
    };
  }

  public setRenderEntry(renderEntry: MdzipRenderEntry | undefined): void {
    this.renderEntry = renderEntry;
    this.renderIntoRoot();
  }

  private renderIntoRoot(): void {
    if (this.root && this.context) {
      this.root.render(this.renderEntry?.(this.context) ?? null);
    }
  }
}

function composeEntryRenderers(
  entryRenderers: readonly MdzipEntryRenderer[] | undefined,
  adapter: ReactEntryAdapter,
  renderEntry: MdzipRenderEntry | undefined
): readonly MdzipEntryRenderer[] {
  const explicit = entryRenderers ?? [];
  // Stable sort in the core keeps explicit renderers ahead of the catch-all
  // at equal priority.
  return renderEntry ? [...explicit, adapter] : explicit;
}

export interface MdzipWorkspaceProps {
  bytes?: Uint8Array | null;
  workspace?: MdzWorkspace | null;
  fileName?: string;
  /**
   * When `bytes` or `workspace` change and the workspace reopens, show the file
   * the user was on (if it's still there) instead of the entry point (#51).
   * A `fileName`-only change never reopens; the name is updated in place.
   */
  preserveSelectionOnReopen?: boolean;
  mode?: MdzipWorkspaceMode;
  sourceFormat?: MdzipSourceFormat;
  controls?: MdzipControlPreset | MdzipControlPolicy;
  toolbarDensity?: MdzipToolbarDensity;
  contentDensity?: MdzipContentDensity;
  imageHydrationAnimation?: MdzipImageHydrationAnimation;
  imageInsertMode?: MdzipImageInsertMode;
  imageInsertHandler?: MdzipImageInsertHandler;
  imageEditHandler?: MdzipImageEditHandler;
  initialLayout?: MdzipWorkspaceLayout;
  initialColorScheme?: MdzipColorSchemePreference;
  /** Preview reading-column width; the user can change it from the toolbar's page-width menu. */
  previewMaxWidth?: MdzipPreviewMaxWidth;
  /** What the color scheme menu's System choice follows instead of the OS setting (a host theme), with its own label and icon. */
  systemColorScheme?: MdzipSystemColorScheme;
  /**
   * Mounts the preview in chunks near the viewport instead of rendering the
   * whole document synchronously up front. Recommended for hosts that may
   * open very large documents. Defaults to `false`. Constructor-only, like
   * `initialColorScheme` — changing it recreates the view.
   */
  progressiveTextRendering?: boolean;
  /**
   * Shows archive SVGs that contain links inline, so the links can be
   * clicked (see the view option). Defaults to `true`. Constructor-only.
   */
  inlineSvgLinks?: boolean;
  /**
   * Loads every image as soon as the preview mounts, for a preview nobody
   * scrolls, such as an off-screen copy for printing (see the view option).
   * Defaults to `false`. Constructor-only.
   */
  eagerImages?: boolean;
  /** Extra file tree menu items for files, run by the host (see the view option). Read when the view is created. */
  hostFileActions?: readonly MdzipFileAction[];
  /** A line for the card of a file the preview can't show (see the view option). Whether there is one is read when the view is created. */
  fileNote?: (file: MdzipFileActionTarget) => string | null;
  /** Finds a video outside the archive, played once the reader allows it (see the view option). Whether there is one is read when the view is created. */
  resolveOutsideVideo?: (path: string, snapshot: MdzipWorkspaceSnapshot) => Promise<MdzipOutsideVideo | null>;
  /** A help link at the bottom of that card (see the view option). Read when the view is created. */
  fileCardHelp?: MdzipFileCardHelp;
  navigationMode?: MdzipNavigationMode;
  navigationButtonActive?: boolean;
  onChanged?: (event: MdzipWorkspaceChange) => void;
  onSaved?: (event: MdzipWorkspaceSave) => void;
  onWorkspaceChanged?: (event: MdzipDocumentChangeEvent) => void;
  onDocumentChanged?: (event: MdzipDocumentChangeEvent) => void;
  onAssetChanged?: (event: MdzipDocumentChangeEvent) => void;
  onManifestChanged?: (event: MdzipDocumentChangeEvent) => void;
  onSnapshotChanged?: (snapshot: MdzipWorkspaceSnapshot) => void;
  onSelectionChanged?: (snapshot: MdzipWorkspaceSnapshot) => void;
  onDirtyChanged?: (snapshot: MdzipWorkspaceSnapshot) => void;
  onValidationChanged?: (snapshot: MdzipWorkspaceSnapshot) => void;
  onColorSchemeChanged?: (colorScheme: MdzipColorScheme) => void;
  /** The user's Light / Dark / System choice from the toolbar menu. */
  onColorSchemePreferenceChanged?: (preference: MdzipColorSchemePreference) => void;
  /** The user's choice from the toolbar's page-width menu. */
  onPreviewWidthChanged?: (width: MdzipPreviewWidthChoice) => void;
  /** Fires when the preview HTML for the current selection is mounted. */
  onPreviewRendered?: (snapshot: MdzipWorkspaceSnapshot) => void;
  /** Fires once the mounted preview's images have finished loading. */
  onAssetsHydrated?: (snapshot: MdzipWorkspaceSnapshot) => void;
  onAssetsProgress?: (progress: MdzipAssetsProgress) => void;
  /**
   * Fires for every click on a preview link, before the view's own handling.
   * Call `event.preventDefault()` to take over navigation.
   */
  onLinkActivated?: (event: MdzipLinkActivatedEvent) => void;
  /**
   * Rendering policy for external links in the preview, e.g.
   * `{ target: '_blank' }` (adds `rel="noopener noreferrer"` by default).
   * Inline objects are safe: it re-applies when `target`, `rel` or
   * `predicate` change, without a re-render.
   */
  externalLinks?: MdzipExternalLinkPolicy;
  onFailed?: (error: unknown) => void;
  /**
   * Writes files taken out of the archive (the contents pane's Extract…), for
   * hosts that can write to disk themselves. With it, the menu says
   * **Extract…** instead of offering browser downloads. Whether it's given is
   * read when the view is created; the latest function is the one called.
   */
  onExtractFiles?: (request: MdzipExtractRequest) => void | Promise<void>;
  /**
   * The outline panel: `true` to open it, or options (`visible`, `position`,
   * `width`, `levels`, `collapse`, `label`). `visible` and `position` apply
   * live; the others are read when the view is created.
   */
  outline?: boolean | MdzipOutlineViewOptions;
  /** The reader showed or hid the outline from the toolbar. */
  onOutlineVisibilityChanged?: (visible: boolean) => void;
  /** The reader moved the outline panel to the other side from the toolbar. */
  onOutlinePositionChanged?: (position: MdzipOutlinePosition) => void;
  /** The reader finished dragging the outline panel to a new width (pixels). */
  onOutlineWidthChanged?: (width: number) => void;
  /** Shows spaces and tabs in the source editor. Applies live. */
  showWhitespace?: boolean;
  /** The reader showed or hid whitespace from the toolbar. */
  onWhitespaceVisibilityChanged?: (visible: boolean) => void;
  /** How `manifest.json` opens: `'form'` (the default) or `'json'`. Read when the view is created. */
  manifestView?: 'form' | 'json';
  /** The status line under the editor for `.json` files. Defaults to `true`. Read when the view is created. */
  jsonStatus?: boolean;
  /** The open `.json` file's validity (debounced while typing), or `null`s for other files. */
  onJsonValidityChanged?: (validity: MdzipJsonValidity | null, path: string | null) => void;
  /**
   * Host hook for the markdown→MDZ conversion flow. Return/resolve `true`
   * to take over (the built-in conversion dialog is suppressed).
   */
  onConversionRequested?: (
    action: MdzipConversionAction,
    context: MdzipConversionContext
  ) => boolean | Promise<boolean>;
  /**
   * Host hook for the folder→.mdz packing decision surfaced by
   * `packFilesAsWorkspace()`. Same return contract as `onConversionRequested`.
   */
  onPackRequested?: (
    request: MdzipPackFilesRequest,
    context: MdzipPackFilesContext
  ) => boolean | Promise<boolean>;
  /**
   * Custom markdown renderer. Keep the reference stable (module scope or
   * useMemo): identity changes apply via a cheap preview re-render, never a
   * workspace rebuild.
   */
  markdownRenderer?: MdzipMarkdownRenderer;
  /** Markdown pipeline extensions, diffed by `name` — inline arrays are safe. */
  markdownExtensions?: readonly MdzipMarkdownRenderExtension[];
  /** Entry renderers, diffed by `id`/`priority` — inline arrays are safe. */
  entryRenderers?: readonly MdzipEntryRenderer[];
  /**
   * Controls how a leading `---`-delimited YAML front matter block renders
   * in the preview — display (table/raw), the collapsible expander, and its
   * label. Front matter handling is always registered (unlike
   * `markdownExtensions`); this only configures it. Diffed by deep equality
   * — inline object literals are safe.
   */
  frontMatter?: MdzipFrontMatterOptions;
  /**
   * Catch-all entry render function. Return a React node to claim the
   * selected entry's content area, or `undefined` to delegate to
   * `entryRenderers` and the built-in rendering. The wrapper owns the React
   * root lifecycle, and the content stays live with parent state — inline
   * closures are safe and never re-mount.
   */
  renderEntry?: MdzipRenderEntry;
  /** Matching priority of `renderEntry` relative to `entryRenderers`. Default 0. */
  renderEntryPriority?: number;
}

export interface MdzipWorkspaceHandle {
  canExecuteCommand(command: MdzipEditorCommand): boolean;
  executeCommand(command: MdzipEditorCommand, file?: File): Promise<boolean>;
  convertToMdz(): Promise<boolean>;
  flush(): Promise<MdzipEditorSnapshot | null>;
  serialize(): Promise<Blob | null>;
  getCurrentSnapshot(): Promise<MdzipEditorSnapshot | null>;
  whenRendered(): Promise<void>;
  /** See `MdzipWorkspaceView.scrollToAnchor` — waits for the preview to mount. */
  scrollToAnchor(anchor: string): Promise<boolean>;
  getAvailableAnchors(): string[];
  /** See `MdzipWorkspaceView.openPath` — opens another file, optionally at an anchor. */
  openPath(path: string, options?: MdzipOpenPathOptions): Promise<boolean>;
  /** The archive path of the file currently shown, or null before a workspace opens. */
  getCurrentPath(): string | null;
  markPersisted(): void;
  /** Shows or hides the outline panel (without calling `onOutlineVisibilityChanged`). */
  setOutlineVisible(visible: boolean): void;
  /** Puts the outline panel on the left or the right of the document. */
  setOutlinePosition(position: MdzipOutlinePosition): void;
  /** Switches to Edit (`'source'`), Split or View (`'preview'`), as the toolbar's buttons do. */
  setLayout(layout: MdzipWorkspaceLayout): Promise<void>;
  /** The archive's files as `{ path, bytes }`, by file or folder path (see the view's `extractFiles()`). */
  extractFiles(paths: readonly string[], options?: { includeFolders?: boolean }): Promise<MdzipExtractedFile[]>;
  addAsset(archivePath: string, fileBytes: Uint8Array): Promise<void>;
  replaceAsset(archivePath: string, fileBytes: Uint8Array): Promise<boolean>;
  /** Asks the file actions' labels and `fileNote` again (see the view's `refreshFileActions()`). */
  refreshFileActions(): void;
  removeAsset(archivePath: string, options?: MdzipRemoveAssetOptions): Promise<boolean>;
  removeFile(archivePath: string): Promise<boolean>;
  renameFile(oldPath: string, newPath: string): Promise<boolean>;
  setEntryPoint(archivePath: string): Promise<boolean>;
  setCoverImage(archivePath: string | null): Promise<boolean>;
  listAssets(): MdzWorkspaceAsset[];
  focus(): void;
  packFilesAsWorkspace(
    files: readonly MdzipPackFilesInput[],
    options?: { title?: string; fileName?: string }
  ): Promise<MdzipPackFilesResult | null>;
}

export const MdzipWorkspace = forwardRef<MdzipWorkspaceHandle, MdzipWorkspaceProps>(
function MdzipWorkspace({
  bytes,
  workspace,
  fileName = 'document.mdz',
  preserveSelectionOnReopen = false,
  mode = 'read-only',
  sourceFormat,
  controls = 'viewer',
  toolbarDensity,
  contentDensity,
  imageHydrationAnimation,
  imageInsertMode,
  imageInsertHandler,
  imageEditHandler,
  initialLayout,
  initialColorScheme,
  previewMaxWidth,
  systemColorScheme,
  progressiveTextRendering,
  inlineSvgLinks,
  eagerImages,
  hostFileActions,
  fileNote,
  resolveOutsideVideo,
  fileCardHelp,
  navigationMode,
  navigationButtonActive,
  onChanged,
  onSaved,
  onWorkspaceChanged,
  onDocumentChanged,
  onAssetChanged,
  onManifestChanged,
  onSnapshotChanged,
  onSelectionChanged,
  onDirtyChanged,
  onValidationChanged,
  onColorSchemeChanged,
  onColorSchemePreferenceChanged,
  onPreviewWidthChanged,
  onPreviewRendered,
  onAssetsHydrated,
  onAssetsProgress,
  onLinkActivated,
  externalLinks,
  onFailed,
  onExtractFiles,
  outline,
  onOutlineVisibilityChanged,
  onOutlinePositionChanged,
  onOutlineWidthChanged,
  showWhitespace,
  onWhitespaceVisibilityChanged,
  manifestView,
  jsonStatus,
  onJsonValidityChanged,
  onConversionRequested,
  onPackRequested,
  markdownRenderer,
  markdownExtensions,
  entryRenderers,
  frontMatter,
  renderEntry,
  renderEntryPriority,
}, forwardedRef) {
  const ref = useRef<HTMLDivElement>(null);
  const viewRef = useRef<MdzipWorkspaceView | null>(null);
  const adapterRef = useRef<ReactEntryAdapter | null>(null);
  if (!adapterRef.current) {
    adapterRef.current = new ReactEntryAdapter();
  }
  adapterRef.current.priority = renderEntryPriority ?? 0;

  // Callbacks and content are read through refs at event/recreate time so
  // that new prop identities (e.g. inline handlers) never force a view
  // rebuild — only the view-config props below do.
  const callbacksRef = useRef({
    onChanged,
    onSaved,
    onWorkspaceChanged,
    onDocumentChanged,
    onAssetChanged,
    onManifestChanged,
    onSnapshotChanged,
    onSelectionChanged,
    onDirtyChanged,
    onValidationChanged,
    onColorSchemeChanged,
    onColorSchemePreferenceChanged,
    onPreviewWidthChanged,
    onPreviewRendered,
    onAssetsHydrated,
    onAssetsProgress,
    onLinkActivated,
    onFailed,
    onExtractFiles,
    onOutlineVisibilityChanged,
    onOutlinePositionChanged,
    onOutlineWidthChanged,
    onWhitespaceVisibilityChanged,
    onJsonValidityChanged,
    onConversionRequested,
    onPackRequested,
    imageInsertHandler,
    imageEditHandler,
  });
  callbacksRef.current = {
    onChanged,
    onSaved,
    onWorkspaceChanged,
    onDocumentChanged,
    onAssetChanged,
    onManifestChanged,
    onSnapshotChanged,
    onSelectionChanged,
    onDirtyChanged,
    onValidationChanged,
    onColorSchemeChanged,
    onColorSchemePreferenceChanged,
    onPreviewWidthChanged,
    onPreviewRendered,
    onAssetsHydrated,
    onAssetsProgress,
    onLinkActivated,
    onFailed,
    onExtractFiles,
    onOutlineVisibilityChanged,
    onOutlinePositionChanged,
    onOutlineWidthChanged,
    onWhitespaceVisibilityChanged,
    onJsonValidityChanged,
    onConversionRequested,
    onPackRequested,
    imageInsertHandler,
    imageEditHandler,
  };

  const externalLinksRef = useRef(externalLinks);
  externalLinksRef.current = externalLinks;

  const contentRef = useRef({ bytes, workspace, mode, sourceFormat, fileName });
  contentRef.current = { bytes, workspace, mode, sourceFormat, fileName };

  const controlsRef = useRef({
    controls, toolbarDensity, contentDensity, imageHydrationAnimation, imageInsertMode, previewMaxWidth, systemColorScheme
  });
  controlsRef.current = {
    controls, toolbarDensity, contentDensity, imageHydrationAnimation, imageInsertMode, previewMaxWidth, systemColorScheme
  };

  // Read when the view is created; a new array each render doesn't rebuild the view.
  const hostFileActionsRef = useRef(hostFileActions);
  hostFileActionsRef.current = hostFileActions;
  const fileNoteRef = useRef(fileNote);
  fileNoteRef.current = fileNote;
  const resolveOutsideVideoRef = useRef(resolveOutsideVideo);
  resolveOutsideVideoRef.current = resolveOutsideVideo;
  const fileCardHelpRef = useRef(fileCardHelp);
  fileCardHelpRef.current = fileCardHelp;

  // Read when the view is created, like hostFileActions.
  const createOnlyRef = useRef({ outline, showWhitespace, manifestView, jsonStatus, hasExtract: onExtractFiles !== undefined });
  createOnlyRef.current = { outline, showWhitespace, manifestView, jsonStatus, hasExtract: onExtractFiles !== undefined };

  // Latest rendering props, read at view-create and apply time so prop
  // identity changes alone never rebuild the workspace view.
  const renderingRef = useRef({ markdownRenderer, markdownExtensions, entryRenderers, frontMatter, renderEntry });
  renderingRef.current = { markdownRenderer, markdownExtensions, entryRenderers, frontMatter, renderEntry };
  const renderingKey = renderingConfigKey(
    markdownExtensions,
    composeEntryRenderers(entryRenderers, adapterRef.current, renderEntry),
    frontMatter
  );

  // Keep the mounted entry content live with parent state: every commit
  // re-renders the adapter's root with the latest renderEntry closure.
  useEffect(() => {
    adapterRef.current?.setRenderEntry(renderEntry);
  });

  useImperativeHandle(forwardedRef, () => ({
    canExecuteCommand: (command) => viewRef.current?.canExecuteCommand(command) ?? false,
    executeCommand: (command, file) =>
      viewRef.current?.executeCommand(command, file) ?? Promise.resolve(false),
    convertToMdz: () => viewRef.current?.convertToMdz() ?? Promise.resolve(false),
    flush: () => viewRef.current?.flush() ?? Promise.resolve(null),
    serialize: () => viewRef.current?.serialize() ?? Promise.resolve(null),
    getCurrentSnapshot: () => viewRef.current?.getCurrentSnapshot() ?? Promise.resolve(null),
    whenRendered: () => viewRef.current?.whenRendered() ?? Promise.resolve(),
    scrollToAnchor: (anchor) => viewRef.current?.scrollToAnchor(anchor) ?? Promise.resolve(false),
    getAvailableAnchors: () => viewRef.current?.getAvailableAnchors() ?? [],
    openPath: (path, options) => viewRef.current?.openPath(path, options) ?? Promise.resolve(false),
    getCurrentPath: () => viewRef.current?.getCurrentPath() ?? null,
    markPersisted: () => viewRef.current?.markPersisted(),
    setOutlineVisible: (visible) => viewRef.current?.setOutlineVisible(visible),
    setOutlinePosition: (position) => viewRef.current?.setOutlinePosition(position),
    setLayout: (layout) => viewRef.current?.setLayout(layout) ?? Promise.resolve(),
    extractFiles: (paths, options) => viewRef.current?.extractFiles(paths, options) ?? Promise.resolve([]),
    addAsset: (archivePath, fileBytes) =>
      viewRef.current?.addAsset(archivePath, fileBytes) ?? Promise.resolve(),
    replaceAsset: (archivePath, fileBytes) =>
      viewRef.current?.replaceAsset(archivePath, fileBytes) ?? Promise.resolve(false),
    refreshFileActions: () => viewRef.current?.refreshFileActions(),
    removeAsset: (archivePath, options) =>
      viewRef.current?.removeAsset(archivePath, options) ?? Promise.resolve(false),
    removeFile: (archivePath) =>
      viewRef.current?.removeFile(archivePath) ?? Promise.resolve(false),
    renameFile: (oldPath, newPath) =>
      viewRef.current?.renameFile(oldPath, newPath) ?? Promise.resolve(false),
    setEntryPoint: (archivePath) =>
      viewRef.current?.setEntryPoint(archivePath) ?? Promise.resolve(false),
    setCoverImage: (archivePath) =>
      viewRef.current?.setCoverImage(archivePath) ?? Promise.resolve(false),
    listAssets: () => viewRef.current?.listAssets() ?? [],
    focus: () => viewRef.current?.focus(),
    packFilesAsWorkspace: (files, options) =>
      viewRef.current?.packFilesAsWorkspace(files, options) ?? Promise.resolve(null)
  }), []);

  const firstCreateRef = useRef(true);

  useEffect(() => {
    if (!ref.current) return;
    const view = new MdzipWorkspaceView(ref.current, {
      libraries: [PACKAGE_INFO],
      controls: controlsRef.current.controls,
      toolbarDensity: controlsRef.current.toolbarDensity,
      contentDensity: controlsRef.current.contentDensity,
      imageHydrationAnimation: controlsRef.current.imageHydrationAnimation,
      imageInsertMode: controlsRef.current.imageInsertMode,
      initialLayout,
      initialColorScheme,
      previewMaxWidth: controlsRef.current.previewMaxWidth,
      systemColorScheme: controlsRef.current.systemColorScheme,
      progressiveTextRendering,
      inlineSvgLinks,
      eagerImages,
      hostFileActions: hostFileActionsRef.current,
      fileNote: fileNoteRef.current ? (file) => fileNoteRef.current?.(file) ?? null : undefined,
      resolveOutsideVideo: resolveOutsideVideoRef.current
        ? (path, snapshot) => resolveOutsideVideoRef.current?.(path, snapshot) ?? Promise.resolve(null)
        : undefined,
      fileCardHelp: fileCardHelpRef.current,
      navigationMode,
      navigationButtonActive,
      onChanged: (bytes, snapshot) => callbacksRef.current.onChanged?.({ bytes, snapshot }),
      onSaved: (bytes, snapshot) => callbacksRef.current.onSaved?.({ bytes, snapshot }),
      onWorkspaceChanged: (event) => callbacksRef.current.onWorkspaceChanged?.(event),
      onDocumentChanged: (event) => callbacksRef.current.onDocumentChanged?.(event),
      onAssetChanged: (event) => callbacksRef.current.onAssetChanged?.(event),
      onManifestChanged: (event) => callbacksRef.current.onManifestChanged?.(event),
      onSnapshotChanged: (snapshot) => callbacksRef.current.onSnapshotChanged?.(snapshot),
      onSelectionChanged: (snapshot) => callbacksRef.current.onSelectionChanged?.(snapshot),
      onDirtyChanged: (snapshot) => callbacksRef.current.onDirtyChanged?.(snapshot),
      onValidationChanged: (snapshot) => callbacksRef.current.onValidationChanged?.(snapshot),
      onColorSchemeChanged: (colorScheme) => callbacksRef.current.onColorSchemeChanged?.(colorScheme),
      onColorSchemePreferenceChanged: (preference) =>
        callbacksRef.current.onColorSchemePreferenceChanged?.(preference),
      onPreviewWidthChanged: (width) => callbacksRef.current.onPreviewWidthChanged?.(width),
      onPreviewRendered: (snapshot) => callbacksRef.current.onPreviewRendered?.(snapshot),
      onAssetsHydrated: (snapshot) => callbacksRef.current.onAssetsHydrated?.(snapshot),
      onAssetsProgress: (progress) => callbacksRef.current.onAssetsProgress?.(progress),
      onLinkActivated: (event) => callbacksRef.current.onLinkActivated?.(event),
      externalLinks: externalLinksRef.current,
      onFailed: (e) => callbacksRef.current.onFailed?.(e),
      onExtractFiles: createOnlyRef.current.hasExtract
        ? (request) => callbacksRef.current.onExtractFiles?.(request)
        : undefined,
      outline: createOnlyRef.current.outline,
      onOutlineVisibilityChanged: (visible) => callbacksRef.current.onOutlineVisibilityChanged?.(visible),
      onOutlinePositionChanged: (position) => callbacksRef.current.onOutlinePositionChanged?.(position),
      onOutlineWidthChanged: (width) => callbacksRef.current.onOutlineWidthChanged?.(width),
      showWhitespace: createOnlyRef.current.showWhitespace,
      onWhitespaceVisibilityChanged: (visible) => callbacksRef.current.onWhitespaceVisibilityChanged?.(visible),
      manifestView: createOnlyRef.current.manifestView,
      jsonStatus: createOnlyRef.current.jsonStatus,
      onJsonValidityChanged: (validity, path) => callbacksRef.current.onJsonValidityChanged?.(validity, path),
      // A hook returning false falls back to the built-in dialog, same as no
      // hook at all, so the always-present delegate is behavior-preserving.
      onConversionRequested: (action, context) =>
        callbacksRef.current.onConversionRequested?.(action, context) ?? false,
      onPackRequested: (request, context) =>
        callbacksRef.current.onPackRequested?.(request, context) ?? false,
      imageInsertHandler: (request) =>
        callbacksRef.current.imageInsertHandler?.(request),
      imageEditHandler: (request) =>
        callbacksRef.current.imageEditHandler?.(request),
      markdownRenderer: renderingRef.current.markdownRenderer,
      markdownExtensions: renderingRef.current.markdownExtensions,
      entryRenderers: composeEntryRenderers(
        renderingRef.current.entryRenderers,
        adapterRef.current!,
        renderingRef.current.renderEntry
      ),
      frontMatter: renderingRef.current.frontMatter,
    });
    viewRef.current = view;
    if (firstCreateRef.current) {
      // Initial open is handled by the content effect below.
      firstCreateRef.current = false;
    } else {
      const content = contentRef.current;
      const openOptions = {
        mode: content.mode,
        sourceFormat: content.sourceFormat,
        fileName: content.fileName,
      };
      if (content.workspace) {
        void view.openWorkspace(content.workspace, openOptions);
      } else if (content.bytes) {
        void view.open(content.bytes, openOptions);
      }
    }
    return () => { view.destroy(); viewRef.current = null; };
  }, [
    initialLayout,
    initialColorScheme,
    progressiveTextRendering,
    inlineSvgLinks,
    eagerImages,
    navigationMode,
    navigationButtonActive
  ]);

  const externalLinksTarget = externalLinks?.target;
  const externalLinksRel = externalLinks?.rel;
  const externalLinksPredicate = externalLinks?.predicate;
  const hasExternalLinks = externalLinks !== undefined;
  useEffect(() => {
    viewRef.current?.setExternalLinks(externalLinksRef.current);
  }, [externalLinksTarget, externalLinksRel, externalLinksPredicate, hasExternalLinks]);

  useEffect(() => {
    viewRef.current?.setControls(controls);
  }, [controls]);

  // The outline's visibility and side apply live; inline objects are safe.
  const outlineVisible = typeof outline === 'object' ? outline.visible ?? false : outline ?? false;
  const outlinePosition = typeof outline === 'object' ? outline.position : undefined;
  useEffect(() => {
    viewRef.current?.setOutlineVisible(outlineVisible);
  }, [outlineVisible]);
  useEffect(() => {
    if (outlinePosition) {
      viewRef.current?.setOutlinePosition(outlinePosition);
    }
  }, [outlinePosition]);
  useEffect(() => {
    if (showWhitespace !== undefined) {
      viewRef.current?.setWhitespaceVisible(showWhitespace);
    }
  }, [showWhitespace]);

  useEffect(() => {
    viewRef.current?.setDensityOptions({ toolbarDensity, contentDensity });
  }, [toolbarDensity, contentDensity]);

  useEffect(() => {
    viewRef.current?.setPreviewMaxWidth(previewMaxWidth);
  }, [previewMaxWidth]);

  useEffect(() => {
    viewRef.current?.setSystemColorScheme(systemColorScheme ?? null);
  }, [systemColorScheme]);

  useEffect(() => {
    viewRef.current?.setImageHydrationAnimation(imageHydrationAnimation);
  }, [imageHydrationAnimation]);

  useEffect(() => {
    viewRef.current?.setImageInsertOptions({
      imageInsertMode,
      imageInsertHandler: (request) =>
        callbacksRef.current.imageInsertHandler?.(request),
    });
  }, [imageInsertMode, imageInsertHandler]);

  useEffect(() => {
    viewRef.current?.setImageEditOptions({
      imageEditHandler: (request) =>
        callbacksRef.current.imageEditHandler?.(request),
    });
  }, [imageEditHandler]);

  // Read at reopen time; toggling it alone never reopens.
  const preserveSelectionRef = useRef(preserveSelectionOnReopen);
  preserveSelectionRef.current = preserveSelectionOnReopen;
  // What the view last opened, to tell a fileName-only change (renamed in
  // place, #51) from a content change (reopen).
  const openedRef = useRef<{
    bytes?: Uint8Array | null;
    workspace?: MdzWorkspace | null;
    mode: MdzipWorkspaceMode;
    sourceFormat?: MdzipSourceFormat;
  } | null>(null);
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const opened = openedRef.current;
    const sameContent = opened !== null && opened.bytes === bytes && opened.workspace === workspace
      && opened.mode === mode && opened.sourceFormat === sourceFormat;
    if (sameContent && view.setFileName(fileName)) {
      return;
    }
    const initialPath = preserveSelectionRef.current && opened ? view.getCurrentPath() ?? undefined : undefined;
    if (workspace) {
      void view.openWorkspace(workspace, { mode, sourceFormat, fileName, initialPath });
    } else if (bytes) {
      void view.open(bytes, { mode, sourceFormat, fileName, initialPath });
    } else {
      return;
    }
    openedRef.current = { bytes, workspace, mode, sourceFormat };
  }, [bytes, workspace, mode, sourceFormat, fileName]);

  // Rendering config updates apply in place — never a view rebuild. Arrays
  // re-apply only when their name/id key changes; the renderer re-applies on
  // identity change (a cheap preview re-render). The first run is skipped:
  // view creation already received the current values.
  const renderingAppliedRef = useRef(false);
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (!renderingAppliedRef.current) {
      renderingAppliedRef.current = true;
      return;
    }
    view.setRenderingOptions({
      markdownRenderer: renderingRef.current.markdownRenderer ?? null,
      markdownExtensions: renderingRef.current.markdownExtensions ?? [],
      entryRenderers: composeEntryRenderers(
        renderingRef.current.entryRenderers,
        adapterRef.current!,
        renderingRef.current.renderEntry
      ),
      // Explicit {} fallback (not undefined) so removing the prop resets to
      // the view's own default rather than leaving the last value in place —
      // setRenderingOptions only touches fields it's actually given.
      frontMatter: renderingRef.current.frontMatter ?? {},
    });
  }, [markdownRenderer, renderingKey]);

  return <div ref={ref} style={{ height: '100%', overflow: 'hidden' }} />;
});
