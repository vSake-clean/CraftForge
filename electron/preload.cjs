const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('craftforge', {
  openModels: () => ipcRenderer.invoke('open-models'),
  openProject: () => ipcRenderer.invoke('open-project'),
  saveFile: (opts) => ipcRenderer.invoke('save-file', opts),
  setDirty: (v) => ipcRenderer.send('set-dirty', v),
});
