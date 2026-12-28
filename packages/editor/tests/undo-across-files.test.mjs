import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';

// Undo belongs to one file: switching files must not leave a step in the undo
// history that puts the previous file's text into the file now open.
if (typeof globalThis.window === 'undefined') {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { pretendToBeVisual: true });
  const { window } = dom;
  window.matchMedia = (query) => ({
    matches: false, media: query, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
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

// jsdom has no layout; CodeMirror measures text after a change.
window.Range.prototype.getClientRects = () => [];
window.Range.prototype.getBoundingClientRect = () => new window.DOMRect(0, 0, 0, 0);

const { MdzPackagerCore } = await import('@mdzip/core-js');
const { undo, redo } = await import('@codemirror/commands');
const { MdzipWorkspaceView, readTextFileFromArchive } = await import('../dist/index.js');

const encoder = new TextEncoder();
const FIRST = '# First\n\nThe first file.\n';
const SECOND = '# Second\n\nThe second file.\n';
const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

async function openView() {
  const { blob } = await MdzPackagerCore.buildArchive([
    { path: 'index.md', text: FIRST },
    { path: 'second.md', text: SECOND },
    { path: 'dot.png', data: PIXEL },
    { path: 'data.json', text: '{"a": 1}' }
  ], 'Undo', { title: 'Undo', entryPoint: 'index.md', createIndex: false, mapFiles: false, filters: ['**/*'] });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const host = document.createElement('div');
  document.body.append(host);
  const view = new MdzipWorkspaceView(host, { initialLayout: 'source' });
  await view.open(bytes, { mode: 'editable' });
  await new Promise((resolve) => setTimeout(resolve, 20));
  return view;
}

const text = (view) => view.cmEditor.state.doc.toString();
const type = (view, insert) => view.cmEditor.dispatch({ changes: { from: 0, insert }, userEvent: 'input.type' });

test('undo after switching files leaves the open file alone', async () => {
  const view = await openView();
  await view.workspace.openPath('second.md');
  assert.equal(text(view), SECOND);
  undo(view.cmEditor);
  assert.equal(text(view), SECOND);
  assert.equal(await readTextFileFromArchive(await view.workspace.saveToBytes(), 'second.md'), SECOND);
  view.destroy();
});

test("undo in the second file stops at that file's own first text", async () => {
  const view = await openView();
  type(view, 'one ');
  await view.workspace.openPath('second.md');
  type(view, 'two ');
  for (let i = 0; i < 5; i += 1) undo(view.cmEditor);
  assert.equal(text(view), SECOND);
  redo(view.cmEditor);
  assert.equal(text(view), `two ${SECOND}`);
  await view.workspace.openPath('index.md');
  assert.equal(text(view), `one ${FIRST}`, 'edits of the file left are kept');
  undo(view.cmEditor);
  redo(view.cmEditor);
  assert.equal(text(view), `one ${FIRST}`);
  view.destroy();
});

test('undo after going by way of a picture or a JSON file', async () => {
  for (const by of ['dot.png', 'data.json']) {
    const view = await openView();
    await view.workspace.openPath(by);
    await view.workspace.openPath('second.md');
    for (let i = 0; i < 3; i += 1) undo(view.cmEditor);
    assert.equal(text(view), SECOND, by);
    type(view, 'x');
    undo(view.cmEditor);
    assert.equal(text(view), SECOND, `${by}: undo still works for typing`);
    view.destroy();
  }
});

test('removing the open file starts the next one with no undo', async () => {
  const view = await openView();
  await view.workspace.openPath('second.md');
  await view.workspace.removeFile('second.md');
  assert.equal(text(view), FIRST);
  undo(view.cmEditor);
  assert.equal(text(view), FIRST);
  view.destroy();
});

test('renaming the open file keeps its undo', async () => {
  const view = await openView();
  await view.workspace.openPath('second.md');
  type(view, 'two ');
  await view.workspace.renameFile('second.md', 'renamed.md');
  assert.equal(text(view), `two ${SECOND}`);
  undo(view.cmEditor);
  assert.equal(text(view), SECOND);
  view.destroy();
});
