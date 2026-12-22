// LibrePDF tests — by Yeasin Arafat Sadiq, sadiqtbh.dev
import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  createPdf, pageCount, rotatePage, insertBlankPage, deletePage, extractPages,
  movePage, stamp, addImage, parsePageRange, assertWindows1252,
  exportText, exportHtml, exportRtf, exportDocx, EXPORT_FORMATS,
} from '../src/core/pdf-core.js';

async function sample() {
  let bytes = await createPdf({ text: 'LibrePDF sample\nHello from page one', title: 'Sample' });
  bytes = await insertBlankPage(bytes, 0);
  bytes = await stamp(bytes, 1, 'text', { text: 'Second page text' });
  return bytes;
}

// 1x1 transparent PNG
const PNG_1PX = Uint8Array.from(atob(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII='),
  (c) => c.charCodeAt(0));

test('create + insert blank + stamp text', async () => {
  const bytes = await sample();
  assert.equal(await pageCount(bytes), 2);
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getTitle(), 'Sample');
  assert.equal(doc.getAuthor(), 'Yeasin Arafat Sadiq');
});

test('rotate clockwise and counterclockwise', async () => {
  let bytes = await sample();
  bytes = await rotatePage(bytes, 0, 90);
  assert.equal((await PDFDocument.load(bytes)).getPage(0).getRotation().angle, 90);
  bytes = await rotatePage(bytes, 0, -90);
  assert.equal((await PDFDocument.load(bytes)).getPage(0).getRotation().angle, 0);
  await assert.rejects(async () => rotatePage(bytes, 0, 45), /90, -90 or 180/);
});

test('delete page, keeping at least one', async () => {
  let bytes = await sample();
  bytes = await deletePage(bytes, 1);
  assert.equal(await pageCount(bytes), 1);
  await assert.rejects(async () => deletePage(bytes, 0), /at least one page/);
});

test('extract page ranges', async () => {
  const bytes = await sample();
  assert.equal(await pageCount(await extractPages(bytes, '2')), 1);
  assert.equal(await pageCount(await extractPages(bytes, '1-2')), 2);
  assert.deepEqual(parsePageRange('1,2', 2), [0, 1]);
  assert.throws(() => parsePageRange('3', 2), /outside 1-2/);
  assert.throws(() => parsePageRange('x', 2), /Invalid page range/);
});

test('organize: move page', async () => {
  const bytes = await movePage(await sample(), 0, 1);
  assert.equal(await pageCount(bytes), 2);
  await assert.rejects(async () => movePage(bytes, 0, -1), /cannot move/);
});

test('fill & sign stamps', async () => {
  let bytes = await sample();
  for (const tool of ['checkmark', 'cross', 'dot', 'line', 'date']) {
    bytes = await stamp(bytes, 0, tool, {});
  }
  bytes = await stamp(bytes, 0, 'initials', { text: 'YAS' });
  bytes = await stamp(bytes, 0, 'signature', { strokes: [[{ x: 0, y: 0 }, { x: 40, y: 18 }, { x: 80, y: 4 }]] });
  assert.equal(await pageCount(bytes), 2);
  await assert.rejects(() => stamp(bytes, 0, 'signature', { strokes: [] }), /Draw a signature/);
  await assert.rejects(() => stamp(bytes, 0, 'nope', {}), /Unknown fill tool/);
});

test('add image to page', async () => {
  const bytes = await addImage(await sample(), 0, PNG_1PX, 'png', { width: 60 });
  assert.equal(await pageCount(bytes), 2);
});

test('windows-1252 limit is enforced honestly', async () => {
  assert.equal(assertWindows1252('Café — €5'), 'Café — €5');
  assert.throws(() => assertWindows1252('বাংলা'), /Windows-1252/);
  await assert.rejects(async () => stamp(await sample(), 0, 'text', { text: 'বাংলা' }), /Windows-1252/);
});

test('text exports: txt, html, rtf, docx', () => {
  const pages = ['Hello <world>', 'Second & page'];
  assert.match(exportText(pages), /--- Page 1 ---\nHello <world>/);
  const html = exportHtml(pages, 'T');
  assert.match(html, /Hello &lt;world&gt;/);
  assert.match(html, /Yeasin Arafat Sadiq/);
  const rtf = exportRtf(pages);
  assert.ok(rtf.startsWith('{\\rtf1'));
  assert.match(rtf, /Second \\& page|Second & page/);
  const docx = exportDocx(pages, 'T');
  assert.equal(String.fromCharCode(...docx.slice(0, 2)), 'PK');
  const text = new TextDecoder().decode(docx);
  assert.match(text, /word\/document\.xml/);
  assert.match(text, /Hello &lt;world&gt;/);
});

test('export format labels match 0.5.0 (M10 = planned)', () => {
  const byId = Object.fromEntries(EXPORT_FORMATS.map((f) => [f.id, f.status]));
  assert.deepEqual(
    ['docx', 'png', 'images', 'html', 'rtf', 'txt'].map((id) => byId[id]),
    Array(6).fill('Ready'));
  assert.deepEqual(['xlsx', 'pptx', 'eps'].map((id) => byId[id]), ['M10', 'M10', 'M10']);
});
