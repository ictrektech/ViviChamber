const { contextBridge, ipcRenderer } = require('electron');
if (process.isMainFrame && location.protocol === 'https:' && location.pathname === '/app/com.ictrek.openchamber/') {
  contextBridge.exposeInMainWorld('vos_platform', {
    api: { v1000: { oauth2: {
      authorize: (request) => ipcRenderer.invoke('vivi:vos-oauth', 'authorize', request),
      token: (request) => ipcRenderer.invoke('vivi:vos-oauth', 'token', request),
    } } },
    getState: () => ipcRenderer.invoke('vivi:vos-oauth', 'locale'),
  });
}
