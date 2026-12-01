import {
  Comment,
  Fragment,
  Text,
  defineComponent,
  getCurrentInstance,
  h,
  onMounted,
  onUnmounted,
  ref,
  render,
  shallowRef,
  watch,
  type PropType,
  type Slot,
  type VNode,
  type VNodeArrayChildren,
} from 'vue';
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
  MdzipEditorSnapshot,
  MdzipEditorCommand,
  MdzipOpenPathOptions,
  MdzipEntryRenderContext,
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
  MdzipPackFilesContext,
  MdzipPackFilesInput,
  MdzipPackFilesRequest,
  MdzipPackFilesResult,
  MdzipWorkspaceLayout,
  MdzipWorkspaceMode,
  MdzipNavigationMode,
  MdzipRemoveAssetOptions,
  MdzipSourceFormat,
  MdzipToolbarDensity,
  MdzWorkspace,
  MdzWorkspaceAsset,
  MdzipWorkspaceSnapshot,
  MdzipAssetsProgress,
  MdzipFileAction,
  MdzipFileActionTarget,
  MdzipOutsideVideo,
  MdzipFileCardHelp,
  MdzipExtractedFile,
  MdzipExtractRequest,
  MdzipOutlinePosition,
  MdzipOutlineViewOptions,
} from '@mdzip/editor';

// Identity-insensitive key for the rendering props: extensions and entry
// renderers are diffed by their stable name/id (and priority), so inline
// array bindings with equivalent contents never trigger an update.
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

// A slot whose `v-if` evaluated false renders only comments/empty text; that
// counts as "no content" and delegates to the next renderer or the built-in.
function hasRenderableContent(nodes: unknown): boolean {
  if (nodes === null || nodes === undefined || typeof nodes === 'boolean') {
    return false;
  }
  if (Array.isArray(nodes)) {
    return (nodes as VNodeArrayChildren).some((node) => hasRenderableContent(node));
  }
  if (typeof nodes === 'string') {
    return nodes.trim().length > 0;
  }
  if (typeof nodes === 'number') {
    return true;
  }
  const vnode = nodes as VNode;
  if (vnode.type === Comment) {
    return false;
  }
  if (vnode.type === Text) {
    return typeof vnode.children === 'string' ? vnode.children.trim().length > 0 : true;
  }
  if (vnode.type === Fragment) {
    return hasRenderableContent(vnode.children);
  }
  return true;
}

