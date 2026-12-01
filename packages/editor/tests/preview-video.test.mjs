import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';

// Video players in the preview (video-preview.ts): `![alt](clip.mp4)` and raw
// <video> tags pointing into the archive load as blob: URLs, never reach the
// live page as relative paths, get the host's file actions, turn into a card
// when the format can't play, and `#t=` links seek them.
if (typeof globalThis.window === 'undefined') {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    pretendToBeVisual: true
  });
  const { window } = dom;
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent() { return false; }
  });
  globalThis.window = window;
  globalThis.Window = window.Window;
  globalThis.document = window.document;
  globalThis.HTMLElement = window.HTMLElement;
  globalThis.Node = window.Node;
  globalThis.MutationObserver = window.MutationObserver;
  globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
  globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
  globalThis.URL.createObjectURL = () => 'blob:test';
  globalThis.URL.revokeObjectURL = () => {};
}
// The asset session makes its URLs with the document's own window.URL.
globalThis.window.URL.createObjectURL = () => 'blob:test';
globalThis.window.URL.revokeObjectURL = () => {};
// No IntersectionObserver: videos (and images) load right away.
delete globalThis.window.IntersectionObserver;

// jsdom has no media playback; record what the preview asks for.
const played = [];
const Media = globalThis.window.HTMLMediaElement.prototype;
Media.play = function play() { played.push({ element: this, time: this.currentTime }); return Promise.resolve(); };
Media.pause = function pause() {};
Media.load = function load() {};
Object.defineProperty(Media, 'currentTime', { configurable: true, get() { return this._time ?? 0; }, set(value) { this._time = value; } });
globalThis.window.Element.prototype.scrollIntoView ??= function scrollIntoView() {};

const { MdzPackagerCore } = await import('@mdzip/core-js');
const { MdzipWorkspaceView } = await import('../dist/index.js');
const { mountPreviewVideos, seekPreviewVideo, MDZIP_VIDEO_AUTOLOAD_BYTES } = await import('../dist/video-preview.js');

const MP4 = new TextEncoder().encode('\0\0\0\x18ftypmp42 not really a film');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(assertion, attempts = 300) {
  let lastError;
  for (let i = 0; i < attempts; i += 1) {
    try {
      assertion();
      return;
    } catch (error) {
      lastError = error;
      await wait(10);
    }
  }
  throw lastError;
}

async function archive(markdown) {
  const { blob } = await MdzPackagerCore.buildArchive(
    [
      { path: 'index.md', text: markdown },
      { path: 'media/reel.mp4', data: MP4 },
      { path: 'media/other.webm', data: MP4 }
    ],
    'Film',
    { title: 'Film', entryPoint: 'index.md', createIndex: false, mapFiles: false, filters: ['**/*'] }
  );
  return new Uint8Array(await blob.arrayBuffer());
}

async function render(markdown, options = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let mounted;
  const previewMounted = new Promise((resolve) => { mounted = resolve; });
  const view = new MdzipWorkspaceView(container, {
    controls: 'viewer', initialLayout: 'preview', initialColorScheme: 'light',
    onPreviewRendered: () => mounted(),
    ...options
  });
  await view.open(await archive(markdown), { mode: 'read-only', fileName: 'film.mdz' });
  const preview = container.querySelector('[data-ref="preview-content"]');
  await previewMounted;
  await waitFor(() => assert.ok(preview.querySelector('.mdzip-video-frame video')));
  return { view, preview, cleanup: () => { view.destroy(); container.remove(); } };
}

