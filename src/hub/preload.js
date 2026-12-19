const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hub', {
  state: () => ipcRenderer.invoke('hub:state'),
  act: (what, value, to) => ipcRenderer.invoke('hub:do', { what: String(what), value, to: to == null ? '' : String(to) }),
  friends: (what, value) => ipcRenderer.invoke('friends:do', { what: String(what), value: value == null ? '' : String(value) }),
  onUpdate: fn => ipcRenderer.on('hub:update', (_e, s) => fn(s)),
  onChat: fn => ipcRenderer.on('hub:chat', (_e, c) => fn(c))
});
