const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('viviVos', {
  request: (command, data) => ipcRenderer.invoke('vivi:vos-hosts', command, data),
});
