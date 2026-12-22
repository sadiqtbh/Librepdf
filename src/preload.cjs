// LibrePDF preload bridge — by Yeasin Arafat Sadiq, sadiqtbh.dev
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('librepdf', {
  openPdf: () => ipcRenderer.invoke('open-pdf'),
  openImage: () => ipcRenderer.invoke('open-image'),
  saveFile: (options) => ipcRenderer.invoke('save-file', options),
  print: () => ipcRenderer.invoke('print'),
  onMenuAction: (handler) => ipcRenderer.on('menu-action', (_event, action) => handler(action)),
});
