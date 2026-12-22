// LibrePDF renderer — by Yeasin Arafat Sadiq, sadiqtbh.dev
import * as pdfjs from 'pdfjs-dist';
import {
  createPdf, rotatePage, insertBlankPage, deletePage, extractPages, movePage,
  stamp, addImage, exportText, exportHtml, exportRtf, exportDocx,
} from '../core/pdf-core.js';

pdfjs.GlobalWorkerOptions.workerSrc =
  new URL('../../node_modules/pdfjs-dist/build/pdf.worker.mjs', import.meta.url).href;

const $ = (sel) => document.querySelector(sel);
const tabsEl = $('#tabs'); const thumbsEl = $('#thumbs');
const canvas = $('#page-canvas'); const emptyEl = $('#empty');
const statusEl = $('#status');

let docs = []; // {name, path, bytes:Uint8Array, pdf, page, zoom, dirty}
let active = -1;
const doc = () => docs[active];

function status(message) { statusEl.textContent = message; }
function fail(error) { status(`Error: ${error.message}`); }

async function addDocument(name, bytes, path = null) {
  const pdf = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  docs.push({ name, path, bytes: new Uint8Array(bytes), pdf, page: 0, zoom: 1.15, dirty: false });
  active = docs.length - 1;
  await renderAll();
  status(`Opened ${name} (${pdf.numPages} page${pdf.numPages === 1 ? '' : 's'}).`);
}

async function replaceBytes(bytes, message) {
  const current = doc();
  current.bytes = new Uint8Array(bytes);
  current.pdf = await pdfjs.getDocument({ data: current.bytes.slice() }).promise;
  current.page = Math.min(current.page, current.pdf.numPages - 1);
  current.dirty = true;
  await renderAll();
  status(message);
}

async function renderAll() {
  tabsEl.innerHTML = '';
  docs.forEach((d, i) => {
    const tab = document.createElement('button');
    tab.className = `tab${i === active ? ' active' : ''}`;
    tab.setAttribute('role', 'tab');
    tab.innerHTML = `${d.name}${d.dirty ? ' •' : ''}<span class="close" title="Close tab">×</span>`;
    tab.addEventListener('click', async (event) => {
      if (event.target.classList.contains('close')) {
        docs.splice(i, 1);
        active = Math.min(active, docs.length - 1);
      } else active = i;
      await renderAll();
    });
    tabsEl.appendChild(tab);
  });

  const current = doc();
  emptyEl.hidden = Boolean(current);
  canvas.hidden = !current;
  thumbsEl.innerHTML = '';
  if (!current) { $('#page-label').textContent = 'No document'; return; }

  $('#page-label').textContent = `Page ${current.page + 1} of ${current.pdf.numPages}`;
  $('#zoom-label').textContent = `${Math.round(current.zoom * 100)}%`;
  document.title = `${current.name} — LibrePDF`;

  const page = await current.pdf.getPage(current.page + 1);
  const viewport = page.getViewport({ scale: current.zoom });
  canvas.width = viewport.width; canvas.height = viewport.height;
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;

  for (let i = 1; i <= current.pdf.numPages; i++) {
    const thumbPage = await current.pdf.getPage(i);
    const vp = thumbPage.getViewport({ scale: 0.18 });
    const wrap = document.createElement('div');
    wrap.className = `thumb${i - 1 === current.page ? ' active' : ''}`;
    const c = document.createElement('canvas');
    c.width = vp.width; c.height = vp.height;
    wrap.append(c, document.createElement('br'), String(i));
    wrap.addEventListener('click', async () => { current.page = i - 1; await renderAll(); });
    thumbsEl.appendChild(wrap);
    await thumbPage.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  }
}

async function pagesText() {
  const current = doc(); const out = [];
  for (let i = 1; i <= current.pdf.numPages; i++) {
    const page = await current.pdf.getPage(i);
    const content = await page.getTextContent();
    let text = ''; let lastY = null;
    for (const item of content.items) {
      if (lastY !== null && Math.abs(item.transform[5] - lastY) > 2) text += '\n';
      text += `${item.str} `; lastY = item.transform[5];
    }
    out.push(text.trim());
  }
  return out;
}

async function saveBytes(suggestedName, bytes, filters, existingPath = null) {
  const target = await window.librepdf.saveFile({ suggestedName, bytes: Array.from(bytes), filters, existingPath });
  if (target) status(`Saved ${target}`);
  return target;
}