test('a video reference becomes a player loaded from the archive, with the host\'s file actions', async () => {
  const ran = [];
  const { preview, cleanup } = await render('# Film\n\n![Reel one](media/reel.mp4)\n', {
    hostFileActions: [
      { id: 'open', label: 'Open in Default App', run: (file) => ran.push(file.path) },
      { id: 'md-only', label: 'Markdown only', appliesTo: (file) => file.isMarkdown, run: () => {} }
    ]
  });
  try {
    const video = preview.querySelector('video');
    await waitFor(() => assert.equal(video.getAttribute('src'), 'blob:test'));
    assert.equal(video.getAttribute('data-mdzip-source'), 'media/reel.mp4', 'keeps its archive path for copying');
    assert.equal(video.hasAttribute('data-mdzip-pending-src'), false);
    assert.equal(video.getAttribute('aria-label'), 'Reel one');
    assert.equal(video.closest('.mdzip-video-frame').getAttribute('data-mdzip-video-path'), 'media/reel.mp4');

    const buttons = [...preview.querySelectorAll('.mdzip-video-bar button')];
    assert.deepEqual(buttons.map((b) => b.textContent), ['Open in Default App'], 'only actions that apply to the video');
    buttons[0].click();
    await waitFor(() => assert.deepEqual(ran, ['media/reel.mp4']));
  } finally {
    cleanup();
  }
});

test('raw HTML <video> and <source> tags into the archive load too; autoplay is dropped', async () => {
  const { preview, cleanup } = await render([
    '<video src="media/reel.mp4" autoplay controls></video>',
    '',
    '<video controls><source src="media/other.webm" type="video/webm"></video>',
    '',
    '<video src="https://example.com/web.mp4" controls></video>'
  ].join('\n'));
  try {
    const [own, withSource, web] = preview.querySelectorAll('video');
    await waitFor(() => assert.equal(own.getAttribute('src'), 'blob:test'));
    assert.equal(own.hasAttribute('autoplay'), false);
    await waitFor(() => assert.equal(withSource.querySelector('source').getAttribute('src'), 'blob:test'));
    assert.equal(withSource.querySelector('source').getAttribute('data-mdzip-source'), 'media/other.webm');
    assert.equal(web.getAttribute('src'), 'https://example.com/web.mp4', 'web videos are left alone');
    assert.equal(web.closest('.mdzip-video-frame'), null);
  } finally {
    cleanup();
  }
});

test('a #t= link to the video seeks the player and plays it', async () => {
  played.length = 0;
  const { preview, cleanup } = await render('![Reel](media/reel.mp4)\n\n- [The party, 1:23](media/reel.mp4#t=1:23)\n- [The start](media/reel.mp4)\n');
  try {
    const video = preview.querySelector('video');
    await waitFor(() => assert.equal(video.getAttribute('src'), 'blob:test'));
    const [party, start] = preview.querySelectorAll('li a');
    party.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
    // jsdom never loads metadata; the player waits for it before seeking.
    await wait(20);
    video.dispatchEvent(new window.Event('loadedmetadata'));
    await waitFor(() => assert.equal(played.length, 1));
    assert.equal(played[0].element, video);
    assert.equal(played[0].time, 83);

    const click = new window.MouseEvent('click', { bubbles: true, cancelable: true });
    start.dispatchEvent(click);
    assert.equal(click.defaultPrevented, true, 'handled in the preview, not opened as a file');
    await wait(20);
    video.dispatchEvent(new window.Event('loadedmetadata'));
    await waitFor(() => assert.equal(played.length, 2));
    assert.equal(played[1].time, 83, 'no #t= plays from where it is');
  } finally {
    cleanup();
  }
});

test('a format the browser can\'t play becomes a card with the file actions', async () => {
  const { preview, cleanup } = await render('![Old reel](media/reel.mp4)\n', {
    hostFileActions: [{ id: 'open', label: 'Open in Default App', run: () => {} }]
  });
  try {
    const video = preview.querySelector('video');
    await waitFor(() => assert.equal(video.getAttribute('src'), 'blob:test'));
    Object.defineProperty(video, 'error', { configurable: true, value: { code: 4 } });
    video.dispatchEvent(new window.Event('error'));
    const frame = video.closest('.mdzip-video-frame');
    assert.ok(frame.classList.contains('mdzip-video-frame-unplayable'));
    const card = frame.querySelector('.mdzip-video-frame-card');
    assert.ok(card);
    assert.match(card.textContent, /Old reel/);
    assert.match(card.textContent, /can't play the video's format/);
    assert.deepEqual([...card.querySelectorAll('button')].map((b) => b.textContent), ['Open in Default App']);
    assert.equal(frame.querySelector('.mdzip-video-bar'), null, 'the bar\'s buttons moved into the card');
  } finally {
    cleanup();
  }
});

