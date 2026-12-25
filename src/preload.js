const { contextBridge, ipcRenderer } = require('electron');

const INCOMING = ['init', 'spawn', 'clear', 'set-scale', 'set-hidden', 'thing-action', 'play', 'set-mischief', 'set-gore', 'cursor', 'set-snow', 'set-hats', 'bucks-drop', 'bucks-gift', 'set-friends', 'visit', 'react', 'add-skin', 'remove-skin', 'stream-bg', 'arrive', 'edges', 'set-gfx'];

contextBridge.exposeInMainWorld('bb', {
  setIgnore: ignore => ipcRenderer.send('set-ignore', !!ignore),
  thingMenu: (uid, id) => ipcRenderer.send('thing-menu', { uid, id }),
  thingsChanged: list => ipcRenderer.send('things-changed', list),
  cross: t => ipcRenderer.send('cross', t),
  grabWindow: () => ipcRenderer.invoke('grab-window'),
  moveWindow: dx => ipcRenderer.invoke('move-window', dx),
  releaseWindow: () => ipcRenderer.send('release-window'),
  earn: kind => ipcRenderer.send('bucks-event', String(kind)),
  slow: () => ipcRenderer.send('gfx-slow'),
  on: (channel, fn) => {
    if (INCOMING.includes(channel)) ipcRenderer.on(channel, (_e, data) => fn(data));
  }
});
