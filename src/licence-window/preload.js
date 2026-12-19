const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('licence', {
  status: () => ipcRenderer.invoke('licence:status'),
  activate: key => ipcRenderer.invoke('licence:activate', key),
  remove: id => ipcRenderer.invoke('licence:remove', id),
  redeem: code => ipcRenderer.invoke('licence:redeem', code),
  onMode: fn => ipcRenderer.on('licence:mode', (_e, m) => fn(m)),
  close: () => ipcRenderer.send('licence:close')
});