test('a video in a long, chunked document is set up too', async () => {
  let markdown = '# Long\n\n';
  for (let i = 0; i < 200; i += 1) {
    markdown += `## Section ${i}\n\nParagraph ${i}.\n\n${i === 3 ? '![Reel](media/reel.mp4)\n\n' : ''}`;
  }
  const { preview, cleanup } = await render(markdown);
  try {
    const video = preview.querySelector('video');
    await waitFor(() => assert.equal(video.getAttribute('src'), 'blob:test'));
  } finally {
    cleanup();
  }
});

test('opening a video file from the contents pane shows its player, not "binary file"', async () => {
  const ran = [];
  const { view, preview, cleanup } = await render('![Reel](media/reel.mp4)\n', {
    hostFileActions: [{ id: 'open', label: 'Open in Default App', run: (file) => ran.push(file.path) }]
  });
  try {
    assert.equal(await view.openPath('media/other.webm'), true);
    await waitFor(() => assert.ok(preview.querySelector('.asset-preview-video video')));
    const video = preview.querySelector('video');
    await waitFor(() => assert.equal(video.getAttribute('src'), 'blob:test'));
    assert.equal(video.closest('.mdzip-video-frame').getAttribute('data-mdzip-video-path'), 'media/other.webm');
    assert.doesNotMatch(preview.textContent, /Binary file preview unavailable/);
    preview.querySelector('.mdzip-video-bar button').click();
    await waitFor(() => assert.deepEqual(ran, ['media/other.webm']));
  } finally {
    cleanup();
  }
});

test('a large video waits for its Load button in a document, but loads at once with loadNow', async () => {
  const root = document.createElement('div');
  document.body.appendChild(root);
  root.innerHTML = '<video controls data-mdzip-pending-src="big.mp4"></video>';
  const resolved = [];
  mountPreviewVideos([root], {
    scrollRoot: document.body,
    assetPath: (source) => source,
    assetSize: () => MDZIP_VIDEO_AUTOLOAD_BYTES * 10,
    resolveUrl: async (source) => { resolved.push(source); return `blob:${source}`; },
    fileActions: () => [],
    isCurrent: () => true,
    onFailed: (error) => { throw error; }
  }, { loadNow: true });
  await waitFor(() => assert.equal(root.querySelector('video').getAttribute('src'), 'blob:big.mp4'));
  assert.equal(root.querySelector('.mdzip-video-bar-load'), null, 'no Load button');
  root.remove();
});

// The video pass on its own, with a host it controls.
function fakeHost(overrides = {}) {
  const resolved = [];
  return {
    resolved,
    host: {
      scrollRoot: document.body,
      assetPath: (source) => source.split('#')[0],
      assetSize: () => 1000,
      resolveUrl: async (source) => { resolved.push(source); return `blob:${source.split('#')[0]}`; },
      fileActions: () => [],
      isCurrent: () => true,
      onFailed: (error) => { throw error; },
      ...overrides
    }
  };
}

function mountHtml(html) {
  const root = document.createElement('div');
  document.body.appendChild(root);
  root.innerHTML = html;
  return root;
}

test('a large video waits for its Load button', async () => {
  const root = mountHtml('<video controls data-mdzip-pending-src="big.mp4"></video>');
  const { host, resolved } = fakeHost({ assetSize: () => MDZIP_VIDEO_AUTOLOAD_BYTES + 1 });
  mountPreviewVideos([root], host);
  const video = root.querySelector('video');
  await wait(20);
  assert.deepEqual(resolved, [], 'nothing read yet');
  assert.equal(video.hasAttribute('src'), false);
  const load = root.querySelector('.mdzip-video-bar-load');
  assert.match(load.textContent, /^Load video \(64 MB\)$/);
  load.click();
  await waitFor(() => assert.equal(video.getAttribute('src'), 'blob:big.mp4'));
  assert.equal(root.querySelector('.mdzip-video-bar-load'), null);
  root.remove();
});

