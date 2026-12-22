import JSZip from 'jszip';

export const ELECTRON_MAIN_CJS = `const {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  net,
  protocol,
  screen,
  Tray,
} = require('electron');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const SUPPORTED_EXTENSIONS = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
};

const MAX_SCAN_DEPTH = 8;
const MAX_SCAN_FILES = 2000;

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'nexa-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

let mainWindow = null;
let tray = null;
let isQuitting = false;
let currentMode = 'full';
let currentAlwaysOnTop = true;
let lastFullBounds = null;
let pendingOpenFiles = [];
let currentTrayState = {
  title: 'NEXA MUSIC',
  artist: 'Ready to play',
  isPlaying: false,
  windowMode: 'full',
};

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
}

function buildMediaUrl(filePath) {
  return \`nexa-media://local/?path=\${encodeURIComponent(filePath)}\`;
}

function extractAudioPathsFromArgv(argv) {
  if (!Array.isArray(argv)) return [];
  const results = [];
  for (const arg of argv.slice(1)) {
    if (!arg || typeof arg !== 'string' || arg.startsWith('-')) continue;
    const ext = path.extname(arg).toLowerCase();
    if (!SUPPORTED_EXTENSIONS[ext]) continue;
    try {
      const resolved = path.resolve(arg);
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        results.push(resolved);
      }
    } catch {
      // Ignore inaccessible arguments
    }
  }
  return results;
}

async function buildDiskFileRef(filePath, rootDir) {
  const ext = path.extname(filePath).toLowerCase();
  const mimeType = SUPPORTED_EXTENSIONS[ext];
  if (!mimeType) return null;
  try {
    const stat = await fsp.stat(filePath);
    if (!stat.isFile() || stat.size <= 0) return null;
    const name = path.basename(filePath);
    const relativePath = rootDir
      ? \`\${path.basename(rootDir)}/\${path.relative(rootDir, filePath).split(path.sep).join('/')}\`
      : name;
    return {
      filePath,
      mediaUrl: buildMediaUrl(filePath),
      name,
      relativePath,
      mimeType,
      size: stat.size,
      lastModified: stat.mtimeMs,
    };
  } catch {
    return null;
  }
}

async function scanAudioRefsRecursively(rootDir, currentDir, depth, collected) {
  if (depth > MAX_SCAN_DEPTH || collected.length >= MAX_SCAN_FILES) return;
  let entries;
  try {
    entries = await fsp.readdir(currentDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (collected.length >= MAX_SCAN_FILES) break;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith('.')) {
        await scanAudioRefsRecursively(rootDir, fullPath, depth + 1, collected);
      }
      continue;
    }
    if (!entry.isFile()) continue;
    const ref = await buildDiskFileRef(fullPath, rootDir);
    if (ref) collected.push(ref);
  }
}

async function queueOpenWithPaths(filePaths) {
  if (!filePaths || filePaths.length === 0) return;
  const refs = [];
  for (const filePath of filePaths) {
    const ref = await buildDiskFileRef(filePath, null);
    if (ref) refs.push(ref);
  }
  if (refs.length === 0) return;
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isLoading()) {
    mainWindow.webContents.send('mmd:open-files', refs);
  } else {
    pendingOpenFiles.push(...refs);
  }
}

function sendMediaCommand(command) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('mmd:media-command', command);
}

function emitWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('mmd:window-state', {
    isMaximized: mainWindow.isMaximized(),
    isFullScreen: mainWindow.isFullScreen(),
    isAlwaysOnTop: mainWindow.isAlwaysOnTop(),
  });
}

function resolveAppIconPath() {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'icon.ico') : null,
    process.resourcesPath ? path.join(process.resourcesPath, 'icon.png') : null,
    path.join(__dirname, '../build/icon.ico'),
    path.join(__dirname, '../build/icon.png'),
    path.join(app.getAppPath(), 'build/icon.ico'),
    path.join(app.getAppPath(), 'build/icon.png'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // Try next
    }
  }
  return null;
}

function createAppIconImage(targetSize) {
  const iconPath = resolveAppIconPath();
  if (iconPath) {
    const img = nativeImage.createFromPath(iconPath);
    if (!img.isEmpty()) {
      return targetSize ? img.resize({ width: targetSize, height: targetSize }) : img;
    }
  }
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">',
    '<circle cx="16" cy="16" r="14.5" fill="#070b10" stroke="#30e88d" stroke-width="2.2"/>',
    '<path d="M8.5 18.5v-5m4 8v-11m4 13v-15m4 11v-7m3 5v-3" stroke="#30e88d" stroke-width="2.2" stroke-linecap="round"/>',
    '</svg>',
  ].join('');
  const dataUrl = \`data:image/svg+xml;base64,\${Buffer.from(svg).toString('base64')}\`;
  const fallback = nativeImage.createFromDataURL(dataUrl);
  return targetSize ? fallback.resize({ width: targetSize, height: targetSize }) : fallback;
}

function showAndFocusWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function rebuildTrayMenu() {
  if (!tray) return;
  const trackLabel = currentTrayState.artist
    ? \`\${currentTrayState.title} — \${currentTrayState.artist}\`
    : currentTrayState.title;
  tray.setToolTip(\`NEXA MUSIC · \${trackLabel}\`);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: trackLabel.slice(0, 64), enabled: false },
      { type: 'separator' },
      { label: currentTrayState.isPlaying ? 'Pause' : 'Play', click: () => sendMediaCommand('toggle-play') },
      { label: 'Next Track', click: () => sendMediaCommand('next-track') },
      { label: 'Previous Track', click: () => sendMediaCommand('prev-track') },
      { type: 'separator' },
      { label: 'Show NEXA MUSIC', click: () => { showAndFocusWindow(); sendMediaCommand('show-full'); } },
      { label: 'Compact Mini Player', click: () => { showAndFocusWindow(); sendMediaCommand('open-mini'); } },
      { label: 'Floating Mini Island', click: () => { showAndFocusWindow(); sendMediaCommand('open-island'); } },
      { type: 'separator' },
      { label: 'Exit', click: () => { isQuitting = true; tray?.destroy(); tray = null; app.quit(); } },
    ])
  );
}

function setupSystemTray() {
  if (tray) return;
  tray = new Tray(createAppIconImage(20));
  tray.setToolTip('NEXA MUSIC');
  rebuildTrayMenu();
  tray.on('double-click', () => {
    showAndFocusWindow();
    sendMediaCommand('show-full');
  });
}

function applyNativeWindowMode(mode, options) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const prevMode = currentMode;
  currentMode = mode;
  if (typeof options?.alwaysOnTop === 'boolean') currentAlwaysOnTop = options.alwaysOnTop;
  if (prevMode === 'full' && mode !== 'full' && !mainWindow.isFullScreen()) {
    lastFullBounds = mainWindow.getBounds();
  }
  const { workArea } = screen.getDisplayMatching(mainWindow.getBounds());

  if (mode === 'fullscreen') {
    mainWindow.setIgnoreMouseEvents(false);
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setResizable(true);
    mainWindow.setFullScreen(true);
    emitWindowState();
    return;
  }
  if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);

  if (mode === 'mini') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    const width = 408;
    const height = 276;
    const x = workArea.x + workArea.width - width - 20;
    const y = workArea.y + workArea.height - height - 20;
    mainWindow.setMinimumSize(360, 224);
    mainWindow.setResizable(false);
    mainWindow.setBounds({ x, y, width, height }, true);
    mainWindow.setAlwaysOnTop(currentAlwaysOnTop, 'screen-saver');
    mainWindow.setIgnoreMouseEvents(true, { forward: true });
    emitWindowState();
    return;
  }

  if (mode === 'island') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    const width = 460;
    const height = 290;
    const x = workArea.x + Math.round((workArea.width - width) / 2);
    const y = workArea.y + 8;
    mainWindow.setMinimumSize(460, 290);
    mainWindow.setResizable(false);
    mainWindow.setBounds({ x, y, width, height }, true);
    mainWindow.setAlwaysOnTop(currentAlwaysOnTop, 'screen-saver');
    mainWindow.setIgnoreMouseEvents(true, { forward: true });
    emitWindowState();
    return;
  }

  mainWindow.setIgnoreMouseEvents(false);
  mainWindow.setAlwaysOnTop(false);
  mainWindow.setMinimumSize(920, 620);
  mainWindow.setResizable(true);
  if (lastFullBounds) {
    mainWindow.setBounds(lastFullBounds, true);
  } else {
    const width = Math.min(1200, workArea.width - 48);
    const height = Math.min(780, workArea.height - 48);
    const x = workArea.x + Math.round((workArea.width - width) / 2);
    const y = workArea.y + Math.round((workArea.height - height) / 2);
    mainWindow.setBounds({ x, y, width, height }, true);
  }
  emitWindowState();
}

function registerGlobalMediaKeys() {
  const bindings = [
    ['MediaPlayPause', 'toggle-play'],
    ['MediaNextTrack', 'next-track'],
    ['MediaPreviousTrack', 'prev-track'],
    ['MediaStop', 'stop'],
  ];
  for (const [accelerator, command] of bindings) {
    try {
      globalShortcut.register(accelerator, () => sendMediaCommand(command));
    } catch {
      // Ignore if claimed
    }
  }
}

function registerMediaProtocol() {
  protocol.handle('nexa-media', (request) => {
    try {
      const parsed = new URL(request.url);
      let filePath = parsed.searchParams.get('path');
      if (!filePath && parsed.pathname && parsed.pathname !== '/') {
        filePath = decodeURIComponent(parsed.pathname);
        if (process.platform === 'win32' && /^\\/[A-Za-z]:/.test(filePath)) {
          filePath = filePath.slice(1);
        }
      }
      if (!filePath) return new Response('Missing media file path', { status: 400 });
      const ext = path.extname(filePath).toLowerCase();
      if (!SUPPORTED_EXTENSIONS[ext]) return new Response('Unsupported audio format', { status: 403 });
      return net.fetch(pathToFileURL(filePath).toString(), { headers: request.headers });
    } catch {
      return new Response('Failed to stream audio file', { status: 500 });
    }
  });
}

function registerIpcHandlers() {
  ipcMain.handle('mmd:window-minimize', () => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize(); });
  ipcMain.handle('mmd:window-maximize-toggle', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isFullScreen()) { mainWindow.setFullScreen(false); emitWindowState(); return false; }
    if (mainWindow.isMaximized()) mainWindow.unmaximize(); else mainWindow.maximize();
    emitWindowState();
    return mainWindow.isMaximized();
  });
  ipcMain.handle('mmd:window-close', () => { isQuitting = true; tray?.destroy(); tray = null; app.quit(); });
  ipcMain.handle('mmd:window-get-state', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return { isMaximized: false, isFullScreen: false, isAlwaysOnTop: false };
    return { isMaximized: mainWindow.isMaximized(), isFullScreen: mainWindow.isFullScreen(), isAlwaysOnTop: mainWindow.isAlwaysOnTop() };
  });
  ipcMain.handle('mmd:window-set-mode', (_event, mode, options) => applyNativeWindowMode(mode, options));
  ipcMain.handle('mmd:set-ignore-mouse', (_event, ignore) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (currentMode !== 'mini' && currentMode !== 'island') { mainWindow.setIgnoreMouseEvents(false); return; }
    if (ignore) mainWindow.setIgnoreMouseEvents(true, { forward: true });
    else mainWindow.setIgnoreMouseEvents(false);
  });
  ipcMain.handle('mmd:island-resize', () => {});
  ipcMain.handle('mmd:window-move-by', (_event, deltaX, deltaY) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const bounds = mainWindow.getBounds();
    mainWindow.setPosition(Math.round(bounds.x + (Number(deltaX) || 0)), Math.round(bounds.y + (Number(deltaY) || 0)));
  });
  ipcMain.handle('mmd:window-always-on-top', (_event, flag) => {
    currentAlwaysOnTop = Boolean(flag);
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (currentMode === 'mini' || currentMode === 'island') mainWindow.setAlwaysOnTop(currentAlwaysOnTop, 'screen-saver');
    else mainWindow.setAlwaysOnTop(false);
    emitWindowState();
  });
  ipcMain.handle('mmd:set-startup', () => {
    if (!app.isPackaged) return;
    try { app.setLoginItemSettings({ openAtLogin: false }); } catch {}
  });
  ipcMain.handle('mmd:tray-sync', (_event, state) => {
    if (!state || typeof state !== 'object') return;
    currentTrayState = { title: String(state.title || 'NEXA MUSIC'), artist: String(state.artist || ''), isPlaying: Boolean(state.isPlaying), windowMode: state.windowMode || 'full' };
    rebuildTrayMenu();
  });
  ipcMain.handle('mmd:pick-music-folder', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return { canceled: true, files: [] };
    const result = await dialog.showOpenDialog(mainWindow, { title: 'Select Windows Music Folder', properties: ['openDirectory'] });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true, files: [] };
    const folderPath = result.filePaths[0];
    const files = [];
    await scanAudioRefsRecursively(folderPath, folderPath, 0, files);
    return { canceled: false, folderPath, files };
  });
  ipcMain.handle('mmd:pick-music-files', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return { canceled: true, files: [] };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Local Audio Files',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Audio Files', extensions: ['mp3', 'wav', 'flac', 'ogg', 'm4a'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true, files: [] };
    const files = [];
    for (const filePath of result.filePaths.slice(0, MAX_SCAN_FILES)) {
      const ref = await buildDiskFileRef(filePath, null);
      if (ref) files.push(ref);
    }
    return { canceled: false, files };
  });
  ipcMain.handle('mmd:consume-open-files', () => {
    const queued = [...pendingOpenFiles];
    pendingOpenFiles = [];
    return queued;
  });
  ipcMain.handle('mmd:read-local-lyrics', async (_event, audioFilePath) => {
    if (!audioFilePath || typeof audioFilePath !== 'string') return { found: false, lrcText: null, source: null };
    try {
      const resolvedAudio = path.resolve(audioFilePath);
      const dir = path.dirname(resolvedAudio);
      const ext = path.extname(resolvedAudio).toLowerCase();
      const stem = path.basename(resolvedAudio, ext);
      const directCandidate = path.join(dir, \`\${stem}.lrc\`);
      if (fs.existsSync(directCandidate) && fs.statSync(directCandidate).isFile()) {
        const stat = await fsp.stat(directCandidate);
        if (stat.size > 0 && stat.size <= 512 * 1024) {
          const lrcText = await fsp.readFile(directCandidate, 'utf8');
          if (lrcText.trim()) return { found: true, lrcText, source: 'sidecar', filePath: directCandidate };
        }
      }
      return { found: false, lrcText: null, source: null };
    } catch {
      return { found: false, lrcText: null, source: null };
    }
  });
  ipcMain.handle('mmd:fetch-online-lyrics', async (_event, payload) => {
    try {
      const title = String(payload?.title || '').trim();
      const artist = String(payload?.artist || '').trim();
      if (!title) return { found: false, syncedLyrics: null, plainLyrics: null };
      const q = artist && artist.toLowerCase() !== 'unknown artist' ? \`\${artist} \${title}\` : title;
      const res = await net.fetch(\`https://lrclib.net/api/search?\${new URLSearchParams({ q }).toString()}\`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return { found: false, syncedLyrics: null, plainLyrics: null };
      const list = await res.json();
      const hit = Array.isArray(list) ? list.find((i) => i?.syncedLyrics) || list.find((i) => i?.plainLyrics) : null;
      if (!hit) return { found: false, syncedLyrics: null, plainLyrics: null };
      return { found: true, syncedLyrics: hit.syncedLyrics || null, plainLyrics: hit.plainLyrics || null };
    } catch {
      return { found: false, syncedLyrics: null, plainLyrics: null };
    }
  });
  const MAX_LOCAL_AUDIO_BYTES = 32 * 1024 * 1024;
  ipcMain.handle('mmd:read-audio-base64', async (_event, audioFilePath) => {
    if (!audioFilePath || typeof audioFilePath !== 'string') return { ok: false, error: 'Invalid audio path.' };
    try {
      const resolved = path.resolve(audioFilePath);
      const mimeType = SUPPORTED_EXTENSIONS[path.extname(resolved).toLowerCase()];
      if (!mimeType) return { ok: false, error: 'Unsupported audio format.' };
      const stat = await fsp.stat(resolved);
      if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_LOCAL_AUDIO_BYTES) {
        return { ok: false, error: 'Audio file unavailable or exceeds 32 MB limit.' };
      }
      const buffer = await fsp.readFile(resolved);
      return { ok: true, base64: buffer.toString('base64'), mimeType, size: stat.size };
    } catch {
      return { ok: false, error: 'Failed to read audio file.' };
    }
  });
}

function createMainWindow() {
  const iconPath = resolveAppIconPath();
  mainWindow = new BrowserWindow({
    title: 'NEXA MUSIC',
    width: 1200,
    height: 780,
    minWidth: 920,
    minHeight: 620,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    show: false,
    autoHideMenuBar: true,
    icon: iconPath || createAppIconImage(256),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  mainWindow.once('ready-to-show', () => { mainWindow?.setIgnoreMouseEvents(false); mainWindow?.show(); });
  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingOpenFiles.length > 0 && mainWindow && !mainWindow.isDestroyed()) {
      const batch = [...pendingOpenFiles];
      pendingOpenFiles = [];
      mainWindow.webContents.send('mmd:open-files', batch);
    }
  });
  mainWindow.on('maximize', emitWindowState);
  mainWindow.on('unmaximize', emitWindowState);
  mainWindow.on('enter-full-screen', emitWindowState);
  mainWindow.on('leave-full-screen', emitWindowState);
  mainWindow.on('close', () => { isQuitting = true; tray?.destroy(); tray = null; app.quit(); });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL || (process.argv.includes('--dev') ? 'http://localhost:3000' : '');
  if (devServerUrl) mainWindow.loadURL(devServerUrl);
  else mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
}

app.on('second-instance', (_event, commandLine) => {
  showAndFocusWindow();
  const openedPaths = extractAudioPathsFromArgv(commandLine);
  if (openedPaths.length > 0) void queueOpenWithPaths(openedPaths);
});

app.whenReady().then(async () => {
  if (app.isPackaged) {
    try { app.setLoginItemSettings({ openAtLogin: false }); } catch {}
  }
  registerMediaProtocol();
  registerIpcHandlers();
  const initialPaths = extractAudioPathsFromArgv(process.argv);
  if (initialPaths.length > 0) await queueOpenWithPaths(initialPaths);
  createMainWindow();
  setupSystemTray();
  registerGlobalMediaKeys();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    else showAndFocusWindow();
  });
});

app.on('will-quit', () => { globalShortcut.unregisterAll(); tray?.destroy(); tray = null; });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') { isQuitting = true; tray?.destroy(); tray = null; app.quit(); } });
`;

