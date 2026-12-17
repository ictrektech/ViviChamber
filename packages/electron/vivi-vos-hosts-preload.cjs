const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('viviVos', {
  onInspect: callback => ipcRenderer.on('vivi:inspect', (_, id) => callback(id)),
  chinese: process.argv.includes('--vivi-language=zh'),
  request: (command, data) => ipcRenderer.invoke('vivi:vos-hosts', command, data),
});
