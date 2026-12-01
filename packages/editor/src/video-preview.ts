// Video players in the preview: `![alt](clip.mp4)` (rendered as a <video> by
// @mdzip/renderer) and raw-HTML <video>/<source> tags that point into the
// archive.
//
// An archive video is loaded into memory as a blob: URL, like an image, but
// only once it comes near the viewport, and a large one only when the reader
// asks for it: a digitized film can be hundreds of megabytes. Under the player
// sit the host's file actions (Studio's "Open in Default App", say). When the
// browser can't play the file's format, the player becomes a card saying so,
// with those same actions.
//
// A video outside the archive (`../film.mp4`, next to the .mdz) plays only
// when the host can stream it, and only once the reader clicks it, with its
// hover tip naming the file (spec §9.6), unless the host trusts its folder.

/** The archive video a host file action runs on. */
export interface MdzipPreviewVideoAction {
  label: string;
  run(): void | Promise<void>;
}

export interface MdzipPreviewVideoHost {
  /** The element the preview scrolls in, for loading videos as they come near. */
  scrollRoot: HTMLElement;
  /** The archive path a `src` names, when it's a file in the archive. */
  assetPath(source: string): string | undefined;
  /** The file's size in bytes, when known. */
  assetSize(path: string): number | undefined;
  /** A `blob:` (or `data:`) URL for an archive file. */
  resolveUrl(source: string): Promise<string | undefined>;
  /** The host's file actions for the file at `path`. */
  fileActions(path: string): MdzipPreviewVideoAction[];
  /**
   * For a `src` outside the archive (`../film.mp4`): the path from the folder
   * that holds the `.mdz`. Undefined for any other `src`.
   */
  outsidePath?(source: string): string | undefined;
  /**
   * The host's video at `path` (from {@link outsidePath}), or null when it
   * can't play one from there. Absent: no video outside the archive plays.
   */
  outsideVideo?(path: string): Promise<MdzipOutsideVideo | null>;
  /** False once the preview has moved on (another render, another file). */
  isCurrent(): boolean;
  onFailed(error: unknown): void;
}

/**
 * A video file outside the archive, found by the host. The player names its
 * location and calls {@link load} only once the reader allows it.
 */
export interface MdzipOutsideVideo {
  /** Where the file is, as the reader should see it before allowing it. */
  location: string;
  /**
   * The reader has already allowed videos from there (a host setting that
   * trusts the folder): it loads as an archive video does, without a click.
   */
  trusted?: boolean;
  /** A URL the player can stream the file from, or null when it can't. */
  load(): Promise<string | null> | string | null;
}

/** Holds an archive `src` between parsing and the video pass, as images do. */
export const PREVIEW_MEDIA_PENDING_ATTRIBUTE = 'data-mdzip-pending-src';
/** Holds an archive `poster` between parsing and the video pass. */
export const PREVIEW_POSTER_PENDING_ATTRIBUTE = 'data-mdzip-pending-poster';
/** The original `src`, for Copy as HTML (the live `src` is a blob: URL). */
export const PREVIEW_MEDIA_SOURCE_ATTRIBUTE = 'data-mdzip-source';
/** The original `poster`, for Copy as HTML. */
export const PREVIEW_POSTER_SOURCE_ATTRIBUTE = 'data-mdzip-poster';

export const VIDEO_FRAME_CLASS = 'mdzip-video-frame';
export const VIDEO_BAR_CLASS = 'mdzip-video-bar';
const VIDEO_FRAME_ASSET_ATTRIBUTE = 'data-mdzip-video-path';
const VIDEO_FRAME_OUTSIDE_ATTRIBUTE = 'data-mdzip-video-outside';

/**
 * Videos up to this size load on their own as they scroll near; larger ones
 * wait for a click, since loading means reading the whole file into memory.
 */
export const MDZIP_VIDEO_AUTOLOAD_BYTES = 64 * 1024 * 1024;

// External, protocol-relative, data, blob and fragment URLs: left as they are.
const NON_ARCHIVE_SOURCE_RE = /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i;

