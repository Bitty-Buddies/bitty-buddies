const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bbfocus', {
  state: () => ipcRenderer.invoke('focus:state'),
  act: (what, value) => ipcRenderer.invoke('focus:do', { what, value }),
  onUpdate: fn => ipcRenderer.on('focus:update', (_e, s) => fn(s))
});
