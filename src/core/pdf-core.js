// LibrePDF core PDF operations.
// Built by Yeasin Arafat Sadiq — sadiqtbh.dev
// 100% offline: every operation runs locally, zero telemetry.
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

export const APP = {
  name: 'LibrePDF',
  version: '0.5.0',
  developer: 'Yeasin Arafat Sadiq',
  site: 'https://sadiqtbh.dev',
  homepage: 'https://librepdf.sadiqtbh.app',
  license: 'MIT',
};

// Export formats marked Ready in LibrePDF 0.5.0, and the planned (M10) ones.
export const EXPORT_FORMATS = [
  { id: 'docx', label: 'Word (.docx)', status: 'Ready' },
  { id: 'png', label: 'PNG', status: 'Ready' },
  { id: 'images', label: 'Extracted images', status: 'Ready' },
  { id: 'html', label: 'HTML', status: 'Ready' },
  { id: 'rtf', label: 'RTF', status: 'Ready' },
  { id: 'txt', label: 'Plain text', status: 'Ready' },
  { id: 'xlsx', label: 'Spreadsheet (.xlsx)', status: 'M10' },
  { id: 'pptx', label: 'Presentation (.pptx)', status: 'M10' },
  { id: 'eps', label: 'PostScript / EPS', status: 'M10' },
];

export const FILL_TOOLS = ['text', 'checkmark', 'cross', 'dot', 'line', 'date', 'signature', 'initials'];

// Text editing in 0.5.0 uses the standard PDF fonts, which cover
// Windows-1252 text only. Fail loudly instead of silently corrupting text.
export function assertWindows1252(text) {
  for (const ch of String(text)) {
    const code = ch.codePointAt(0);
    const ok = code === 0x0a || code === 0x0d || (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xff) || '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'.includes(ch);
    if (!ok) {
      throw new Error(`Text outside Windows-1252 is not supported in this build: "${ch}"`);
    }
  }
  return String(text);
}

async function load(bytes) {
  return PDFDocument.load(bytes, { ignoreEncryption: false });
}
function pageAt(doc, index) {
  const pages = doc.getPages();
  if (!Number.isInteger(index) || index < 0 || index >= pages.length) {
    throw new Error(`Page ${index + 1} does not exist (document has ${pages.length} page(s)).`);
  }
  return pages[index];
}

export async function pageCount(bytes) {
  return (await load(bytes)).getPageCount();
}

export async function createPdf({ text = '', title = 'Untitled' } = {}) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setAuthor(APP.developer);
  doc.setCreator(`${APP.name} ${APP.version}`);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const lines = assertWindows1252(text).split(/\r?\n/);
  let page = doc.addPage([595.28, 841.89]); // A4
  let y = 800;
  for (const line of lines) {
    if (y < 48) { page = doc.addPage([595.28, 841.89]); y = 800; }
    if (line) page.drawText(line.slice(0, 110), { x: 48, y, size: 12, font, color: rgb(0.07, 0.09, 0.15) });
    y -= 18;
  }
  return doc.save();
}

export async function rotatePage(bytes, index, deltaDegrees) {
  if (![90, -90, 180].includes(deltaDegrees)) throw new Error('Rotation must be 90, -90 or 180 degrees.');
  const doc = await load(bytes);
  const page = pageAt(doc, index);
  page.setRotation(degrees(((page.getRotation().angle + deltaDegrees) % 360 + 360) % 360));
  return doc.save();
}

export async function insertBlankPage(bytes, afterIndex) {
  const doc = await load(bytes);
  const ref = pageAt(doc, Math.max(0, Math.min(afterIndex, doc.getPageCount() - 1)));
  const { width, height } = ref.getSize();
  doc.insertPage(Math.min(afterIndex + 1, doc.getPageCount()), [width, height]);
  return doc.save();
}

export async function deletePage(bytes, index) {
  const doc = await load(bytes);
  if (doc.getPageCount() <= 1) throw new Error('A document must keep at least one page.');
  pageAt(doc, index);
  doc.removePage(index);
  return doc.save();
}

// Extract a 1-based inclusive range like "2-4" or a list like "1,3" into a new PDF.
export function parsePageRange(spec, total) {
  const out = [];
  for (const part of String(spec).split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw new Error(`Invalid page range: "${part}" (use e.g. 2-4 or 1,3).`);
    const a = Number(m[1]); const b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b < a || b > total) throw new Error(`Page range "${part}" is outside 1-${total}.`);
    for (let p = a; p <= b; p++) out.push(p - 1);
  }
  if (!out.length) throw new Error('Enter at least one page to extract.');
  return out;
}

