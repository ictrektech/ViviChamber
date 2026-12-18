const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('viviVos', {
  dark: process.argv.includes('--vivi-theme=dark'),
  chinese: process.argv.includes('--vivi-language=zh'),
  request: (command, data) => ipcRenderer.invoke('vivi:vos-hosts', command, data),
});
