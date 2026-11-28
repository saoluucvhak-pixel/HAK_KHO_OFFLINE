'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('hakLicense', {
  state: () => ipcRenderer.invoke('lic:state'),
  newRequest: () => ipcRenderer.invoke('lic:new'),
  submitResponse: code => ipcRenderer.invoke('lic:response', String(code || '')),
  pickSetup: () => ipcRenderer.invoke('lic:setup'),
  copy: text => ipcRenderer.invoke('lic:copy', String(text || '')),
  done: () => ipcRenderer.send('lic:done'),
});