/** Per frame: loads its video now (no-op once loaded). Looked up by {@link seekPreviewVideo}. */
const frameLoaders = new WeakMap<HTMLElement, () => Promise<boolean>>();

/**
 * Moves archive `src`/`poster` values of `<video>` and `<source>` elements in
 * an inert fragment to holding attributes, so the browser never requests them
 * from the host page's server when the fragment goes into the live document.
 */
export function holdPreviewMediaSources(fragment: DocumentFragment): void {
  for (const element of Array.from(fragment.querySelectorAll<HTMLElement>('video[src], video[poster], video source[src]'))) {
    const source = element.getAttribute('src');
    if (source && !NON_ARCHIVE_SOURCE_RE.test(source)) {
      element.setAttribute(PREVIEW_MEDIA_PENDING_ATTRIBUTE, source);
      element.removeAttribute('src');
    }
    const poster = element.localName === 'video' ? element.getAttribute('poster') : null;
    if (poster && !NON_ARCHIVE_SOURCE_RE.test(poster)) {
      element.setAttribute(PREVIEW_POSTER_PENDING_ATTRIBUTE, poster);
      element.removeAttribute('poster');
    }
  }
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function fileNameOf(path: string): string {
  return path.split('/').pop() || path;
}

export interface MdzipPreviewVideoOptions {
  /**
   * Load every video now, whatever its size or position: the reader opened
   * the video file itself, so watching it is what they asked for.
   */
  loadNow?: boolean;
}

/**
 * Sets up every archive video under `roots` (see the file comment). Returns
 * a function that stops loading videos that haven't loaded yet.
 */
export function mountPreviewVideos(
  roots: readonly HTMLElement[],
  host: MdzipPreviewVideoHost,
  options: MdzipPreviewVideoOptions = {}
): () => void {
  const videos: HTMLVideoElement[] = [];
  for (const root of roots) {
    for (const video of Array.from(root.querySelectorAll<HTMLVideoElement>('video'))) {
      if (!video.closest(`.${VIDEO_FRAME_CLASS}`)
        && (video.hasAttribute(PREVIEW_MEDIA_PENDING_ATTRIBUTE)
          || video.hasAttribute(PREVIEW_POSTER_PENDING_ATTRIBUTE)
          || video.querySelector(`source[${PREVIEW_MEDIA_PENDING_ATTRIBUTE}]`))) {
        videos.push(video);
      }
    }
  }
  if (!videos.length) {
    return () => undefined;
  }
  const doc = videos[0]!.ownerDocument;
  const win = doc.defaultView;
  const Observer = win?.IntersectionObserver;
  const observer = Observer
    ? new Observer((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer?.unobserve(entry.target);
        void frameLoaders.get(entry.target as HTMLElement)?.();
      }
    }, { root: host.scrollRoot, rootMargin: '600px 0px' })
    : null;

  for (const video of videos) {
    const frame = mountVideo(video, host, options.loadNow === true);
    if (options.loadNow) {
      void frameLoaders.get(frame)?.();
      continue;
    }
    if (frame.hasAttribute(VIDEO_FRAME_OUTSIDE_ATTRIBUTE)) {
      continue; // Waits for the reader to allow it.
    }
    const path = frame.getAttribute(VIDEO_FRAME_ASSET_ATTRIBUTE);
    const size = path ? host.assetSize(path) : undefined;
    if (size !== undefined && size > MDZIP_VIDEO_AUTOLOAD_BYTES) {
      continue; // Waits for its Load button (or a timestamp link).
    }
    if (observer) observer.observe(frame);
    else void frameLoaders.get(frame)?.();
  }
  return () => observer?.disconnect();
}