export interface MdzipWorkspaceExposed {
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
  /** Shows or hides the outline panel (without emitting `outlineVisibilityChanged`). */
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

export const MdzipWorkspace = defineComponent({
  name: 'MdzipWorkspace',
  props: {
    bytes:    { type: Object as PropType<Uint8Array | null>, default: null },
    workspace: { type: Object as PropType<MdzWorkspace | null>, default: null },
    fileName: { type: String, default: 'document.mdz' },
    /**
     * When `bytes` or `workspace` change and the workspace reopens, show the file
     * the user was on (if it's still there) instead of the entry point (#51).
     * A `fileName`-only change never reopens; the name is updated in place.
     */
    preserveSelectionOnReopen: { type: Boolean, default: false },
    mode:     { type: String as PropType<MdzipWorkspaceMode>, default: 'read-only' },
    sourceFormat: String as PropType<MdzipSourceFormat>,
    controls: {
      type: [String, Object] as PropType<MdzipControlPreset | MdzipControlPolicy>,
      default: 'viewer'
    },
    toolbarDensity: String as PropType<MdzipToolbarDensity>,
    contentDensity: String as PropType<MdzipContentDensity>,
    imageHydrationAnimation: String as PropType<MdzipImageHydrationAnimation>,
    imageInsertMode: String as PropType<MdzipImageInsertMode>,
    imageInsertHandler: Function as PropType<MdzipImageInsertHandler>,
    imageEditHandler: Function as PropType<MdzipImageEditHandler>,
    initialLayout: String as PropType<MdzipWorkspaceLayout>,
    initialColorScheme: String as PropType<MdzipColorSchemePreference>,
    /** Preview reading-column width; the user can change it from the toolbar's page-width menu. */
    previewMaxWidth: [Number, String] as PropType<MdzipPreviewMaxWidth>,
    /** What the color scheme menu's System choice follows instead of the OS setting (a host theme), with its own label and icon. */
    systemColorScheme: Object as PropType<MdzipSystemColorScheme>,
    /**
     * Mounts the preview in chunks near the viewport instead of rendering the
     * whole document synchronously up front. Recommended for hosts that may
     * open very large documents. Defaults to `false`. Constructor-only, like
     * `initialColorScheme` — changing it recreates the view.
     */
    progressiveTextRendering: Boolean,
    /**
     * Shows archive SVGs that contain links inline, so the links can be
     * clicked (see the view option). Defaults to `true`. Constructor-only.
     */
    inlineSvgLinks: { type: Boolean, default: true },
    /**
     * Loads every image as soon as the preview mounts, for a preview nobody
     * scrolls, such as an off-screen copy for printing (see the view option).
     * Defaults to `false`. Constructor-only.
     */
    eagerImages: Boolean,
    /** Extra file tree menu items for files, run by the host (see the view option). Read when the view is created. */
    hostFileActions: Array as PropType<readonly MdzipFileAction[]>,
    /** A line for the card of a file the preview can't show (see the view option). Read when the view is created. */
    fileNote: Function as PropType<(file: MdzipFileActionTarget) => string | null>,
    /** A help link at the bottom of that card (see the view option). Read when the view is created. */
    fileCardHelp: Object as PropType<MdzipFileCardHelp>,
    /** Finds a video outside the archive, played once the reader allows it (see the view option). Whether there is one is read when the view is created. */
    resolveOutsideVideo: Function as PropType<(path: string, snapshot: MdzipWorkspaceSnapshot) => Promise<MdzipOutsideVideo | null>>,
    navigationMode: {
      type: String as PropType<MdzipNavigationMode>,
      default: 'editor'
    },
    navigationButtonActive: { type: Boolean, default: true },
    /**
     * Host hook for the markdown→MDZ conversion flow. A function prop (not an
     * emit) because it must return/resolve `true` to suppress the built-in
     * conversion dialog.
     */
    onConversionRequested: {
      type: Function as PropType<(
        action: MdzipConversionAction,
        context: MdzipConversionContext
      ) => boolean | Promise<boolean>>,
      default: undefined
    },
    /**
     * Host hook for the folder→.mdz packing decision surfaced by
     * `packFilesAsWorkspace()`. Same return contract as `onConversionRequested`.
     */
    onPackRequested: {
      type: Function as PropType<(
        request: MdzipPackFilesRequest,
        context: MdzipPackFilesContext
      ) => boolean | Promise<boolean>>,
      default: undefined
    },
    /**
     * Custom markdown renderer. Keep the reference stable: identity changes
     * apply via a cheap preview re-render, never a workspace rebuild.
     */
    markdownRenderer: {
      type: Object as PropType<MdzipMarkdownRenderer | null>,
      default: null
    },
    /** Markdown pipeline extensions, diffed by `name`. */
    markdownExtensions: {
      type: Array as PropType<readonly MdzipMarkdownRenderExtension[]>,
      default: () => []
    },
    /** Entry renderers, diffed by `id`/`priority`. */
    entryRenderers: {
      type: Array as PropType<readonly MdzipEntryRenderer[]>,
      default: () => []
    },
    /**
     * Controls how a leading `---`-delimited YAML front matter block renders
     * in the preview — display (table/raw), the collapsible expander, and
     * its label. Front matter handling is always registered (unlike
     * `markdownExtensions`); this only configures it. Diffed by deep
     * equality — inline object literals are safe.
     */
    frontMatter: {
      type: Object as PropType<MdzipFrontMatterOptions>,
      default: () => ({})
    },
    /**
     * Rendering policy for external links in the preview, e.g.
     * `{ target: '_blank' }` (adds `rel="noopener noreferrer"` by default).
     * Re-applies to the mounted preview when `target`, `rel` or
     * `predicate` change — inline object literals are safe.
     */
    externalLinks: {
      type: Object as PropType<MdzipExternalLinkPolicy>,
      default: undefined
    },
    /** Matching priority of the `#entry` slot relative to `entryRenderers`. */
    entrySlotPriority: { type: Number, default: 0 },
    /**
     * Writes files taken out of the archive (the contents pane's Extract…),
     * for hosts that can write to disk themselves. With it, the menu says
     * **Extract…** instead of offering browser downloads. A function prop,
     * like `onConversionRequested`, because the view waits for it. Whether
     * it's given is read when the view is created.
     */
    onExtractFiles: {
      type: Function as PropType<(request: MdzipExtractRequest) => void | Promise<void>>,
      default: undefined
    },
    /**
     * The outline panel: `true` to open it, or options (`visible`,
     * `position`, `width`, `levels`, `collapse`, `label`). `visible` and
     * `position` apply live; the others are read when the view is created.
     */
    outline: {
      type: [Boolean, Object] as PropType<boolean | MdzipOutlineViewOptions>,
      default: undefined
    },
    /** Shows spaces and tabs in the source editor. Applies live. */
    showWhitespace: { type: Boolean, default: undefined },
    /** How `manifest.json` opens: `'form'` (the default) or `'json'`. Read when the view is created. */
    manifestView: { type: String as PropType<'form' | 'json'>, default: undefined },
    /** The status line under the editor for `.json` files. Defaults to `true`. Read when the view is created. */
    jsonStatus: { type: Boolean, default: undefined },
  },
  emits: [
    'changed',
    'saved',
    'workspaceChanged',
    'documentChanged',
    'assetChanged',
    'manifestChanged',
    'snapshotChanged',
    'selectionChanged',
    'dirtyChanged',
    'validationChanged',
    'colorSchemeChanged',
    'colorSchemePreferenceChanged',
    'previewWidthChanged',
    'previewRendered',
    'assetsHydrated',
    'assetsProgress',
    /**
     * Every click on a preview link, before the view's own handling. Call
     * `event.preventDefault()` in the handler to take over navigation.
     */
    'linkActivated',
    'failed',
    /** The reader showed or hid the outline from the toolbar. */
    'outlineVisibilityChanged',
    /** The reader moved the outline panel to the other side from the toolbar. */
    'outlinePositionChanged',
    /** The reader finished dragging the outline panel to a new width (pixels). */
    'outlineWidthChanged',
    /** The reader showed or hid whitespace from the toolbar. */
    'whitespaceVisibilityChanged',
    /** The open `.json` file's validity (debounced while typing): `{ validity, path }`. */
    'jsonValidityChanged'
  ],
  setup(props, { emit, expose, slots }) {
    const hostRef = ref<HTMLElement | null>(null);
    let view: MdzipWorkspaceView | null = null;
    const appContext = getCurrentInstance()?.appContext ?? null;

    // Adapts the #entry scoped slot onto the framework-independent
    // MdzipEntryRenderer contract. The slot renders inside a detached inner
    // component whose render effect tracks the slot's reactive dependencies,
    // so reactive parent state stays live; the context itself is a
    // shallowRef updated by the core's update() calls. A slot that renders
    // no content (e.g. its v-if is false) delegates to the next renderer.
    const slotContext = shallowRef<MdzipEntryRenderContext | null>(null);
    const EntrySlotHost = defineComponent({
      name: 'MdzipEntrySlotHost',
      setup: () => () => {
        const slot = slots['entry'] as Slot | undefined;
        const context = slotContext.value;
        return slot && context ? slot({ context }) : null;
      }
    });
    const entrySlotAdapter: MdzipEntryRenderer = {
      id: 'mdzip-vue-entry-slot',
      get priority() {
        return props.entrySlotPriority;
      },
      matches: (context) => {
        const slot = slots['entry'] as Slot | undefined;
        return slot ? hasRenderableContent(slot({ context })) : false;
      },
      mount: (container, context) => {
        slotContext.value = context;
        const vnode = h(EntrySlotHost);
        if (appContext) {
          vnode.appContext = appContext;
        }
        render(vnode, container);
        return {
          update: (next) => {
            slotContext.value = next;
          },
          destroy: () => {
            render(null, container);
            slotContext.value = null;
          }
        };
      }
    };

    // Stable sort in the core keeps explicit renderers ahead of the slot
    // catch-all at equal priority.
    const composedEntryRenderers = (): readonly MdzipEntryRenderer[] =>
      slots['entry'] ? [...props.entryRenderers, entrySlotAdapter] : props.entryRenderers;

    expose({
      canExecuteCommand: (command: MdzipEditorCommand) =>
        view?.canExecuteCommand(command) ?? false,
      executeCommand: (command: MdzipEditorCommand, file?: File) =>
        view?.executeCommand(command, file) ?? Promise.resolve(false),
      convertToMdz: () => view?.convertToMdz() ?? Promise.resolve(false),
      flush: () => view?.flush() ?? Promise.resolve(null),
      serialize: () => view?.serialize() ?? Promise.resolve(null),
      getCurrentSnapshot: () => view?.getCurrentSnapshot() ?? Promise.resolve(null),
      whenRendered: () => view?.whenRendered() ?? Promise.resolve(),
      scrollToAnchor: (anchor: string) => view?.scrollToAnchor(anchor) ?? Promise.resolve(false),
      getAvailableAnchors: () => view?.getAvailableAnchors() ?? [],
      openPath: (path: string, options?: MdzipOpenPathOptions) =>
        view?.openPath(path, options) ?? Promise.resolve(false),
      getCurrentPath: () => view?.getCurrentPath() ?? null,
      markPersisted: () => view?.markPersisted(),
      setOutlineVisible: (visible: boolean) => view?.setOutlineVisible(visible),
      setOutlinePosition: (position: MdzipOutlinePosition) => view?.setOutlinePosition(position),
      setLayout: (layout: MdzipWorkspaceLayout) => view?.setLayout(layout) ?? Promise.resolve(),
      extractFiles: (paths: readonly string[], options?: { includeFolders?: boolean }) =>
        view?.extractFiles(paths, options) ?? Promise.resolve([]),
      addAsset: (archivePath: string, fileBytes: Uint8Array) =>
        view?.addAsset(archivePath, fileBytes) ?? Promise.resolve(),
      replaceAsset: (archivePath: string, fileBytes: Uint8Array) =>
        view?.replaceAsset(archivePath, fileBytes) ?? Promise.resolve(false),
      refreshFileActions: () => view?.refreshFileActions(),
      removeAsset: (archivePath: string, options?: MdzipRemoveAssetOptions) =>
        view?.removeAsset(archivePath, options) ?? Promise.resolve(false),
      removeFile: (archivePath: string) =>
        view?.removeFile(archivePath) ?? Promise.resolve(false),
      renameFile: (oldPath: string, newPath: string) =>
        view?.renameFile(oldPath, newPath) ?? Promise.resolve(false),
      setEntryPoint: (archivePath: string) =>
        view?.setEntryPoint(archivePath) ?? Promise.resolve(false),
      setCoverImage: (archivePath: string | null) =>
        view?.setCoverImage(archivePath) ?? Promise.resolve(false),
      listAssets: () => view?.listAssets() ?? [],
      focus: () => view?.focus(),
      packFilesAsWorkspace: (files, options) =>
        view?.packFilesAsWorkspace(files, options) ?? Promise.resolve(null)
    } satisfies MdzipWorkspaceExposed);

    const createView = (): void => {
      if (!hostRef.value) return;
      view?.destroy();
      view = new MdzipWorkspaceView(hostRef.value, {
        libraries: [PACKAGE_INFO],
        controls: props.controls,
        toolbarDensity: props.toolbarDensity,
        contentDensity: props.contentDensity,
        imageHydrationAnimation: props.imageHydrationAnimation,
        imageInsertMode: props.imageInsertMode,
        initialLayout: props.initialLayout,
        initialColorScheme: props.initialColorScheme,
        previewMaxWidth: props.previewMaxWidth,
        systemColorScheme: props.systemColorScheme,
        progressiveTextRendering: props.progressiveTextRendering,
        inlineSvgLinks: props.inlineSvgLinks,
        eagerImages: props.eagerImages,
        hostFileActions: props.hostFileActions,
        fileNote: props.fileNote ? (file: MdzipFileActionTarget) => props.fileNote?.(file) ?? null : undefined,
        resolveOutsideVideo: props.resolveOutsideVideo
          ? (path: string, snapshot: MdzipWorkspaceSnapshot) => props.resolveOutsideVideo?.(path, snapshot) ?? Promise.resolve(null)
          : undefined,
        fileCardHelp: props.fileCardHelp,
        navigationMode: props.navigationMode,
        navigationButtonActive: props.navigationButtonActive,
        onChanged: (bytes, snapshot) => emit('changed', { bytes, snapshot }),
        onSaved: (bytes, snapshot) => emit('saved', { bytes, snapshot }),
        onWorkspaceChanged: (event) => emit('workspaceChanged', event),
        onDocumentChanged: (event) => emit('documentChanged', event),
        onAssetChanged: (event) => emit('assetChanged', event),
        onManifestChanged: (event) => emit('manifestChanged', event),
        onSnapshotChanged: (snapshot: MdzipWorkspaceSnapshot) => emit('snapshotChanged', snapshot),
        onSelectionChanged: (snapshot: MdzipWorkspaceSnapshot) => emit('selectionChanged', snapshot),
        onDirtyChanged: (snapshot: MdzipWorkspaceSnapshot) => emit('dirtyChanged', snapshot),
        onValidationChanged: (snapshot: MdzipWorkspaceSnapshot) => emit('validationChanged', snapshot),
        onColorSchemeChanged: (colorScheme: MdzipColorScheme) => emit('colorSchemeChanged', colorScheme),
        onColorSchemePreferenceChanged: (preference: MdzipColorSchemePreference) =>
          emit('colorSchemePreferenceChanged', preference),
        onPreviewWidthChanged: (width: MdzipPreviewWidthChoice) => emit('previewWidthChanged', width),
        onPreviewRendered: (snapshot: MdzipWorkspaceSnapshot) => emit('previewRendered', snapshot),
        onAssetsHydrated: (snapshot: MdzipWorkspaceSnapshot) => emit('assetsHydrated', snapshot),
        onAssetsProgress: (progress: MdzipAssetsProgress) => emit('assetsProgress', progress),
        onLinkActivated: (event: MdzipLinkActivatedEvent) => emit('linkActivated', event),
        externalLinks: props.externalLinks,
        onFailed: (e: unknown) => emit('failed', e),
        onExtractFiles: props.onExtractFiles
          ? (request: MdzipExtractRequest) => props.onExtractFiles?.(request)
          : undefined,
        outline: props.outline,
        onOutlineVisibilityChanged: (visible: boolean) => emit('outlineVisibilityChanged', visible),
        onOutlinePositionChanged: (position: string) => emit('outlinePositionChanged', position),
        onOutlineWidthChanged: (width: number) => emit('outlineWidthChanged', width),
        showWhitespace: props.showWhitespace,
        onWhitespaceVisibilityChanged: (visible: boolean) => emit('whitespaceVisibilityChanged', visible),
        manifestView: props.manifestView,
        jsonStatus: props.jsonStatus,
        onJsonValidityChanged: (validity, path) => emit('jsonValidityChanged', { validity, path }),
        onConversionRequested: props.onConversionRequested,
        onPackRequested: props.onPackRequested,
        imageInsertHandler: (request) => props.imageInsertHandler?.(request),
        imageEditHandler: (request) => props.imageEditHandler?.(request),
        markdownRenderer: props.markdownRenderer ?? undefined,
        markdownExtensions: props.markdownExtensions,
        entryRenderers: composedEntryRenderers(),
        frontMatter: props.frontMatter,
      });
      if (props.workspace) {
        void view.openWorkspace(props.workspace, {
          mode: props.mode,
          sourceFormat: props.sourceFormat,
          fileName: props.fileName
        });
      } else if (props.bytes) {
        void view.open(props.bytes, {
          mode: props.mode,
          sourceFormat: props.sourceFormat,
          fileName: props.fileName
        });
      }
    };

    onMounted(() => {
      createView();
    });

    watch(
      [() => props.bytes, () => props.workspace, () => props.mode, () => props.sourceFormat, () => props.fileName],
      ([bytes, workspace, mode, sourceFormat, fileName], [oldBytes, oldWorkspace, oldMode, oldSourceFormat]) => {
        if (!view) return;
        // A fileName-only change (e.g. Save As) renames in place instead of reopening (#51).
        const renameOnly = bytes === oldBytes && workspace === oldWorkspace
          && mode === oldMode && sourceFormat === oldSourceFormat;
        if (renameOnly && view.setFileName(fileName as string)) return;
        const initialPath = props.preserveSelectionOnReopen ? view.getCurrentPath() ?? undefined : undefined;
        if (workspace) {
          void view.openWorkspace(workspace as MdzWorkspace, {
            mode: mode as MdzipWorkspaceMode,
            sourceFormat: sourceFormat as MdzipSourceFormat | undefined,
            fileName: fileName as string,
            initialPath,
          });
        } else if (bytes) {
          void view.open(bytes as Uint8Array, {
            mode: mode as MdzipWorkspaceMode,
            sourceFormat: sourceFormat as MdzipSourceFormat | undefined,
            fileName: fileName as string,
            initialPath,
          });
        }
      }
    );

    watch([
      () => props.initialLayout,
      () => props.initialColorScheme,
      () => props.progressiveTextRendering,
      () => props.inlineSvgLinks,
      () => props.eagerImages,
      () => props.navigationMode,
      () => props.navigationButtonActive
    ], () => {
      createView();
    }, { immediate: false });

    watch(() => props.controls, (controls) => {
      view?.setControls(controls);
    });

    // The outline's visibility and side apply live; inline objects are safe.
    watch(
      () => (typeof props.outline === 'object' ? props.outline.visible ?? false : props.outline ?? false),
      (visible) => view?.setOutlineVisible(visible)
    );
    watch(
      () => (typeof props.outline === 'object' ? props.outline.position : undefined),
      (position) => {
        if (position) {
          view?.setOutlinePosition(position);
        }
      }
    );
    watch(() => props.showWhitespace, (visible) => {
      if (visible !== undefined) {
        view?.setWhitespaceVisible(visible);
      }
    });

    watch([() => props.toolbarDensity, () => props.contentDensity], ([toolbarDensity, contentDensity]) => {
      view?.setDensityOptions({ toolbarDensity, contentDensity });
    });

    watch(() => props.systemColorScheme, (source) => {
      view?.setSystemColorScheme(source ?? null);
    });

    watch(() => props.previewMaxWidth, (width) => {
      view?.setPreviewMaxWidth(width);
    });

    watch(() => props.imageHydrationAnimation, (animation) => {
      view?.setImageHydrationAnimation(animation);
    });

    watch([() => props.imageInsertMode, () => props.imageInsertHandler], ([mode]) => {
      view?.setImageInsertOptions({
        imageInsertMode: mode,
        imageInsertHandler: (request) => props.imageInsertHandler?.(request),
      });
    });

    watch([
      () => props.externalLinks?.target,
      () => props.externalLinks?.rel,
      () => props.externalLinks?.predicate,
      () => props.externalLinks === undefined
    ], () => {
      view?.setExternalLinks(props.externalLinks);
    });

    watch(() => props.imageEditHandler, () => {
      view?.setImageEditOptions({
        imageEditHandler: (request) => props.imageEditHandler?.(request),
      });
    });

    // Rendering config updates apply in place — never a view rebuild. Arrays
    // re-apply only when their name/id key changes; the renderer re-applies
    // on identity change (a cheap preview re-render).
    watch(
      () => [
        props.markdownRenderer,
        renderingConfigKey(props.markdownExtensions, composedEntryRenderers(), props.frontMatter)
      ] as const,
      ([renderer, key], previous) => {
        if (previous && renderer === previous[0] && key === previous[1]) {
          return;
        }
        view?.setRenderingOptions({
          markdownRenderer: renderer ?? null,
          markdownExtensions: props.markdownExtensions,
          entryRenderers: composedEntryRenderers(),
          frontMatter: props.frontMatter,
        });
      }
    );

    onUnmounted(() => { view?.destroy(); view = null; });

    return () => h('div', { ref: hostRef, style: 'height:100%;overflow:hidden' });
  },
});