const baseName = () => doc().name.replace(/\.pdf$/i, '');

async function doExport(kind) {
  if (!doc()) throw new Error('Open a PDF first.');
  if (kind === 'png') {
    const page = await doc().pdf.getPage(doc().page + 1);
    const viewport = page.getViewport({ scale: 2 });
    const c = document.createElement('canvas');
    c.width = viewport.width; c.height = viewport.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport }).promise;
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
    await saveBytes(`${baseName()}-page-${doc().page + 1}.png`, new Uint8Array(await blob.arrayBuffer()),
      [{ name: 'PNG image', extensions: ['png'] }]);
    return;
  }
  if (kind === 'images') {
    let saved = 0;
    for (let i = 1; i <= doc().pdf.numPages; i++) {
      const page = await doc().pdf.getPage(i);
      const ops = await page.getOperatorList();
      for (let j = 0; j < ops.fnArray.length; j++) {
        if (ops.fnArray[j] !== pdfjs.OPS.paintImageXObject) continue;
        const img = await new Promise((resolve) => page.objs.get(ops.argsArray[j][0], resolve));
        if (!img?.bitmap && !img?.data) continue;
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const ctx = c.getContext('2d');
        if (img.bitmap) ctx.drawImage(img.bitmap, 0, 0);
        else {
          const imageData = ctx.createImageData(img.width, img.height);
          const channels = img.data.length / (img.width * img.height);
          for (let p = 0; p < img.width * img.height; p++) {
            imageData.data[p * 4] = img.data[p * channels];
            imageData.data[p * 4 + 1] = img.data[p * channels + (channels > 1 ? 1 : 0)];
            imageData.data[p * 4 + 2] = img.data[p * channels + (channels > 2 ? 2 : 0)];
            imageData.data[p * 4 + 3] = channels > 3 ? img.data[p * channels + 3] : 255;
          }
          ctx.putImageData(imageData, 0, 0);
        }
        const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
        if (await saveBytes(`${baseName()}-image-${++saved}.png`, new Uint8Array(await blob.arrayBuffer()),
          [{ name: 'PNG image', extensions: ['png'] }])) { /* saved */ } else return;
      }
    }
    status(saved ? `Extracted ${saved} image(s).` : 'No embedded images found in this document.');
    return;
  }
  const text = await pagesText();
  const enc = new TextEncoder();
  const map = {
    docx: [exportDocx(text, baseName()), 'docx', 'Word document'],
    html: [enc.encode(exportHtml(text, baseName())), 'html', 'HTML'],
    rtf: [enc.encode(exportRtf(text)), 'rtf', 'RTF'],
    txt: [enc.encode(exportText(text)), 'txt', 'Plain text'],
  };
  const [bytes, ext, label] = map[kind];
  await saveBytes(`${baseName()}.${ext}`, bytes, [{ name: label, extensions: [ext] }]);
}

// Signature pad (strokes in pad pixels; flipped when stamped).
const pad = $('#signature-pad'); const padCtx = pad.getContext('2d');
let strokes = []; let drawing = null;
pad.addEventListener('pointerdown', (e) => { drawing = [{ x: e.offsetX, y: e.offsetY }]; strokes.push(drawing); });
pad.addEventListener('pointermove', (e) => {
  if (!drawing) return;
  const prev = drawing[drawing.length - 1];
  drawing.push({ x: e.offsetX, y: e.offsetY });
  padCtx.beginPath(); padCtx.moveTo(prev.x, prev.y); padCtx.lineTo(e.offsetX, e.offsetY); padCtx.stroke();
});
window.addEventListener('pointerup', () => { drawing = null; });
$('#signature-clear').addEventListener('click', () => {
  strokes = []; padCtx.clearRect(0, 0, pad.width, pad.height);
});

