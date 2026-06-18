const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getPaths: () => ipcRenderer.invoke('app:getPaths'),
  getMachineIdentity: () => ipcRenderer.invoke('app:getMachineIdentity'),
  readConfig: (name) => ipcRenderer.invoke('app:readConfig', name),
  supabaseEnsureSchema: () => ipcRenderer.invoke('supabase:ensureSchema'),
  supabaseCheckConnection: () => ipcRenderer.invoke('supabase:checkConnection'),

  dataRead: (filename) => ipcRenderer.invoke('data:read', filename),
  dataWrite: (filename, content) => ipcRenderer.invoke('data:write', filename, content),
  dataExists: (filename) => ipcRenderer.invoke('data:exists', filename),

  readDir: (dirPath) => ipcRenderer.invoke('fs:readDir', dirPath),
  getDrives: () => ipcRenderer.invoke('fs:getDrives'),
  stat: (filePath) => ipcRenderer.invoke('fs:stat', filePath),
  mkdir: (dirPath) => ipcRenderer.invoke('fs:mkdir', dirPath),
  move: (src, dest) => ipcRenderer.invoke('fs:move', src, dest),
  rename: (src, dest) => ipcRenderer.invoke('fs:rename', src, dest),
  trash: (filePath) => ipcRenderer.invoke('fs:trash', filePath),
  dirname: (filePath) => ipcRenderer.invoke('fs:dirname', filePath),
  joinPath: (...parts) => ipcRenderer.invoke('fs:join', ...parts),
  basename: (filePath) => ipcRenderer.invoke('fs:basename', filePath),
  copy: (src, dest) => ipcRenderer.invoke('fs:copy', src, dest),
  delete: (filePath) => ipcRenderer.invoke('fs:delete', filePath),
  search: (options) => ipcRenderer.invoke('fs:search', options),
  findRecentFiles: (options) => ipcRenderer.invoke('fs:findRecentFiles', options),
  openPath: (filePath) => ipcRenderer.invoke('fs:openPath', filePath),
  showInFolder: (filePath) => ipcRenderer.invoke('fs:showInFolder', filePath),
  selectFolder: () => ipcRenderer.invoke('fs:selectFolder'),
  selectFile: (filters) => ipcRenderer.invoke('fs:selectFile', filters),
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch (err) {
      return { error: err.message };
    }
  },
  readTextFile: (filePath) => ipcRenderer.invoke('fs:readTextFile', filePath),
  writeTextFile: (filePath, content) => ipcRenderer.invoke('fs:writeTextFile', filePath, content),

  clipboardWrite: (text) => ipcRenderer.invoke('clipboard:write', text),
});
