// The few things the page may ask of Windows. Nothing else from Node is exposed.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tpNative', {
  print: opts => ipcRenderer.invoke('tp:print', opts),
  where: () => ipcRenderer.invoke('tp:where'),
  saveTo: (folder, name, text) => ipcRenderer.invoke('tp:saveTo', folder, name, text),
  list: folder => ipcRenderer.invoke('tp:list', folder),
  read: (folder, name) => ipcRenderer.invoke('tp:read', folder, name),
  remove: (folder, name) => ipcRenderer.invoke('tp:remove', folder, name),
  openFolder: folder => ipcRenderer.invoke('tp:openFolder', folder),
  place: () => ipcRenderer.invoke('tp:place'),
  pickFolder: title => ipcRenderer.invoke('tp:pickFolder', title),
  resetFolder: () => ipcRenderer.invoke('tp:resetFolder'),
  saveAs: (name, text, title) => ipcRenderer.invoke('tp:saveAs', name, text, title),
  openFile: title => ipcRenderer.invoke('tp:openFile', title),
});