export const ELECTRON_PRELOAD_CJS = `const { contextBridge, ipcRenderer } = require('electron');

const nexaElectronApi = {
  platform: process.platform,
  isElectron: true,
  minimize: () => ipcRenderer.invoke('mmd:window-minimize'),
  maximizeOrRestore: () => ipcRenderer.invoke('mmd:window-maximize-toggle'),
  close: (options) => ipcRenderer.invoke('mmd:window-close', options),
  getWindowState: () => ipcRenderer.invoke('mmd:window-get-state'),
  setWindowMode: (mode, options) => ipcRenderer.invoke('mmd:window-set-mode', mode, options),
  setIgnoreMouseEvents: (ignore) => ipcRenderer.invoke('mmd:set-ignore-mouse', Boolean(ignore)),
  resizeMiniIsland: (expanded) => ipcRenderer.invoke('mmd:island-resize', expanded),
  moveWindowBy: (deltaX, deltaY) => ipcRenderer.invoke('mmd:window-move-by', deltaX, deltaY),
  setAlwaysOnTop: (flag) => ipcRenderer.invoke('mmd:window-always-on-top', flag),
  setLaunchOnStartup: (enabled) => ipcRenderer.invoke('mmd:set-startup', enabled),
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
  pickMusicFolder: () => ipcRenderer.invoke('mmd:pick-music-folder'),
  pickMusicFiles: () => ipcRenderer.invoke('mmd:pick-music-files'),
  consumeOpenFiles: () => ipcRenderer.invoke('mmd:consume-open-files'),
  onOpenFiles: (listener) => {
    const wrapped = (_event, files) => listener(files);
    ipcRenderer.on('mmd:open-files', wrapped);
    return () => ipcRenderer.removeListener('mmd:open-files', wrapped);
  },
  readLocalLyrics: (filePath) => ipcRenderer.invoke('mmd:read-local-lyrics', filePath),
  fetchOnlineLyrics: (payload) => ipcRenderer.invoke('mmd:fetch-online-lyrics', payload),
  readAudioBase64: (filePath) => ipcRenderer.invoke('mmd:read-audio-base64', filePath),
};

contextBridge.exposeInMainWorld('nexaElectron', nexaElectronApi);
contextBridge.exposeInMainWorld('mmdElectron', nexaElectronApi);
`;

