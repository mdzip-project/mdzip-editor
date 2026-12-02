import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';

// Constructing a real CodeMirror editor (search's panel needs one) requires
// document/HTMLElement, MutationObserver, animation frame helpers, matchMedia
// (color-scheme detection), and object-URL stubs beyond a bare JSDOM window.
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

import { MdzipWorkspaceView, buildNewArchiveBytesWithTitle } from '../dist/index.js';

test('openSearch mounts the find/replace panel and closeSearch removes it', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const view = new MdzipWorkspaceView(container, {
    controls: 'standalone-editor',
    initialLayout: 'source',
    initialColorScheme: 'light'
  });

  try {
    const bytes = await buildNewArchiveBytesWithTitle('# Doc\n\nfind me\n', 'Doc');
    await view.open(bytes, { mode: 'editable', fileName: 'doc.mdz' });

    const opened = await view.openSearch();
    assert.equal(opened, true);
    assert.ok(container.querySelector('.cm-search'), 'search panel is mounted');

    const closed = view.closeSearch();
    assert.equal(closed, true);
    assert.equal(container.querySelector('.cm-search'), null, 'search panel is removed');
  } finally {
    view.destroy();
    container.remove();
  }
});

test('openSearch in the View layout opens the find bar over the preview, not the source panel (#62)', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const view = new MdzipWorkspaceView(container, {
    controls: 'standalone-editor',
    initialLayout: 'preview',
    initialColorScheme: 'light'
  });

  try {
    const bytes = await buildNewArchiveBytesWithTitle('# Doc\n\nfind me\n', 'Doc');
    await view.open(bytes, { mode: 'editable', fileName: 'doc.mdz' });
    assert.equal(view.cmEditor, null, 'no CodeMirror instance yet in preview-only layout');

    const opened = await view.openSearch();
    assert.equal(opened, true);
    assert.equal(view.cmEditor, null, 'no source editor: the layout stays View');
    assert.equal(container.querySelector('[data-ref="preview-find"]').hidden, false, 'the find bar is open');
    assert.equal(view.closeSearch(), true);
    assert.equal(container.querySelector('[data-ref="preview-find"]').hidden, true);
  } finally {
    view.destroy();
    container.remove();
  }
});

test('the search button says Find in View, Find/replace in Edit, with a real shortcut', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const view = new MdzipWorkspaceView(container, {
    controls: 'standalone-editor',
    initialLayout: 'source',
    initialColorScheme: 'light'
  });

  try {
    const bytes = await buildNewArchiveBytesWithTitle('# Doc\n\nfind me\n', 'Doc');
    await view.open(bytes, { mode: 'editable', fileName: 'doc.mdz' });
    const button = container.querySelector('[data-ref="search-btn"]');
    // The editor's own tooltip reads data-tooltip, not title.
    assert.equal(button.dataset.tooltip, 'Find/replace (Ctrl+F)');
    await view.setLayout('preview');
    assert.equal(button.dataset.tooltip, 'Find (Ctrl+F)');
    assert.equal(button.getAttribute('aria-label'), 'Find');
    await view.setLayout('split');
    assert.equal(button.dataset.tooltip, 'Find/replace (Ctrl+F)');
  } finally {
    view.destroy();
    container.remove();
  }
});

test('openSearch works in read-only (Viewer) documents', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const view = new MdzipWorkspaceView(container, {
    controls: 'viewer',
    initialLayout: 'source',
    initialColorScheme: 'light'
  });

  try {
    const bytes = await buildNewArchiveBytesWithTitle('# Doc\n\nfind me\n', 'Doc');
    await view.open(bytes, { mode: 'read-only', fileName: 'doc.mdz' });

    const opened = await view.openSearch();
    assert.equal(opened, true, 'read-only documents can still be searched');
    assert.ok(container.querySelector('.cm-search'), 'search panel is mounted');
  } finally {
    view.destroy();
    container.remove();
  }
});

test('openSearch is a no-op when the control policy disables search', async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const view = new MdzipWorkspaceView(container, {
    controls: { preset: 'standalone-editor', search: false },
    initialLayout: 'source',
    initialColorScheme: 'light'
  });

  try {
    const bytes = await buildNewArchiveBytesWithTitle('# Doc\n\nfind me\n', 'Doc');
    await view.open(bytes, { mode: 'editable', fileName: 'doc.mdz' });

    const opened = await view.openSearch();
    assert.equal(opened, false);
    assert.equal(container.querySelector('.cm-search'), null);
  } finally {
    view.destroy();
    container.remove();
  }
});
