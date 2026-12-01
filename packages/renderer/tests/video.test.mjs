// Video: an image reference to a video file renders as a player, and the
// static page carries video files beside it (never as data: URIs).
import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { MdzPackagerCore } from '@mdzip/core-js';
import {
  isMdzipVideoPath,
  parseMdzipMediaTime,
  renderMdzipMarkdown,
  useMdzipDomWindow
} from '../dist/index.js';
import { collectLocalImageRefs, renderMdzPage } from '../dist/page.js';

useMdzipDomWindow(new JSDOM('').window);

const PNG_1X1 = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
// Not a playable film: the renderer never looks inside.
const MP4 = new TextEncoder().encode('\0\0\0\x18ftypmp42 not really a film');

test('isMdzipVideoPath looks at the extension, ignoring a query or fragment', () => {
  for (const path of ['a.mp4', 'media/B.WEBM', 'c.mov', 'd.m4v', 'e.ogv', 'reel.mp4#t=83', 'x.mp4?v=2']) {
    assert.equal(isMdzipVideoPath(path), true, path);
  }
  for (const path of ['a.png', 'mp4', 'a.mp4.txt', 'a.mp3', '#t=83']) {
    assert.equal(isMdzipVideoPath(path), false, path);
  }
});

test('parseMdzipMediaTime reads the start of a media fragment', () => {
  assert.equal(parseMdzipMediaTime('#t=83'), 83);
  assert.equal(parseMdzipMediaTime('t=1:23'), 83);
  assert.equal(parseMdzipMediaTime('reel.mp4#t=1:02:03'), 3723);
  assert.equal(parseMdzipMediaTime('#t=npt:0:01:23.5,90'), 83.5);
  assert.equal(parseMdzipMediaTime('#xywh=1,2,3,4&t=12'), 12);
  assert.equal(parseMdzipMediaTime('#t=,20'), null);
  assert.equal(parseMdzipMediaTime('#intro'), null);
  assert.equal(parseMdzipMediaTime('reel.mp4'), null);
});

test('an image reference to a video renders a player; other images stay images', () => {
  const html = renderMdzipMarkdown('![Reel 1](media/reel1.mp4#t=5 "First reel")\n\n![Photo](a.png)');
  const doc = new JSDOM(html).window.document;
  const video = doc.querySelector('video');
  assert.ok(video, html);
  assert.equal(video.getAttribute('src'), 'media/reel1.mp4#t=5');
  assert.equal(video.hasAttribute('controls'), true);
  assert.equal(video.getAttribute('preload'), 'metadata');
  assert.equal(video.getAttribute('aria-label'), 'Reel 1');
  assert.equal(video.getAttribute('title'), 'First reel');
  assert.equal(video.className, 'mdzip-video');
  assert.equal(video.querySelector('a')?.getAttribute('href'), 'media/reel1.mp4#t=5', 'falls back to a link');
  assert.equal(doc.querySelector('img')?.getAttribute('src'), 'a.png');
});

test('alt text and paths are escaped in the player', () => {
  const html = renderMdzipMarkdown('![a "quoted" <b>](my%20film.mp4)');
  const video = new JSDOM(html).window.document.querySelector('video');
  assert.equal(video.getAttribute('aria-label'), 'a "quoted" <b>');
  assert.equal(video.getAttribute('src'), 'my%20film.mp4');
});

test('raw-HTML video keeps its sources and loses event handlers', () => {
  const html = renderMdzipMarkdown('<video controls poster="p.png" onplay="alert(1)"><source src="a.webm" type="video/webm"></video>');
  assert.match(html, /<video[^>]*controls/);
  assert.match(html, /<source src="a.webm" type="video\/webm">/);
  assert.doesNotMatch(html, /onplay/);
});

test('collectLocalImageRefs includes videos, raw <video>/<source> and posters', () => {
  assert.deepEqual(
    collectLocalImageRefs('![r](reel.mp4#t=9) <video src="b.webm" poster="p.png"></video> <video><source src="c.mp4"></video> `![x](d.mp4)`'),
    ['b.webm', 'c.mp4', 'p.png', 'reel.mp4#t=9']
  );
});

async function archive(files) {
  const { blob } = await MdzPackagerCore.buildArchive(files, 'T', {
    title: 'T', entryPoint: 'index.md', createIndex: false, mapFiles: false, filters: ['**/*']
  });
  return new Uint8Array(await blob.arrayBuffer());
}

const filmArchive = await archive([
  { path: 'index.md', text: '# Film\n\n![Reel](media/reel.mp4)\n\nFrom 1:23: ![Later](media/reel.mp4#t=83)\n\n![Still](media/still.png)\n' },
  { path: 'media/reel.mp4', data: MP4 },
  { path: 'media/still.png', data: PNG_1X1 }
]);

test('the page saves a video beside it once, keeping each reference\'s #t=', async () => {
  const page = await renderMdzPage(filmArchive);
  const video = page.assets.find((asset) => asset.archivePath === 'media/reel.mp4');
  assert.ok(video, 'the video is an asset');
  assert.equal(page.assets.filter((asset) => asset.archivePath === 'media/reel.mp4').length, 1);
  assert.match(video.path, /^assets\/page-images\/[0-9a-f]{12}\.mp4$/);
  assert.ok(page.html.includes(`<video class="mdzip-video" controls="" preload="metadata" src="${video.path}"`), page.html);
  assert.ok(page.html.includes(`src="${video.path}#t=83"`), page.html);
});

test('inlineImages inlines pictures but keeps a video as a file', async () => {
  const page = await renderMdzPage(filmArchive, { inlineImages: true });
  assert.deepEqual(page.assets.map((asset) => asset.archivePath), ['media/reel.mp4']);
  assert.match(page.html, /<img src="data:image\/png;base64,/);
  assert.doesNotMatch(page.html, /data:video/);
  assert.ok(page.html.includes(`src="${page.assets[0].path}"`));
});
