const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronFS', {
  isElectron: true,
  pickDirectory: (title) => ipcRenderer.invoke('fs:pickDirectory', title),
  pickFile: (title) => ipcRenderer.invoke('fs:pickFile', title),
  applyOperations: (rootPath, operations) =>
    ipcRenderer.invoke('fs:applyOperations', rootPath, operations),
  writeSingleFile: (filePath, payload) =>
    ipcRenderer.invoke('fs:writeSingleFile', filePath, payload),
});