export const GITHUB_ACTIONS_BUILD_WINDOWS_YML = `name: Build NEXA MUSIC Windows Desktop

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build-windows:
    runs-on: windows-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up Node.js 22
        uses: actions/setup-node@v4
        with:
          node-version: '22'

      - name: Install dependencies
        run: npm install --legacy-peer-deps

      - name: Generate Windows app icon
        run: npm run generate-icon

      - name: Build frontend
        run: npm run build

      - name: Build Windows NSIS installer
        run: npx electron-builder --win nsis --x64 --publish never

      - name: Upload Windows installer artifact
        uses: actions/upload-artifact@v4
        with:
          name: NEXA-MUSIC-Windows
          path: release/*.exe
          if-no-files-found: error
`;

export function transformPackageJsonForWindowsZip(rawPackageJson: string): string {
  try {
    const pkg = JSON.parse(rawPackageJson) as Record<string, unknown>;
    pkg.name = 'nexa-music';
    pkg.productName = 'NEXA MUSIC';
    pkg.description =
      'NEXA MUSIC — Dark Glassmorphic Music Player for Web & Windows Desktop';
    pkg.author = 'NEXA MUSIC';
    pkg.main = 'electron/main.cjs';

    const scripts = (pkg.scripts as Record<string, string>) || {};
    pkg.scripts = {
      ...scripts,
      dev: 'vite --port=3000 --host=0.0.0.0',
      build: 'vite build',
      'generate-icon': 'node scripts/generate-icon.mjs',
      'electron:dev': 'electron . --dev',
      'electron:build':
        'npm run generate-icon && npm run build && npx electron-builder --win nsis --x64 --publish never',
    };

    const existingDeps = (pkg.dependencies as Record<string, string>) || {};
    const existingDevDeps = (pkg.devDependencies as Record<string, string>) || {};
    pkg.dependencies = {};
    pkg.devDependencies = {
      ...existingDeps,
      ...existingDevDeps,
      electron: '^33.2.0',
      'electron-builder': '^25.1.8',
    };

    pkg.build = {
      appId: 'com.nexamusic.player',
      productName: 'NEXA MUSIC',
      copyright: 'Copyright © 2026 NEXA MUSIC',
      asar: true,
      directories: {
        output: 'release',
      },
      files: ['dist/**/*', 'electron/*.cjs', 'build/icon.ico', 'package.json'],
      extraResources: [
        {
          from: 'build/icon.ico',
          to: 'icon.ico',
        },
      ],
      fileAssociations: [
        {
          ext: ['mp3', 'wav', 'flac', 'ogg', 'm4a'],
          name: 'NEXA MUSIC Audio File',
          role: 'Viewer',
        },
      ],
      win: {
        icon: 'build/icon.ico',
        target: [{ target: 'nsis', arch: ['x64'] }],
        artifactName: '${productName}-Setup-${version}-${arch}.${ext}',
      },
      nsis: {
        oneClick: false,
        perMachine: false,
        allowToChangeInstallationDirectory: true,
        createDesktopShortcut: true,
        createStartMenuShortcut: true,
        shortcutName: 'NEXA MUSIC',
        installerIcon: 'build/icon.ico',
        uninstallerIcon: 'build/icon.ico',
        installerHeaderIcon: 'build/icon.ico',
        deleteAppDataOnUninstall: false,
      },
    };

    return JSON.stringify(pkg, null, 2);
  } catch {
    return rawPackageJson;
  }
}

export async function buildWindowsSourceZipBlob(
  rawFiles: Record<string, string>
): Promise<Blob> {
  const zip = new JSZip();
  const writtenPaths = new Set<string>();

  for (const [rawPath, content] of Object.entries(rawFiles)) {
    if (typeof content !== 'string') continue;
    const normalizedPath = rawPath.replace(/^\/+/, '');
    if (!normalizedPath) continue;

    if (normalizedPath === 'package.json') {
      zip.file(normalizedPath, transformPackageJsonForWindowsZip(content));
    } else {
      zip.file(normalizedPath, content);
    }
    writtenPaths.add(normalizedPath);
  }

  if (!writtenPaths.has('electron/main.cjs')) {
    zip.file('electron/main.cjs', ELECTRON_MAIN_CJS);
  }
  if (!writtenPaths.has('electron/preload.cjs')) {
    zip.file('electron/preload.cjs', ELECTRON_PRELOAD_CJS);
  }
  if (!writtenPaths.has('.github/workflows/build-windows.yml')) {
    zip.file('.github/workflows/build-windows.yml', GITHUB_ACTIONS_BUILD_WINDOWS_YML);
  }

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
