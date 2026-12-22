// LibrePDF — a free Windows PDF workspace, open to everyone.
// Built by Yeasin Arafat Sadiq — sadiqtbh.dev
// 100% offline: no account, no subscription, zero telemetry.
import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
let win;

function send(action) {
  win?.webContents.send('menu-action', action);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: 'LibrePDF',
    backgroundColor: '#f4f5f7',
    webPreferences: {
      preload: path.join(here, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const menu = Menu.buildFromTemplate([
    {
      label: 'File',
      submenu: [
        { label: 'Open PDF…', accelerator: 'CmdOrCtrl+O', click: () => send('open') },
        { label: 'Create PDF', accelerator: 'CmdOrCtrl+N', click: () => send('create') },
        { type: 'separator' },
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: () => send('save') },
        { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: () => send('save-as') },
        { type: 'separator' },
        { label: 'Print…', accelerator: 'CmdOrCtrl+P', click: () => send('print') },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { label: 'Rotate Page Clockwise', click: () => send('rotate-cw') },
        { label: 'Rotate Page Counterclockwise', click: () => send('rotate-ccw') },
        { label: 'Insert Blank Page', click: () => send('insert-blank') },
        { label: 'Delete Page', click: () => send('delete-page') },
        { label: 'Extract Pages…', click: () => send('extract') },
        { type: 'separator' },
        { label: 'Move Page Up', click: () => send('move-up') },
        { label: 'Move Page Down', click: () => send('move-down') },
      ],
    },
    {
      label: 'View',
      submenu: [
        { label: 'Zoom In', accelerator: 'CmdOrCtrl+=', click: () => send('zoom-in') },
        { label: 'Zoom Out', accelerator: 'CmdOrCtrl+-', click: () => send('zoom-out') },
        { label: 'Previous Page', accelerator: 'PageUp', click: () => send('prev-page') },
        { label: 'Next Page', accelerator: 'PageDown', click: () => send('next-page') },
      ],
    },
    {
      label: 'Help',
      submenu: [
        { label: 'About LibrePDF', click: () => send('about') },
        { label: 'Official Website', click: () => shell.openExternal('https://librepdf.sadiqtbh.app') },
        { label: 'Developer — Yeasin Arafat Sadiq', click: () => shell.openExternal('https://sadiqtbh.dev') },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);
  win.loadFile(path.join(here, 'renderer', 'index.html'));
}

ipcMain.handle('open-pdf', async () => {
  const result = await dialog.showOpenDialog(win, {
    title: 'Open PDF',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'PDF documents', extensions: ['pdf'] }],
  });
  if (result.canceled) return [];
  const files = [];
  for (const filePath of result.filePaths) {
    files.push({ name: path.basename(filePath), path: filePath, bytes: await readFile(filePath) });
  }
  return files;
});

ipcMain.handle('open-image', async () => {
  const result = await dialog.showOpenDialog(win, {
    title: 'Add image',
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }],
  });
  if (result.canceled || !result.filePaths.length) return null;
  const filePath = result.filePaths[0];
  return {
    name: path.basename(filePath),
    kind: filePath.toLowerCase().endsWith('.png') ? 'png' : 'jpg',
    bytes: await readFile(filePath),
  };
});

ipcMain.handle('save-file', async (_event, { suggestedName, bytes, filters, existingPath }) => {
  let target = existingPath;
  if (!target) {
    const result = await dialog.showSaveDialog(win, { title: 'Save', defaultPath: suggestedName, filters });
    if (result.canceled || !result.filePath) return null;
    target = result.filePath;
  }
  await writeFile(target, Buffer.from(bytes));
  return target;
});

ipcMain.handle('print', async () => {
  win.webContents.print({ printBackground: true });
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
