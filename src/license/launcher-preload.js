'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('launcherApi', {
  list: search => ipcRenderer.invoke('launcher:list', search),
  open: companyId => ipcRenderer.invoke('launcher:open', companyId),
  renewAuth: payload => ipcRenderer.invoke('launcher:renew-auth', payload),
  renewStart: payload => ipcRenderer.invoke('launcher:renew-start', payload),
  renewResponse: payload => ipcRenderer.invoke('launcher:renew-response', payload),
  renewSetup: payload => ipcRenderer.invoke('launcher:renew-setup', payload),
  renewCancel: payload => ipcRenderer.invoke('launcher:renew-cancel', payload),
  quit: () => ipcRenderer.invoke('launcher:quit'),
});
