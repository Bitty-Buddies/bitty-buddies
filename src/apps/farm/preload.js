const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('farm', {
  state: () => ipcRenderer.invoke('farm:state'),
  act: a => ipcRenderer.invoke('farm:do', a),
  win: (what, value) => ipcRenderer.invoke('farm:win', { what, value }),
  onUpdate: fn => ipcRenderer.on('farm:update', (_e, s) => fn(s))
});
