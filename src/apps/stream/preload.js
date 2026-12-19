const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('stream', {
  state: () => ipcRenderer.invoke('bstream:state'),
  act: (what, value) => ipcRenderer.invoke('bstream:do', { what, value }),
  onUpdate: fn => ipcRenderer.on('bstream:update', (_e, s) => fn(s))
});