test('a large waiting video shows its poster at once, and a click on it loads and plays it', async () => {
  played.length = 0;
  const root = mountHtml('<video controls data-mdzip-pending-src="big.mp4" data-mdzip-pending-poster="frames/first.jpg"></video>');
  const { host, resolved } = fakeHost({ assetSize: () => MDZIP_VIDEO_AUTOLOAD_BYTES + 1 });
  mountPreviewVideos([root], host);
  const video = root.querySelector('video');
  await waitFor(() => assert.equal(video.getAttribute('poster'), 'blob:frames/first.jpg'));
  assert.deepEqual(resolved, ['frames/first.jpg'], 'only the poster is read, not the video');
  assert.equal(video.hasAttribute('src'), false);

  video.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await waitFor(() => assert.equal(video.getAttribute('src'), 'blob:big.mp4'));
  await waitFor(() => assert.equal(played.length, 1));
  assert.equal(played[0].element, video);
  assert.deepEqual(resolved, ['frames/first.jpg', 'big.mp4'], 'the poster is read once');
  assert.equal(root.querySelector('.mdzip-video-bar-load'), null, 'the Load button goes');

  // Loaded: a click is the player's own again (no second load or play from here).
  video.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await wait(20);
  assert.equal(played.length, 1);
  root.remove();
});

test('a large waiting video without a poster still loads and plays on a click', async () => {
  played.length = 0;
  const root = mountHtml('<video controls data-mdzip-pending-src="big.mp4"></video>');
  const { host } = fakeHost({ assetSize: () => MDZIP_VIDEO_AUTOLOAD_BYTES + 1 });
  mountPreviewVideos([root], host);
  const video = root.querySelector('video');
  await wait(20);
  assert.equal(video.hasAttribute('poster'), false);
  video.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await waitFor(() => assert.equal(played.length, 1));
  assert.equal(video.getAttribute('src'), 'blob:big.mp4');
  root.remove();
});

test('a timestamp link loads a waiting video first, and the fragment stays on its src', async () => {
  played.length = 0;
  const root = mountHtml('<video controls data-mdzip-pending-src="big.mp4#t=5"></video>');
  const { host } = fakeHost({ assetSize: () => MDZIP_VIDEO_AUTOLOAD_BYTES + 1 });
  mountPreviewVideos([root], host);
  const video = root.querySelector('video');
  assert.equal(seekPreviewVideo(root, 'big.mp4', 30), true);
  assert.equal(seekPreviewVideo(root, 'missing.mp4', 30), false);
  await waitFor(() => assert.equal(video.getAttribute('src'), 'blob:big.mp4#t=5'));
  video.dispatchEvent(new window.Event('loadedmetadata'));
  await waitFor(() => assert.equal(played.length, 1));
  assert.equal(played[0].time, 30);
  root.remove();
});

test('a poster image in the archive is loaded too', async () => {
  const root = mountHtml('<video controls data-mdzip-pending-src="a.mp4" data-mdzip-pending-poster="still.png"></video>');
  const { host } = fakeHost();
  mountPreviewVideos([root], host);
  const video = root.querySelector('video');
  await waitFor(() => assert.equal(video.getAttribute('poster'), 'blob:still.png'));
  assert.equal(video.getAttribute('data-mdzip-poster'), 'still.png');
  root.remove();
});

