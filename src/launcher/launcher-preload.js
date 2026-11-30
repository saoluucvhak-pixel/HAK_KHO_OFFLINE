'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('hakLauncher', {
  init: () => ipcRenderer.invoke('ln:init'),
  browse: o => ipcRenderer.invoke('ln:browse', o || {}),
  submit: payload => ipcRenderer.invoke('ln:submit', payload),
  relocate: (mst, dir) => ipcRenderer.invoke('ln:relocate', String(mst || ''), String(dir || '')),
  remove: mst => ipcRenderer.invoke('ln:remove', String(mst || '')),
});