function mountVideo(video: HTMLVideoElement, host: MdzipPreviewVideoHost, loadNow: boolean): HTMLElement {
  const doc = video.ownerDocument;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  // Each archive source: the element that carries it, and the path it names.
  const held: { element: HTMLElement; source: string }[] = [];
  const own = video.getAttribute(PREVIEW_MEDIA_PENDING_ATTRIBUTE);
  if (own !== null) held.push({ element: video, source: own });
  for (const source of Array.from(video.querySelectorAll<HTMLSourceElement>(`source[${PREVIEW_MEDIA_PENDING_ATTRIBUTE}]`))) {
    held.push({ element: source, source: source.getAttribute(PREVIEW_MEDIA_PENDING_ATTRIBUTE)! });
  }
  for (const { element, source } of held) {
    element.removeAttribute(PREVIEW_MEDIA_PENDING_ATTRIBUTE);
    element.setAttribute(PREVIEW_MEDIA_SOURCE_ATTRIBUTE, source);
  }
  const poster = video.getAttribute(PREVIEW_POSTER_PENDING_ATTRIBUTE);
  if (poster !== null) {
    video.removeAttribute(PREVIEW_POSTER_PENDING_ATTRIBUTE);
    video.setAttribute(PREVIEW_POSTER_SOURCE_ATTRIBUTE, poster);
  }
  // A video file's player never starts by itself in the preview, whatever
  // the document asks: it would start playing while someone is reading.
  video.removeAttribute('autoplay');
  video.autoplay = false;
  if (!video.hasAttribute('preload')) video.setAttribute('preload', 'metadata');

  // A src that climbs above the archive root (spec §9.4) is outside it, even
  // when a file of that name is in the archive: archive paths stop at the root.
  const outsideOf = (source: string): string | undefined => host.outsidePath?.(source);
  const archived = held
    .map(({ source }) => (outsideOf(source) === undefined ? host.assetPath(source) : undefined))
    .find((path): path is string => path !== undefined);
  // Not in the archive: the first src outside it, as a path from the folder
  // that holds the .mdz.
  const outsideIndex = archived === undefined ? held.findIndex(({ source }) => outsideOf(source) !== undefined) : -1;
  const outside = outsideIndex >= 0 ? outsideOf(held[outsideIndex]!.source) : undefined;
  const path = archived ?? outside ?? held[0]?.source.split(/[?#]/, 1)[0] ?? '';
  const name = fileNameOf(path);

  const frame = el('span', VIDEO_FRAME_CLASS);
  if (archived) frame.setAttribute(VIDEO_FRAME_ASSET_ATTRIBUTE, archived);
  if (outside) frame.setAttribute(VIDEO_FRAME_OUTSIDE_ATTRIBUTE, outside);
  video.parentNode?.insertBefore(frame, video);
  frame.append(video);

  const bar = el('span', VIDEO_BAR_CLASS);
  const status = el('span', `${VIDEO_BAR_CLASS}-status`);
  const actions = archived ? host.fileActions(archived) : [];
  const addActions = (into: HTMLElement): void => {
    for (const action of actions) {
      const button = el('button', `${VIDEO_BAR_CLASS}-action`, action.label);
      button.type = 'button';
      button.addEventListener('click', () => {
        void Promise.resolve().then(() => action.run()).catch((error) => host.onFailed(error));
      });
      into.append(button);
    }
  };

  const size = archived ? host.assetSize(archived) : undefined;
  let loadButton: HTMLButtonElement | null = null;
  // A video outside the archive: the host's, once found, and whether the
  // reader has allowed it. It doesn't load by itself (spec §9.6: no automatic
  // loading from outside the archive) unless the host trusts its folder: its
  // hover tip names the file, and a click on the picture is the reader
  // allowing it.
  let outsideVideo: MdzipOutsideVideo | null = null;
  let allowed = false;
  if (outside) {
    frame.classList.add(`${VIDEO_FRAME_CLASS}-waiting`);
  } else if (!loadNow && archived && size !== undefined && size > MDZIP_VIDEO_AUTOLOAD_BYTES) {
    loadButton = el('button', `${VIDEO_BAR_CLASS}-action ${VIDEO_BAR_CLASS}-load`, `Load video (${formatBytes(size)})`);
    loadButton.type = 'button';
    loadButton.addEventListener('click', () => { void load(); });
    bar.append(loadButton);
    frame.classList.add(`${VIDEO_FRAME_CLASS}-waiting`);
  }
  bar.append(status);
  addActions(bar);
  if (bar.childElementCount > 1 || loadButton) frame.append(bar);

  // The poster, read from the archive once (a small picture).
  let posterUrl: Promise<string | undefined> | null = null;
  const resolvePoster = (): Promise<string | undefined> =>
    (posterUrl ??= poster !== null && outsideOf(poster) === undefined
      ? host.resolveUrl(poster).catch(() => undefined)
      : Promise.resolve(undefined));
  // A large video waiting for its Load button, or one outside the archive,
  // shows its poster now, not a black box, and a click anywhere on it loads
  // it and starts it playing, as a click on a loaded player's picture would.
  if (loadButton || outside) {
    void resolvePoster().then((url) => {
      if (url && host.isCurrent() && !video.hasAttribute('poster')) video.setAttribute('poster', url);
    });
    video.addEventListener('click', (event) => {
      if (!frame.classList.contains(`${VIDEO_FRAME_CLASS}-waiting`)) return;
      event.preventDefault();
      // Outside the archive, the click allows the file the bar names, once
      // the host has found it.
      if (outside) {
        if (!outsideVideo) return;
        allowed = true;
      }
      void load().then((loaded) => {
        if (loaded && !frame.classList.contains(`${VIDEO_FRAME_CLASS}-unplayable`)) void video.play?.()?.catch(() => undefined);
      });
    });
  }

  // Why there's no player: the browser can't play the file's format, the
  // file isn't in the archive, or it's outside the archive where the host
  // can't (or doesn't) play it from.
  let unplayableShown = false;
  const showUnplayable = (reason: 'format' | 'missing' | 'outside' = 'format'): void => {
    if (unplayableShown || !host.isCurrent()) return;
    unplayableShown = true;
    frame.classList.add(`${VIDEO_FRAME_CLASS}-unplayable`);
    const card = el('span', `${VIDEO_FRAME_CLASS}-card`);
    card.setAttribute('role', 'note');
    const label = video.getAttribute('aria-label')?.trim();
    const text = reason === 'missing'
      ? 'The video isn\'t in this document.'
      : reason === 'outside'
        ? 'The video is outside the document, and this preview can\'t play it from there.'
        : actions.length
          ? 'This preview can\'t play the video\'s format. Open it in another app to watch it.'
          : 'This preview can\'t play the video\'s format. Most browsers play H.264 or VP9 video in an .mp4 or .webm file.';
    card.append(
      el('strong', `${VIDEO_FRAME_CLASS}-title`, label || name),
      el('span', `${VIDEO_FRAME_CLASS}-file`, `Video · ${path}`),
      el('span', `${VIDEO_FRAME_CLASS}-text`, text)
    );
    if (actions.length) {
      const row = el('span', `${VIDEO_FRAME_CLASS}-actions`);
      addActions(row);
      card.append(row);
    }
    bar.remove();
    frame.append(card);
  };

  // A <video src> reports a failure on itself; with <source> children only
  // each source does, and the video has nothing left to try once the last
  // one fails (networkState NETWORK_NO_SOURCE).
  video.addEventListener('error', () => {
    const code = video.error?.code;
    // 3 MEDIA_ERR_DECODE, 4 MEDIA_ERR_SRC_NOT_SUPPORTED. 1 is an abort, 2 the network.
    if (code === 3 || code === 4) showUnplayable();
  });
  for (const { element } of held) {
    if (element !== video) {
      element.addEventListener('error', () => {
        if (video.networkState === 3) showUnplayable();
      });
    }
  }

  // Outside the archive: ask the host for the file the bar will name.
  if (outside) {
    const lookup = host.outsideVideo ? host.outsideVideo(outside).catch(() => null) : Promise.resolve(null);
    void lookup.then((found) => {
      if (!host.isCurrent()) return;
      if (!found) {
        showUnplayable('outside');
        return;
      }
      outsideVideo = found;
      // Where it's from, in the editor's hover tip (`data-tooltip`).
      video.dataset['tooltip'] = found.trusted ? `From ${found.location}` : `Click to play from ${found.location}`;
      if (found.trusted) {
        allowed = true;
        void load();
      }
    });
  }

  let loading: Promise<boolean> | null = null;
  const load = (): Promise<boolean> => {
    // Outside the archive, nothing loads until the reader has allowed it.
    if (outside && (!allowed || !outsideVideo)) {
      return Promise.resolve(false);
    }
    loading ??= (async () => {
      if (loadButton) {
        loadButton.disabled = true;
        status.textContent = 'Loading…';
      }
      try {
        const loadedPoster = await resolvePoster();
        const urls = outsideVideo
          ? await Promise.resolve(outsideVideo.load()).then((url) =>
            held.map((_held, index) => (index === outsideIndex ? url ?? undefined : undefined)))
          : await Promise.all(held.map(({ source }) =>
            (outsideOf(source) === undefined ? host.resolveUrl(source) : Promise.resolve(undefined))));
        if (!host.isCurrent()) return false;
        if (loadedPoster && !video.hasAttribute('poster')) video.setAttribute('poster', loadedPoster);
        let any = false;
        held.forEach(({ element, source }, index) => {
          const url = urls[index];
          if (!url) return;
          any = true;
          // Keep a media fragment (`#t=83`): the player starts there.
          const hash = source.indexOf('#');
          element.setAttribute('src', hash >= 0 ? `${url}${source.slice(hash)}` : url);
        });
        loadButton?.remove();
        status.textContent = '';
        // An outside video's hover tip keeps saying where it's from.
        if (outsideVideo) video.dataset['tooltip'] = `From ${outsideVideo.location}`;
        frame.classList.remove(`${VIDEO_FRAME_CLASS}-waiting`);
        if (any && held.some(({ element }) => element !== video)) video.load();
        if (!any && held.length) showUnplayable(outside ? 'outside' : 'missing');
        return any;
      } catch (error) {
        host.onFailed(error);
        status.textContent = 'The video couldn\'t be loaded.';
        if (loadButton) loadButton.disabled = false;
        loading = null;
        return false;
      }
    })();
    return loading;
  };
  frameLoaders.set(frame, load);
  return frame;
}

/**
 * Plays the video for the archive file at `path` in the preview under
 * `root`, from `time` seconds when given (a link to `reel.mp4#t=83`):
 * scrolls it into view, loads it first if it hasn't loaded yet. Returns
 * false when the preview has no player for that file. With `outside`, `path`
 * is a video outside the archive (see {@link MdzipPreviewVideoHost.outsidePath}),
 * which plays only once the reader has allowed it: until then the link just
 * scrolls to the player.
 */
export function seekPreviewVideo(
  root: HTMLElement,
  path: string,
  time: number | null,
  options: { outside?: boolean } = {}
): boolean {
  const attribute = options.outside ? VIDEO_FRAME_OUTSIDE_ATTRIBUTE : VIDEO_FRAME_ASSET_ATTRIBUTE;
  const frame = Array.from(root.querySelectorAll<HTMLElement>(`.${VIDEO_FRAME_CLASS}[${attribute}]`))
    .find((candidate) => candidate.getAttribute(attribute) === path);
  const video = frame?.querySelector('video');
  if (!frame || !video) {
    return false;
  }
  frame.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  void (frameLoaders.get(frame)?.() ?? Promise.resolve(true)).then((loaded) => {
    if (!loaded || frame.classList.contains(`${VIDEO_FRAME_CLASS}-unplayable`)) return;
    const start = (): void => {
      if (time !== null) {
        video.currentTime = Math.min(time, Number.isFinite(video.duration) ? video.duration : time);
      }
      void video.play?.()?.catch(() => undefined);
    };
    // HAVE_METADATA: the duration is known and currentTime can be set.
    if (video.readyState >= 1) start();
    else video.addEventListener('loadedmetadata', start, { once: true });
  });
  return true;
}