// Videos outside the archive (`../film.mp4`, next to the .mdz): never loaded
// by themselves (spec §9.6); the bar names the file, and a click on the
// picture allows it, unless the host trusts the folder.
function outsideHost(found, overrides = {}, trusted = false) {
  const asked = [];
  const loads = [];
  const { host, resolved } = fakeHost({
    assetPath: (source) => (source.startsWith('../') ? undefined : source.split('#')[0]),
    outsidePath: (source) => (source.startsWith('../') ? source.slice(3).split('#')[0] : undefined),
    outsideVideo: async (path) => {
      asked.push(path);
      return found
        ? { location: `C:\\Films\\${path}`, trusted, load: () => { loads.push(path); return `mdzip-media://v/${path}`; } }
        : null;
    },
    ...overrides
  });
  return { host, resolved, asked, loads };
}

test('a video outside the archive waits, names its file, and loads only once allowed', async () => {
  played.length = 0;
  const root = mountHtml('<video controls data-mdzip-pending-src="../reel.mp4#t=4" data-mdzip-pending-poster="frames/first.jpg"></video>');
  const { host, resolved, asked, loads } = outsideHost(true);
  mountPreviewVideos([root], host);
  const video = root.querySelector('video');
  const frame = video.closest('.mdzip-video-frame');
  assert.equal(frame.getAttribute('data-mdzip-video-outside'), 'reel.mp4');
  await waitFor(() => assert.equal(video.dataset.tooltip, 'Click to play from C:\\Films\\reel.mp4'));
  assert.equal(root.querySelector('.mdzip-video-bar'), null, 'no caption: the location is in the hover tip');
  assert.deepEqual(asked, ['reel.mp4']);
  // The poster (in the archive) shows at once.
  await waitFor(() => assert.equal(video.getAttribute('poster'), 'blob:frames/first.jpg'));
  assert.equal(root.querySelector('.mdzip-video-bar-load'), null, 'no button: the click on the picture is the OK');
  assert.ok(frame.classList.contains('mdzip-video-frame-waiting'));

  // A timestamp link only scrolls to it before it's allowed.
  assert.equal(seekPreviewVideo(root, 'reel.mp4', 30, { outside: true }), true);
  assert.equal(seekPreviewVideo(root, 'reel.mp4', 30), false, 'not an archive video');
  await wait(20);
  assert.deepEqual(loads, []);
  assert.equal(video.hasAttribute('src'), false);
  assert.deepEqual(resolved, ['frames/first.jpg'], 'the outside file is never read through the archive');

  // A click on the picture allows it, loads it and plays it.
  video.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await waitFor(() => assert.equal(video.getAttribute('src'), 'mdzip-media://v/reel.mp4#t=4'));
  await waitFor(() => assert.equal(played.length, 1));
  assert.deepEqual(loads, ['reel.mp4']);
  assert.equal(video.dataset.tooltip, 'From C:\\Films\\reel.mp4', 'still says where it\'s from');
  assert.equal(frame.classList.contains('mdzip-video-frame-waiting'), false);
  root.remove();
});

test('loadNow doesn\'t load an outside video either', async () => {
  const root = mountHtml('<video controls data-mdzip-pending-src="../films/reel.mp4"></video>');
  const { host, asked, loads } = outsideHost(true);
  mountPreviewVideos([root], host, { loadNow: true });
  await waitFor(() => assert.deepEqual(asked, ['films/reel.mp4']));
  await wait(20);
  assert.deepEqual(loads, []);
  assert.equal(root.querySelector('video').hasAttribute('src'), false);
  root.remove();
});

test('an outside video in a folder the host trusts loads by itself, and a timestamp link plays it', async () => {
  played.length = 0;
  const root = mountHtml('<video controls data-mdzip-pending-src="../reel.mp4"></video>');
  const { host, loads } = outsideHost(true, {}, true);
  mountPreviewVideos([root], host);
  const video = root.querySelector('video');
  await waitFor(() => assert.equal(video.getAttribute('src'), 'mdzip-media://v/reel.mp4'));
  assert.deepEqual(loads, ['reel.mp4']);
  assert.equal(video.dataset.tooltip, 'From C:\\Films\\reel.mp4');
  assert.equal(seekPreviewVideo(root, 'reel.mp4', 30, { outside: true }), true);
  await wait(20);
  video.dispatchEvent(new window.Event('loadedmetadata'));
  await waitFor(() => assert.equal(played.length, 1));
  assert.equal(played[0].time, 30);
  root.remove();
});

