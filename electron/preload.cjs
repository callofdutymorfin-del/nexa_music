const { contextBridge, ipcRenderer } = require('electron');

const nexaElectronApi = {
  platform: process.platform,
  isElectron: true,

  // Frameless window controls
  minimize: () => ipcRenderer.invoke('mmd:window-minimize'),
  maximizeOrRestore: () => ipcRenderer.invoke('mmd:window-maximize-toggle'),
  close: (options) => ipcRenderer.invoke('mmd:window-close', options),
  getWindowState: () => ipcRenderer.invoke('mmd:window-get-state'),

  // Window modes, click-through hit testing, dragging, always-on-top & startup
  setWindowMode: (mode, options) =>
    ipcRenderer.invoke('mmd:window-set-mode', mode, options),
  setIgnoreMouseEvents: (ignore) =>
    ipcRenderer.invoke('mmd:set-ignore-mouse', Boolean(ignore)),
  resizeMiniIsland: (expanded) =>
    ipcRenderer.invoke('mmd:island-resize', expanded),
  moveWindowBy: (deltaX, deltaY) =>
    ipcRenderer.invoke('mmd:window-move-by', deltaX, deltaY),
  setAlwaysOnTop: (flag) =>
    ipcRenderer.invoke('mmd:window-always-on-top', flag),
  setLaunchOnStartup: (enabled) =>
    ipcRenderer.invoke('mmd:set-startup', enabled),

  // System Tray synchronization & global media key listener
  syncTrayState: (state) => ipcRenderer.invoke('mmd:tray-sync', state),

  onMediaCommand: (listener) => {
    const wrapped = (_event, command) => listener(command);
    ipcRenderer.on('mmd:media-command', wrapped);
    return () => ipcRenderer.removeListener('mmd:media-command', wrapped);
  },

  onWindowStateChange: (listener) => {
    const wrapped = (_event, state) => listener(state);
    ipcRenderer.on('mmd:window-state', wrapped);
    return () => ipcRenderer.removeListener('mmd:window-state', wrapped);
  },

  // Native Windows folder/file pickers (lightweight disk references) & Open With
  pickMusicFolder: () => ipcRenderer.invoke('mmd:pick-music-folder'),
  pickMusicFiles: () => ipcRenderer.invoke('mmd:pick-music-files'),
  consumeOpenFiles: () => ipcRenderer.invoke('mmd:consume-open-files'),
  onOpenFiles: (listener) => {
    const wrapped = (_event, files) => listener(files);
    ipcRenderer.on('mmd:open-files', wrapped);
    return () => ipcRenderer.removeListener('mmd:open-files', wrapped);
  },

  // Zero-API-Key & Offline Lyrics IPC (sidecar .lrc + embedded tags + optional LRCLIB lookup)
  readLocalLyrics: (filePath) =>
    ipcRenderer.invoke('mmd:read-local-lyrics', filePath),
  fetchOnlineLyrics: (payload) =>
    ipcRenderer.invoke('mmd:fetch-online-lyrics', payload),
  readAudioBase64: (filePath) =>
    ipcRenderer.invoke('mmd:read-audio-base64', filePath),
};

contextBridge.exposeInMainWorld('nexaElectron', nexaElectronApi);
contextBridge.exposeInMainWorld('mmdElectron', nexaElectronApi);
