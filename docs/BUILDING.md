# Building LibrePDF

LibrePDF is a free Windows PDF workspace by **Yeasin Arafat Sadiq** — https://sadiqtbh.dev

## Run from source

```powershell
npm install
npm start
```

## Test

```powershell
npm test
npm run check
```

The tests exercise the core PDF operations (create, rotate, insert, delete,
extract, organize, Fill & Sign stamps, image placement, and the Word / HTML /
RTF / plain-text exports) against a generated sample PDF.

## Build the Windows installer

```powershell
npx electron-builder --win msi --x64
```

This produces the Windows x64 MSI installer (per-machine install, Start Menu
and desktop shortcuts), matching the LibrePDF 0.5.0 release package.

## Stack

Electron (the same desktop stack as TypeGrid) with Mozilla PDF.js for reading
and rendering, and pdf-lib for page organization, Fill & Sign stamps, and
document creation. Everything runs locally: no account, no subscription,
zero telemetry.

## Known limits in 0.5.0

- Text editing uses the standard PDF fonts; text outside Windows-1252 is not
  supported yet, and the app says so instead of corrupting text.
- Spreadsheet (.xlsx), presentation (.pptx), and PostScript / EPS export are
  planned (marked M10 in the app) and are not available yet.
- Fill & Sign places visible stamps, text, dates, initials, and a drawn
  signature; it is not certificate-based digital signing.
- Word / HTML / RTF / plain-text export carries the document's extracted
  text, page by page; it does not reproduce complex original layout.
