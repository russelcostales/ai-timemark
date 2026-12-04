'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('timemark', {
  platform: process.platform,
  listProjects: () => ipcRenderer.invoke('projects:list'),
  addProject: () => ipcRenderer.invoke('projects:add'),
  updateProject: (id, changes) => ipcRenderer.invoke('projects:update', id, changes),
  removeProject: (id) => ipcRenderer.invoke('projects:remove', id),
  revealProject: (id) => ipcRenderer.invoke('projects:reveal', id),
  sessions: (from, to) => ipcRenderer.invoke('sessions:between', from, to),
  downloadSop: () => ipcRenderer.invoke('sop:download'),
  onChange: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('timemark:changed', listener);
    return () => ipcRenderer.removeListener('timemark:changed', listener);
  },
});