export async function extractPages(bytes, spec) {
  const src = await load(bytes);
  const indices = parsePageRange(spec, src.getPageCount());
  const out = await PDFDocument.create();
  out.setAuthor(APP.developer);
  out.setCreator(`${APP.name} ${APP.version}`);
  const copied = await out.copyPages(src, indices);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

// Reorder pages: order is a permutation of 0-based page indices.
export async function reorderPages(bytes, order) {
  const src = await load(bytes);
  const total = src.getPageCount();
  if (!Array.isArray(order) || order.length !== total ||
      [...order].sort((a, b) => a - b).some((v, i) => v !== i)) {
    throw new Error('Page order must list every page exactly once.');
  }
  const out = await PDFDocument.create();
  out.setAuthor(APP.developer);
  const copied = await out.copyPages(src, order);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

export async function movePage(bytes, index, delta) {
  const total = await pageCount(bytes);
  const target = index + delta;
  if (index < 0 || index >= total || target < 0 || target >= total) {
    throw new Error('That page cannot move any further.');
  }
  const order = Array.from({ length: total }, (_, i) => i);
  [order[index], order[target]] = [order[target], order[index]];
  return reorderPages(bytes, order);
}

// Fill & Sign stamps and text/image editing. Coordinates are PDF points
// with the origin at the bottom-left of the page.
export async function stamp(bytes, index, tool, opts = {}) {
  if (!FILL_TOOLS.includes(tool)) throw new Error(`Unknown fill tool: ${tool}`);
  const doc = await load(bytes);
  const page = pageAt(doc, index);
  const { height } = page.getSize();
  const x = opts.x ?? 72;
  const y = opts.y ?? (height - 120);
  const size = opts.size ?? 14;
  const color = rgb(0.05, 0.1, 0.45);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const script = await doc.embedFont(StandardFonts.HelveticaOblique);

  if (tool === 'text' || tool === 'date' || tool === 'initials') {
    const text = assertWindows1252(opts.text ?? (tool === 'date' ? new Date().toISOString().slice(0, 10) : ''));
    if (!text) throw new Error(`Enter the ${tool} to place on the page.`);
    page.drawText(text, { x, y, size: tool === 'initials' ? size + 4 : size, font: tool === 'initials' ? script : font, color });
  } else if (tool === 'checkmark') {
    page.drawLine({ start: { x, y: y + size * 0.35 }, end: { x: x + size * 0.4, y }, thickness: 2.2, color });
    page.drawLine({ start: { x: x + size * 0.4, y }, end: { x: x + size * 1.1, y: y + size }, thickness: 2.2, color });
  } else if (tool === 'cross') {
    page.drawLine({ start: { x, y }, end: { x: x + size, y: y + size }, thickness: 2.2, color });
    page.drawLine({ start: { x, y: y + size }, end: { x: x + size, y }, thickness: 2.2, color });
  } else if (tool === 'dot') {
    page.drawCircle({ x: x + size / 3, y: y + size / 3, size: size / 3, color });
  } else if (tool === 'line') {
    page.drawLine({ start: { x, y }, end: { x: x + (opts.length ?? 180), y }, thickness: 1.6, color });
  } else if (tool === 'signature') {
    const strokes = opts.strokes ?? [];
    if (!strokes.length) throw new Error('Draw a signature first.');
    for (const stroke of strokes) {
      for (let i = 1; i < stroke.length; i++) {
        page.drawLine({
          start: { x: x + stroke[i - 1].x, y: y + stroke[i - 1].y },
          end: { x: x + stroke[i].x, y: y + stroke[i].y },
          thickness: 1.8, color,
        });
      }
    }
  }
  return doc.save();
}

// Add/replace an image on a page (PNG or JPEG bytes).
export async function addImage(bytes, index, imageBytes, kind, opts = {}) {
  const doc = await load(bytes);
  const page = pageAt(doc, index);
  const image = kind === 'png' ? await doc.embedPng(imageBytes) : await doc.embedJpg(imageBytes);
  const width = opts.width ?? Math.min(240, image.width);
  const height = width * (image.height / image.width);
  page.drawImage(image, { x: opts.x ?? 72, y: opts.y ?? (page.getSize().height - 120 - height), width, height });
  return doc.save();
}

// ---- Text exports (pagesText: one string per page, from the reader) ----
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function exportText(pagesText) {
  return pagesText.map((t, i) => `--- Page ${i + 1} ---\n${t.trim()}`).join('\n\n') + '\n';
}

export function exportHtml(pagesText, title = 'LibrePDF export') {
  const body = pagesText.map((t, i) =>
    `<section><h2>Page ${i + 1}</h2>${t.split(/\n+/).filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('')}</section>`).join('\n');
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title></head>` +
    `<body><h1>${esc(title)}</h1>\n${body}\n<footer>Exported with LibrePDF by ${APP.developer} — ${APP.site}</footer></body></html>\n`;
}

export function exportRtf(pagesText) {
  const escRtf = (s) => String(s).replace(/\\/g, '\\\\').replace(/\{/g, '\\{').replace(/\}/g, '\\}')
    .replace(/[^\x20-\x7e\n]/g, (c) => `\\u${c.codePointAt(0)}?`);
  const body = pagesText.map((t, i) => `\\b Page ${i + 1}\\b0\\par ${escRtf(t).replace(/\n/g, '\\par ')}`).join('\\page ');
  return `{\\rtf1\\ansi\\deff0 {\\fonttbl {\\f0 Helvetica;}}\\f0\\fs24 ${body}\\par Exported with LibrePDF by ${APP.developer}}\n`;
}

// Minimal stored (uncompressed) ZIP writer — enough for a valid .docx.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function zipStore(files) {
  const enc = new TextEncoder();
  const chunks = []; const central = []; let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBytes = enc.encode(name);
    const data = typeof content === 'string' ? enc.encode(content) : content;
    const crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true);
    head.setUint32(14, crc, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true);
    head.setUint16(26, nameBytes.length, true);
    chunks.push(new Uint8Array(head.buffer), nameBytes, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
    cen.setUint16(28, nameBytes.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, Object.keys(files).length, true); end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let pos = 0;
  for (const c of all) { out.set(c, pos); pos += c.length; }
  return out;
}

export function exportDocx(pagesText, title = 'LibrePDF export') {
  const para = (text, style) =>
    `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
  const body = [para(title, 'Title')];
  pagesText.forEach((t, i) => {
    body.push(para(`Page ${i + 1}`, 'Heading1'));
    t.split(/\n+/).filter(Boolean).forEach((line) => body.push(para(line)));
  });
  body.push(para(`Exported with LibrePDF by ${APP.developer} — ${APP.site}`));
  return zipStore({
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      body.join('') + '</w:body></w:document>',
  });
}