async function action(name) {
  try {
    if (name === 'open') {
      for (const file of await window.librepdf.openPdf()) {
        await addDocument(file.name, new Uint8Array(file.bytes), file.path);
      }
      return;
    }
    if (name === 'create') {
      await addDocument('Untitled.pdf', await createPdf({ text: 'Created with LibrePDF\nBy Yeasin Arafat Sadiq — sadiqtbh.dev' }));
      return;
    }
    if (name === 'about') { switchPanel('about'); return; }
    if (!doc()) throw new Error('Open a PDF first.');
    const current = doc();
    switch (name) {
      case 'save': case 'save-as': {
        const target = await saveBytes(current.name, current.bytes,
          [{ name: 'PDF documents', extensions: ['pdf'] }],
          name === 'save' ? current.path : null);
        if (target) { current.path = target; current.name = target.split(/[\\/]/).pop(); current.dirty = false; await renderAll(); }
        break;
      }
      case 'print': await window.librepdf.print(); break;
      case 'prev-page': current.page = Math.max(0, current.page - 1); await renderAll(); break;
      case 'next-page': current.page = Math.min(current.pdf.numPages - 1, current.page + 1); await renderAll(); break;
      case 'zoom-in': current.zoom = Math.min(4, current.zoom * 1.2); await renderAll(); break;
      case 'zoom-out': current.zoom = Math.max(0.25, current.zoom / 1.2); await renderAll(); break;
      case 'rotate-cw': await replaceBytes(await rotatePage(current.bytes, current.page, 90), 'Page rotated clockwise.'); break;
      case 'rotate-ccw': await replaceBytes(await rotatePage(current.bytes, current.page, -90), 'Page rotated counterclockwise.'); break;
      case 'insert-blank': await replaceBytes(await insertBlankPage(current.bytes, current.page), 'Blank page inserted.'); break;
      case 'delete-page': await replaceBytes(await deletePage(current.bytes, current.page), 'Page deleted.'); break;
      case 'extract': {
        const bytes = await extractPages(current.bytes, $('#extract-range').value);
        await saveBytes(`${baseName()}-extract.pdf`, bytes, [{ name: 'PDF documents', extensions: ['pdf'] }]);
        break;
      }
      case 'move-up': await replaceBytes(await movePage(current.bytes, current.page, -1), 'Page moved up.'); current.page--; await renderAll(); break;
      case 'move-down': await replaceBytes(await movePage(current.bytes, current.page, 1), 'Page moved down.'); current.page++; await renderAll(); break;
      case 'add-text':
        await replaceBytes(await stamp(current.bytes, current.page, 'text', { text: $('#edit-text').value }), 'Text added to page.');
        break;
      case 'add-image': {
        const image = await window.librepdf.openImage();
        if (image) await replaceBytes(await addImage(current.bytes, current.page, new Uint8Array(image.bytes), image.kind), 'Image added to page.');
        break;
      }
      default: break;
    }
  } catch (error) { fail(error); }
}

document.querySelectorAll('[data-action]').forEach((el) =>
  el.addEventListener('click', () => action(el.dataset.action)));
document.querySelectorAll('[data-export]').forEach((el) =>
  el.addEventListener('click', () => doExport(el.dataset.export).catch(fail)));
document.querySelectorAll('[data-fill]').forEach((el) =>
  el.addEventListener('click', async () => {
    try {
      if (!doc()) throw new Error('Open a PDF first.');
      const tool = el.dataset.fill;
      const opts = {};
      if (tool === 'text') opts.text = $('#fill-text').value;
      if (tool === 'initials') opts.text = $('#fill-initials').value;
      if (tool === 'signature') {
        opts.strokes = strokes.map((s) => s.map((p) => ({ x: p.x, y: pad.height - p.y })));
        opts.y = 72;
      }
      await replaceBytes(await stamp(doc().bytes, doc().page, tool, opts), `${tool[0].toUpperCase()}${tool.slice(1)} placed on page ${doc().page + 1}.`);
    } catch (error) { fail(error); }
  }));

function switchPanel(name) {
  document.querySelectorAll('#panel-tabs button').forEach((b) =>
    b.classList.toggle('active', b.dataset.panel === name));
  document.querySelectorAll('.panel-page').forEach((p) => { p.hidden = p.dataset.page !== name; });
}
document.querySelectorAll('#panel-tabs button').forEach((b) =>
  b.addEventListener('click', () => switchPanel(b.dataset.panel)));

// Tool search filters the tools in every panel.
$('#tool-search').addEventListener('input', (event) => {
  const query = event.target.value.trim().toLowerCase();
  document.querySelectorAll('.tool, .tool-label').forEach((el) => {
    el.style.display = !query || el.textContent.toLowerCase().includes(query) ? '' : 'none';
  });
  if (query) status(`Showing tools matching "${query}".`);
});

window.librepdf.onMenuAction(action);
renderAll().catch(fail);