test('an outside video the host can\'t find, or a host without outside videos, gets a card saying so', async () => {
  for (const overrides of [{}, { outsideVideo: undefined }]) {
    const root = mountHtml('<video controls data-mdzip-pending-src="../reel.mp4"></video>');
    const { host } = outsideHost(false, overrides);
    mountPreviewVideos([root], host);
    const frame = root.querySelector('.mdzip-video-frame');
    await waitFor(() => assert.ok(frame.classList.contains('mdzip-video-frame-unplayable')));
    const card = frame.querySelector('.mdzip-video-frame-card');
    assert.match(card.textContent, /outside the document/);
    assert.doesNotMatch(card.textContent, /format/);
    assert.match(card.textContent, /Video · reel\.mp4/);
    root.remove();
  }
});

test('a video missing from the archive says so, not that its format can\'t play', async () => {
  const root = mountHtml('<video controls data-mdzip-pending-src="gone.mp4"></video>');
  const { host } = fakeHost({ assetPath: () => undefined, resolveUrl: async () => undefined });
  mountPreviewVideos([root], host);
  const frame = root.querySelector('.mdzip-video-frame');
  await waitFor(() => assert.ok(frame.classList.contains('mdzip-video-frame-unplayable')));
  assert.match(frame.textContent, /isn't in this document/);
  root.remove();
});

test('in the view, `../` videos and links go to resolveOutsideVideo with paths from the .mdz\'s folder', async () => {
  const asked = [];
  const { preview, cleanup } = await render('<video controls src="../../Films/reel.mp4"></video>\n\n[At 0:30](../../Films/reel.mp4#t=30)\n', {
    resolveOutsideVideo: async (path, snapshot) => {
      asked.push([path, snapshot.currentPath]);
      return { location: path, load: () => 'mdzip-media://v/1' };
    }
  });
  try {
    const video = preview.querySelector('video');
    assert.equal(video.closest('.mdzip-video-frame').getAttribute('data-mdzip-video-outside'), '../Films/reel.mp4');
    await waitFor(() => assert.deepEqual(asked, [['../Films/reel.mp4', 'index.md']]));
    const click = new window.MouseEvent('click', { bubbles: true, cancelable: true });
    preview.querySelector('p a').dispatchEvent(click);
    assert.equal(click.defaultPrevented, true, 'scrolls to the player');
    await wait(20);
    assert.equal(video.hasAttribute('src'), false, 'still waits to be allowed');
  } finally {
    cleanup();
  }
});

test('mdzipOutsideArchivePath: links above the archive root, as paths from the .mdz\'s folder', async () => {
  const { mdzipOutsideArchivePath } = await import('../dist/index.js');
  assert.equal(mdzipOutsideArchivePath('../reel.mp4', 'index.md'), 'reel.mp4');
  assert.equal(mdzipOutsideArchivePath('../../videos/reel.mp4#t=3', 'index.md'), '../videos/reel.mp4');
  assert.equal(mdzipOutsideArchivePath('../../reel%20one.mp4', 'docs/a.md'), 'reel one.mp4');
  assert.equal(mdzipOutsideArchivePath('../media/reel.mp4', 'docs/a.md'), null, 'still inside the archive');
  assert.equal(mdzipOutsideArchivePath('media/reel.mp4', 'index.md'), null);
  assert.equal(mdzipOutsideArchivePath('/media/reel.mp4', 'index.md'), null);
  assert.equal(mdzipOutsideArchivePath('https://example.com/a.mp4', 'index.md'), null);
  assert.equal(mdzipOutsideArchivePath('#top', 'index.md'), null);
  assert.equal(mdzipOutsideArchivePath('..', 'index.md'), null, 'the folder itself, not a file');
});
