import {
  AfterContentInit,
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ContentChildren,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  QueryList,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { MdzipEntryRendererDirective } from './entry-renderer.directive';
import { PACKAGE_INFO } from './package-info.js';
import { MdzipWorkspaceView } from '@mdzip/editor';
import type {
  MdzipAssetsProgress,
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
  MdzipEditorCommand,
  MdzipOpenPathOptions,
  MdzipPackFilesContext,
  MdzipPackFilesInput,
  MdzipPackFilesRequest,
  MdzipPackFilesResult,
  MdzipDocumentChangeEvent,
  MdzipEditorSnapshot,
  MdzipEntryRenderer,
  MdzipExternalLinkPolicy,
  MdzipFrontMatterOptions,
  MdzipLinkActivatedEvent,
  MdzipMarkdownRenderExtension,
  MdzipMarkdownRenderer,
  MdzipImageEditHandler,
  MdzipImageHydrationAnimation,
  MdzipImageInsertHandler,
  MdzipImageInsertMode,
  MdzipNavigationMode,
  MdzipRemoveAssetOptions,
  MdzipSourceFormat,
  MdzipToolbarDensity,
  MdzWorkspace,
  MdzWorkspaceAsset,
  MdzipWorkspaceChange,
  MdzipWorkspaceLayout,
  MdzipWorkspaceMode,
  MdzipWorkspaceSave,
  MdzipWorkspaceSnapshot,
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

/** What `jsonValidityChanged` emits: the open `.json` file's validity, or `null`s when another kind of file is open. */
export interface MdzipJsonValidityChange {
  validity: MdzipJsonValidity | null;
  path: string | null;
}

// Identity-insensitive key for the rendering inputs: extensions and entry
// renderers are diffed by their stable name/id (and priority), so template
// expressions that build new arrays each change-detection cycle never
// trigger an update.
function renderingConfigKey(
  extensions: readonly MdzipMarkdownRenderExtension[],
  entryRenderers: readonly MdzipEntryRenderer[],
  frontMatter: MdzipFrontMatterOptions
): string {
  return JSON.stringify([
    extensions.map((extension) => extension.name),
    entryRenderers.map((renderer) => [renderer.id, renderer.priority ?? 0]),
    // frontMatter carries no functions, so plain deep equality via
    // JSON.stringify is enough — no need for the name/id treatment above.
    frontMatter,
  ]);
}

@Component({
  selector: 'mdzip-workspace',
  standalone: true,
  template: '<div #host></div>',
  styles: [':host { display: block; height: 100%; } div { height: 100%; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MdzipWorkspaceComponent implements AfterContentInit, AfterViewInit, OnChanges, OnDestroy {
  @Input() bytes: Uint8Array | null = null;
  @Input() workspace: MdzWorkspace | null = null;
  @Input() fileName = 'document.mdz';
  /**
   * When `bytes` or `workspace` change and the workspace reopens, show the file
   * the user was on (if it's still there) instead of the entry point (#51).
   * A `fileName`-only change never reopens; the name is updated in place.
   */
  @Input() preserveSelectionOnReopen = false;
  @Input() mode: MdzipWorkspaceMode = 'read-only';
  @Input() sourceFormat?: MdzipSourceFormat;
  /**
   * Dedicated Worker running `@mdzip/editor`'s `mdz-archive.worker.js`. When
   * provided, archive parsing and reads happen off the main thread instead of
   * blocking it — recommended for large archives. The host constructs the
   * `Worker` (asset URL resolution varies by build tooling); this component
   * forwards it to `MdzipWorkspaceService` unchanged and does not own its
   * lifecycle beyond that.
   */
  @Input() worker?: Worker;
  @Input() controls: MdzipControlPreset | MdzipControlPolicy = 'viewer';
  @Input() toolbarDensity?: MdzipToolbarDensity;
  @Input() contentDensity?: MdzipContentDensity;
  @Input() imageHydrationAnimation?: MdzipImageHydrationAnimation;
  @Input() imageInsertMode?: MdzipImageInsertMode;
  @Input() imageInsertHandler?: MdzipImageInsertHandler;
  @Input() imageEditHandler?: MdzipImageEditHandler;
  @Input() initialLayout?: MdzipWorkspaceLayout;
  @Input() initialColorScheme?: MdzipColorSchemePreference;
  /** Preview reading-column width; the user can change it from the toolbar's page-width menu. */
  @Input() previewMaxWidth?: MdzipPreviewMaxWidth;
  /** What the color scheme menu's System choice follows instead of the OS setting (a host theme), with its own label and icon. */
  @Input() systemColorScheme?: MdzipSystemColorScheme;
  /**
   * Mounts the preview in chunks near the viewport instead of rendering the
   * whole document synchronously up front. Recommended for hosts that may
   * open very large documents. Defaults to `false`. Constructor-only, like
   * `initialColorScheme` — changing it recreates the view.
   */
  @Input() progressiveTextRendering?: boolean;
  /**
   * Shows archive SVGs that contain links inline, so the links can be
   * clicked (see the view option). Defaults to `true`. Constructor-only.
   */
  @Input() inlineSvgLinks?: boolean;
  /**
   * Loads every image as soon as the preview mounts, for a preview nobody
   * scrolls, such as an off-screen copy for printing (see the view option).
   * Defaults to `false`. Constructor-only.
   */
  @Input() eagerImages?: boolean;
  /** Extra file tree menu items for files, run by the host (see the view option). Read when the view is created. */
  @Input() hostFileActions?: readonly MdzipFileAction[];
  /** A line for the card of a file the preview can't show (see the view option). Read when the view is created. */
  @Input() fileNote?: (file: MdzipFileActionTarget) => string | null;
  /** A help link at the bottom of that card (see the view option). Read when the view is created. */
  @Input() fileCardHelp?: MdzipFileCardHelp;
  /** Finds a video outside the archive, played once the reader allows it (see the view option). Whether there is one is read when the view is created. */
  @Input() resolveOutsideVideo?: (path: string, snapshot: MdzipWorkspaceSnapshot) => Promise<MdzipOutsideVideo | null>;
  @Input() navigationMode: MdzipNavigationMode = 'editor';
  @Input() navigationButtonActive = true;
  /**
   * Host hook for the markdown→MDZ conversion flow. An input function (not an
   * output) because it must return/resolve `true` to suppress the built-in
   * conversion dialog.
   */
  @Input() onConversionRequested?: (
    action: MdzipConversionAction,
    context: MdzipConversionContext
  ) => boolean | Promise<boolean>;
  /**
   * Host hook for the folder→.mdz packing decision surfaced by
   * `packFilesAsWorkspace()`. Same input-not-output reasoning as
   * `onConversionRequested`.
   */
  @Input() onPackRequested?: (
    request: MdzipPackFilesRequest,
    context: MdzipPackFilesContext
  ) => boolean | Promise<boolean>;
  /**
   * Custom markdown renderer. Keep the reference stable: identity changes
   * apply via a cheap preview re-render, never a workspace rebuild.
   */
  @Input() markdownRenderer?: MdzipMarkdownRenderer;
  /** Markdown pipeline extensions, diffed by `name`. */
  @Input() markdownExtensions: readonly MdzipMarkdownRenderExtension[] = [];
  /** Entry renderers, diffed by `id`/`priority`. */
  @Input() entryRenderers: readonly MdzipEntryRenderer[] = [];
  /**
   * Controls how a leading `---`-delimited YAML front matter block renders
   * in the preview — display (table/raw), the collapsible expander, and its
   * label. Front matter handling is always registered (unlike
   * `markdownExtensions`); this only configures it. Diffed by deep equality
   * — object literals produced fresh each change-detection cycle are safe.
   */
  @Input() frontMatter: MdzipFrontMatterOptions = {};
  /**
   * Rendering policy for external links in the preview, e.g.
   * `{ target: '_blank' }` (adds `rel="noopener noreferrer"` by default).
   * Changes re-apply to the mounted preview without a re-render.
   */
  @Input() externalLinks?: MdzipExternalLinkPolicy;
  /**
   * Writes files taken out of the archive (the contents pane's Extract…), for
   * hosts that can write to disk themselves. With it, the menu says
   * **Extract…** instead of offering browser downloads. An input function,
   * like `onConversionRequested`, because the view waits for it. Read when the
   * view is created.
   */
  @Input() onExtractFiles?: (request: MdzipExtractRequest) => void | Promise<void>;
  /**
   * The outline panel: `true` to open it, or options (`visible`, `position`,
   * `width`, `levels`, `collapse`, `label`). `visible` and `position` apply
   * live; the others are read when the view is created.
   */
  @Input() outline?: boolean | MdzipOutlineViewOptions;
  /** Shows spaces and tabs in the source editor. Applies live. */
  @Input() showWhitespace?: boolean;
  /** How `manifest.json` opens: `'form'` (the default) or `'json'`. Read when the view is created. */
  @Input() manifestView?: 'form' | 'json';
  /** The status line under the editor for `.json` files. Defaults to `true`. Read when the view is created. */
  @Input() jsonStatus?: boolean;
  @Output() readonly changed = new EventEmitter<MdzipWorkspaceChange>();
  @Output() readonly saved = new EventEmitter<MdzipWorkspaceSave>();
  @Output() readonly workspaceChanged = new EventEmitter<MdzipDocumentChangeEvent>();
  @Output() readonly documentChanged = new EventEmitter<MdzipDocumentChangeEvent>();
  @Output() readonly assetChanged = new EventEmitter<MdzipDocumentChangeEvent>();
  @Output() readonly manifestChanged = new EventEmitter<MdzipDocumentChangeEvent>();
  @Output() readonly snapshotChanged = new EventEmitter<MdzipWorkspaceSnapshot>();
  @Output() readonly selectionChanged = new EventEmitter<MdzipWorkspaceSnapshot>();
  @Output() readonly dirtyChanged = new EventEmitter<MdzipWorkspaceSnapshot>();
  @Output() readonly validationChanged = new EventEmitter<MdzipWorkspaceSnapshot>();
  @Output() readonly colorSchemeChanged = new EventEmitter<MdzipColorScheme>();
  /** Emits the user's Light / Dark / System choice from the toolbar menu. */
  @Output() readonly colorSchemePreferenceChanged = new EventEmitter<MdzipColorSchemePreference>();
  /** Emits the user's choice from the toolbar's page-width menu. */
  @Output() readonly previewWidthChanged = new EventEmitter<MdzipPreviewWidthChoice>();
  /** Emits when the preview HTML for the current selection is mounted. */
  @Output() readonly previewRendered = new EventEmitter<MdzipWorkspaceSnapshot>();
  /** Emits once the mounted preview's images have finished loading. */
  @Output() readonly assetsHydrated = new EventEmitter<MdzipWorkspaceSnapshot>();
  @Output() readonly assetsProgress = new EventEmitter<MdzipAssetsProgress>();
  /**
   * Emits for every click on a preview link, before the view's own handling.
   * Call `event.preventDefault()` in the handler to take over navigation.
   */
  @Output() readonly linkActivated = new EventEmitter<MdzipLinkActivatedEvent>();
  @Output() readonly failed = new EventEmitter<unknown>();
  /** Emits when the reader shows or hides the outline from the toolbar. */
  @Output() readonly outlineVisibilityChanged = new EventEmitter<boolean>();
  /** Emits the outline panel's side when the reader moves it from the toolbar. */
  @Output() readonly outlinePositionChanged = new EventEmitter<MdzipOutlinePosition>();
  /** Emits the outline panel's width (pixels) when the reader finishes dragging its edge. */
  @Output() readonly outlineWidthChanged = new EventEmitter<number>();
  /** Emits when the reader shows or hides whitespace from the toolbar. */
  @Output() readonly whitespaceVisibilityChanged = new EventEmitter<boolean>();
  /** Emits (debounced, while typing) the open `.json` file's validity. */
  @Output() readonly jsonValidityChanged = new EventEmitter<MdzipJsonValidityChange>();

  @ViewChild('host') private readonly hostRef!: ElementRef<HTMLDivElement>;
  /**
   * `<ng-template mdzipEntryRenderer>` declarations projected into the
   * component. Each becomes an entry renderer appended after the
   * `entryRenderers` input (stable sort keeps the input ahead at equal
   * priority).
   */
  @ContentChildren(MdzipEntryRendererDirective)
  private readonly entryTemplates!: QueryList<MdzipEntryRendererDirective>;
  private view: MdzipWorkspaceView | null = null;
  private renderingKey = '';
  private entryTemplatesSub: { unsubscribe(): void } | null = null;

  ngAfterContentInit(): void {
    this.entryTemplatesSub = this.entryTemplates.changes.subscribe(() => {
      this.applyRenderingOptions(false);
    });
  }

  ngAfterViewInit(): void {
    this.createView();
    this.syncView();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.view && (changes['initialLayout'] || changes['initialColorScheme'] || changes['progressiveTextRendering'] || changes['inlineSvgLinks'] || changes['eagerImages']
      || changes['navigationMode'] || changes['navigationButtonActive'])) {
      this.createView();
      this.syncView();
      return;
    }
    if (this.view && changes['controls']) {
      this.view.setControls(this.controls);
    }
    if (this.view && (changes['toolbarDensity'] || changes['contentDensity'])) {
      this.view.setDensityOptions({
        toolbarDensity: this.toolbarDensity,
        contentDensity: this.contentDensity,
      });
    }
    if (this.view && changes['systemColorScheme']) {
      this.view.setSystemColorScheme(this.systemColorScheme ?? null);
    }
    if (this.view && changes['previewMaxWidth']) {
      this.view.setPreviewMaxWidth(this.previewMaxWidth);
    }
    if (this.view && changes['imageHydrationAnimation']) {
      this.view.setImageHydrationAnimation(this.imageHydrationAnimation);
    }
    if (this.view && (changes['imageInsertMode'] || changes['imageInsertHandler'])) {
      this.view.setImageInsertOptions({
        imageInsertMode: this.imageInsertMode,
        imageInsertHandler: (request) => this.imageInsertHandler?.(request),
      });
    }
    if (this.view && changes['imageEditHandler']) {
      this.view.setImageEditOptions({
        imageEditHandler: (request) => this.imageEditHandler?.(request),
      });
    }
    if (this.view && changes['externalLinks']) {
      this.view.setExternalLinks(this.externalLinks);
    }
    if (this.view && changes['outline'] && !changes['outline'].firstChange) {
      const outline = this.outline;
      this.view.setOutlineVisible(typeof outline === 'object' ? outline.visible ?? false : outline ?? false);
      if (typeof outline === 'object' && outline.position) {
        this.view.setOutlinePosition(outline.position);
      }
    }
    if (this.view && changes['showWhitespace'] && !changes['showWhitespace'].firstChange) {
      this.view.setWhitespaceVisible(this.showWhitespace ?? false);
    }
    if (this.view && (changes['bytes'] || changes['workspace'] || changes['mode']
      || changes['sourceFormat'] || changes['fileName'] || changes['worker'])) {
      const renameOnly = changes['fileName'] && !changes['fileName'].firstChange
        && !changes['bytes'] && !changes['workspace'] && !changes['mode']
        && !changes['sourceFormat'] && !changes['worker'];
      if (!(renameOnly && this.view.setFileName(this.fileName))) {
        this.syncView(this.preserveSelectionOnReopen);
      }
    }
    if (this.view && (changes['markdownRenderer'] || changes['markdownExtensions']
      || changes['entryRenderers'] || changes['frontMatter'])) {
      this.applyRenderingOptions(Boolean(changes['markdownRenderer']));
    }
  }

  ngOnDestroy(): void {
    this.entryTemplatesSub?.unsubscribe();
    this.view?.destroy();
  }

  canExecuteCommand(command: MdzipEditorCommand): boolean {
    return this.view?.canExecuteCommand(command) ?? false;
  }

  executeCommand(command: MdzipEditorCommand, file?: File): Promise<boolean> {
    return this.view?.executeCommand(command, file) ?? Promise.resolve(false);
  }

  convertToMdz(): Promise<boolean> {
    return this.view?.convertToMdz() ?? Promise.resolve(false);
  }

  /** Shows or hides the outline panel (without emitting `outlineVisibilityChanged`). */
  setOutlineVisible(visible: boolean): void {
    this.view?.setOutlineVisible(visible);
  }

  /** Puts the outline panel on the left or the right of the document. */
  setOutlinePosition(position: MdzipOutlinePosition): void {
    this.view?.setOutlinePosition(position);
  }

  /** Switches to Edit (`'source'`), Split or View (`'preview'`), as the toolbar's buttons do. */
  async setLayout(layout: MdzipWorkspaceLayout): Promise<void> {
    await this.view?.setLayout(layout);
  }

  /** The archive's files as `{ path, bytes }`, by file or folder path (see the view's `extractFiles()`). */
  extractFiles(paths: readonly string[], options?: { includeFolders?: boolean }): Promise<MdzipExtractedFile[]> {
    return this.view?.extractFiles(paths, options) ?? Promise.resolve([]);
  }

  focus(): void {
    this.view?.focus();
  }

  setColorScheme(scheme: MdzipColorSchemePreference): void {
    this.view?.setColorScheme(scheme);
  }

  flush(): Promise<MdzipEditorSnapshot | null> {
    return this.view?.flush() ?? Promise.resolve(null);
  }

  serialize(): Promise<Blob | null> {
    return this.view?.serialize() ?? Promise.resolve(null);
  }

  getCurrentSnapshot(): Promise<MdzipEditorSnapshot | null> {
    return this.view?.getCurrentSnapshot() ?? Promise.resolve(null);
  }

  whenRendered(): Promise<void> {
    return this.view?.whenRendered() ?? Promise.resolve();
  }

  /** See `MdzipWorkspaceView.scrollToAnchor` — waits for the preview to mount. */
  scrollToAnchor(anchor: string): Promise<boolean> {
    return this.view?.scrollToAnchor(anchor) ?? Promise.resolve(false);
  }

  getAvailableAnchors(): string[] {
    return this.view?.getAvailableAnchors() ?? [];
  }

  /** See `MdzipWorkspaceView.openPath` — opens another file, optionally at an anchor. */
  openPath(path: string, options?: MdzipOpenPathOptions): Promise<boolean> {
    return this.view?.openPath(path, options) ?? Promise.resolve(false);
  }

  /** The archive path of the file currently shown, or null before a workspace opens. */
  getCurrentPath(): string | null {
    return this.view?.getCurrentPath() ?? null;
  }

  markPersisted(): void {
    this.view?.markPersisted();
  }

  addAsset(archivePath: string, fileBytes: Uint8Array): Promise<void> {
    return this.view?.addAsset(archivePath, fileBytes) ?? Promise.resolve();
  }

  replaceAsset(archivePath: string, fileBytes: Uint8Array): Promise<boolean> {
    return this.view?.replaceAsset(archivePath, fileBytes) ?? Promise.resolve(false);
  }

  /** Asks the file actions' labels and `fileNote` again (see the view's `refreshFileActions()`). */
  refreshFileActions(): void {
    this.view?.refreshFileActions();
  }

  removeAsset(archivePath: string, options?: MdzipRemoveAssetOptions): Promise<boolean> {
    return this.view?.removeAsset(archivePath, options) ?? Promise.resolve(false);
  }

  removeFile(archivePath: string): Promise<boolean> {
    return this.view?.removeFile(archivePath) ?? Promise.resolve(false);
  }

  renameFile(oldPath: string, newPath: string): Promise<boolean> {
    return this.view?.renameFile(oldPath, newPath) ?? Promise.resolve(false);
  }

  setEntryPoint(archivePath: string): Promise<boolean> {
    return this.view?.setEntryPoint(archivePath) ?? Promise.resolve(false);
  }

  packFilesAsWorkspace(
    files: readonly MdzipPackFilesInput[],
    options?: { title?: string; fileName?: string }
  ): Promise<MdzipPackFilesResult | null> {
    return this.view?.packFilesAsWorkspace(files, options) ?? Promise.resolve(null);
  }

  setCoverImage(archivePath: string | null): Promise<boolean> {
    return this.view?.setCoverImage(archivePath) ?? Promise.resolve(false);
  }

  listAssets(): MdzWorkspaceAsset[] {
    return this.view?.listAssets() ?? [];
  }

  private syncView(preserveSelection = false): void {
    const initialPath = preserveSelection ? this.view?.getCurrentPath() ?? undefined : undefined;
    if (this.view && this.workspace) {
      void this.view.openWorkspace(this.workspace, {
        mode: this.mode,
        sourceFormat: this.sourceFormat,
        fileName: this.fileName,
        worker: this.worker,
        initialPath
      });
    } else if (this.view && this.bytes) {
      void this.view.open(this.bytes, {
        mode: this.mode,
        sourceFormat: this.sourceFormat,
        fileName: this.fileName,
        worker: this.worker,
        initialPath
      });
    }
  }

  private createView(): void {
    this.view?.destroy();
    this.view = new MdzipWorkspaceView(this.hostRef.nativeElement, {
      libraries: [PACKAGE_INFO],
      controls: this.controls,
      toolbarDensity: this.toolbarDensity,
      contentDensity: this.contentDensity,
      imageHydrationAnimation: this.imageHydrationAnimation,
      imageInsertMode: this.imageInsertMode,
      initialLayout: this.initialLayout,
      initialColorScheme: this.initialColorScheme,
      previewMaxWidth: this.previewMaxWidth,
      systemColorScheme: this.systemColorScheme,
      progressiveTextRendering: this.progressiveTextRendering,
      inlineSvgLinks: this.inlineSvgLinks,
      eagerImages: this.eagerImages,
      hostFileActions: this.hostFileActions,
      fileNote: this.fileNote ? (file) => this.fileNote?.(file) ?? null : undefined,
      resolveOutsideVideo: this.resolveOutsideVideo
        ? (path, snapshot) => this.resolveOutsideVideo?.(path, snapshot) ?? Promise.resolve(null)
        : undefined,
      fileCardHelp: this.fileCardHelp,
      navigationMode: this.navigationMode,
      navigationButtonActive: this.navigationButtonActive,
      onChanged: (bytes, snapshot) => this.changed.emit({ bytes, snapshot }),
      onSaved: (bytes, snapshot) => this.saved.emit({ bytes, snapshot }),
      onWorkspaceChanged: (event) => this.workspaceChanged.emit(event),
      onDocumentChanged: (event) => this.documentChanged.emit(event),
      onAssetChanged: (event) => this.assetChanged.emit(event),
      onManifestChanged: (event) => this.manifestChanged.emit(event),
      onSnapshotChanged: (snapshot) => this.snapshotChanged.emit(snapshot),
      onSelectionChanged: (snapshot: MdzipWorkspaceSnapshot) => this.selectionChanged.emit(snapshot),
      onDirtyChanged: (snapshot: MdzipWorkspaceSnapshot) => this.dirtyChanged.emit(snapshot),
      onValidationChanged: (snapshot: MdzipWorkspaceSnapshot) => this.validationChanged.emit(snapshot),
      onColorSchemeChanged: (colorScheme: MdzipColorScheme) => this.colorSchemeChanged.emit(colorScheme),
      onColorSchemePreferenceChanged: (preference: MdzipColorSchemePreference) =>
        this.colorSchemePreferenceChanged.emit(preference),
      onPreviewWidthChanged: (width: MdzipPreviewWidthChoice) => this.previewWidthChanged.emit(width),
      onPreviewRendered: (snapshot: MdzipWorkspaceSnapshot) => this.previewRendered.emit(snapshot),
      onAssetsHydrated: (snapshot: MdzipWorkspaceSnapshot) => this.assetsHydrated.emit(snapshot),
      onAssetsProgress: (progress: MdzipAssetsProgress) => this.assetsProgress.emit(progress),
      onLinkActivated: (event: MdzipLinkActivatedEvent) => this.linkActivated.emit(event),
      externalLinks: this.externalLinks,
      onFailed: (e: unknown) => this.failed.emit(e),
      onExtractFiles: this.onExtractFiles
        ? (request) => this.onExtractFiles!(request)
        : undefined,
      outline: this.outline,
      onOutlineVisibilityChanged: (visible) => this.outlineVisibilityChanged.emit(visible),
      onOutlinePositionChanged: (position) => this.outlinePositionChanged.emit(position),
      onOutlineWidthChanged: (width) => this.outlineWidthChanged.emit(width),
      showWhitespace: this.showWhitespace,
      onWhitespaceVisibilityChanged: (visible) => this.whitespaceVisibilityChanged.emit(visible),
      manifestView: this.manifestView,
      jsonStatus: this.jsonStatus,
      onJsonValidityChanged: (validity, path) => this.jsonValidityChanged.emit({ validity, path }),
      onConversionRequested: this.onConversionRequested
        ? (action, context) => this.onConversionRequested!(action, context)
        : undefined,
      onPackRequested: this.onPackRequested
        ? (request, context) => this.onPackRequested!(request, context)
        : undefined,
      imageInsertHandler: (request) => this.imageInsertHandler?.(request),
      imageEditHandler: (request) => this.imageEditHandler?.(request),
      markdownRenderer: this.markdownRenderer,
      markdownExtensions: this.markdownExtensions,
      entryRenderers: this.composedEntryRenderers(),
      frontMatter: this.frontMatter,
    });
    this.renderingKey = renderingConfigKey(this.markdownExtensions, this.composedEntryRenderers(), this.frontMatter);
  }

  private composedEntryRenderers(): readonly MdzipEntryRenderer[] {
    const templates = this.entryTemplates
      ? this.entryTemplates.map((directive, index) => directive.toEntryRenderer(index))
      : [];
    return [...this.entryRenderers, ...templates];
  }

  // Applies rendering input changes in place — never a view rebuild. Arrays
  // re-apply only when their name/id key changes, so template expressions
  // that produce new array identities each cycle are safe.
  private applyRenderingOptions(rendererChanged: boolean): void {
    const composed = this.composedEntryRenderers();
    const key = renderingConfigKey(this.markdownExtensions, composed, this.frontMatter);
    if (!rendererChanged && key === this.renderingKey) {
      return;
    }
    this.renderingKey = key;
    this.view?.setRenderingOptions({
      markdownRenderer: this.markdownRenderer ?? null,
      markdownExtensions: this.markdownExtensions,
      entryRenderers: composed,
      frontMatter: this.frontMatter,
    });
  }
}
