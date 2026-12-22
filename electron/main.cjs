const {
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

// Register privileged custom streaming protocol BEFORE app.whenReady()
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
  return `nexa-media://local/?path=${encodeURIComponent(filePath)}`;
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
      ? `${path.basename(rootDir)}/${path.relative(rootDir, filePath).split(path.sep).join('/')}`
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
    app.isPackaged && process.resourcesPath
      ? path.join(process.resourcesPath, 'icon.ico')
      : null,
    path.join(__dirname, '../build/icon.ico'),
    path.join(app.getAppPath(), 'build/icon.ico'),
    process.resourcesPath ? path.join(process.resourcesPath, 'icon.ico') : null,
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function createAppIconImage(targetSize) {
  const iconPath = resolveAppIconPath();
  if (iconPath) {
    try {
      const img = nativeImage.createFromPath(iconPath);
      if (!img.isEmpty()) {
        return targetSize ? img.resize({ width: targetSize, height: targetSize }) : img;
      }
    } catch {
      // Fall back to inline SVG icon
    }
  }
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">',
    '<defs>',
    '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#111827"/><stop offset="100%" stop-color="#05080f"/></linearGradient>',
    '<linearGradient id="nexa" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#30e88d"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient>',
    '</defs>',
    '<rect x="3" y="3" width="58" height="58" rx="15" fill="url(#bg)" stroke="#ffffff" stroke-opacity="0.16" stroke-width="2"/>',
    '<path d="M19 45V19L40 45V19" fill="none" stroke="url(#nexa)" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>',
    '<path d="M47 26V38M52 29.5V34.5" stroke="url(#nexa)" stroke-width="3.6" stroke-linecap="round"/>',
    '</svg>',
  ].join('');
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  const fallback = nativeImage.createFromDataURL(dataUrl);
  return targetSize ? fallback.resize({ width: targetSize, height: targetSize }) : fallback;
}

function showAndFocusWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

function rebuildTrayMenu() {
  if (!tray) return;
  const trackLabel = currentTrayState.artist
    ? `${currentTrayState.title} — ${currentTrayState.artist}`
    : currentTrayState.title;
  tray.setToolTip(`NEXA MUSIC · ${trackLabel}`);

  const contextMenu = Menu.buildFromTemplate([
    { label: trackLabel.slice(0, 64), enabled: false },
    { type: 'separator' },
    {
      label: currentTrayState.isPlaying ? 'Pause' : 'Play',
      click: () => sendMediaCommand('toggle-play'),
    },
    {
      label: 'Next Track',
      click: () => sendMediaCommand('next-track'),
    },
    {
      label: 'Previous Track',
      click: () => sendMediaCommand('prev-track'),
    },
    { type: 'separator' },
    {
      label: 'Show NEXA MUSIC',
      click: () => {
        showAndFocusWindow();
        sendMediaCommand('show-full');
      },
    },
    {
      label: 'Compact Mini Player',
      click: () => {
        showAndFocusWindow();
        sendMediaCommand('open-mini');
      },
    },
    {
      label: 'Floating Mini Island',
      click: () => {
        showAndFocusWindow();
        sendMediaCommand('open-island');
      },
    },
    { type: 'separator' },
    {
      label: 'Exit',
      click: () => {
        isQuitting = true;
        tray?.destroy();
        tray = null;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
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
  if (typeof options?.alwaysOnTop === 'boolean') {
    currentAlwaysOnTop = options.alwaysOnTop;
  }

  if (prevMode === 'full' && mode !== 'full' && !mainWindow.isFullScreen()) {
    lastFullBounds = mainWindow.getBounds();
  }

  const display = screen.getDisplayMatching(mainWindow.getBounds());
  const { workArea } = display;

  if (mode === 'fullscreen') {
    mainWindow.setIgnoreMouseEvents(false);
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setResizable(true);
    mainWindow.setFullScreen(true);
    emitWindowState();
    return;
  }

  if (mainWindow.isFullScreen()) {
    mainWindow.setFullScreen(false);
  }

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
    // Enable click-through on transparent areas around Mini Player card
    mainWindow.setIgnoreMouseEvents(true, { forward: true });
    emitWindowState();
    return;
  }

  if (mode === 'island') {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    // Fixed transparent window size (460x290) so CSS expand/collapse is silky smooth with zero OS resize flicker
    const width = 460;
    const height = 290;
    const x = workArea.x + Math.round((workArea.width - width) / 2);
    const y = workArea.y + 8;
    mainWindow.setMinimumSize(460, 290);
    mainWindow.setResizable(false);
    mainWindow.setBounds({ x, y, width, height }, true);
    mainWindow.setAlwaysOnTop(currentAlwaysOnTop, 'screen-saver');
    // Enable click-through on transparent areas around Mini Island capsule
    mainWindow.setIgnoreMouseEvents(true, { forward: true });
    emitWindowState();
    return;
  }

  // Full Application Mode: always disable click-through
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
      // Ignore if claimed by OS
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
        if (process.platform === 'win32' && /^\/[A-Za-z]:/.test(filePath)) {
          filePath = filePath.slice(1);
        }
      }
      if (!filePath) {
        return new Response('Missing media file path', { status: 400 });
      }
      const ext = path.extname(filePath).toLowerCase();
      if (!SUPPORTED_EXTENSIONS[ext]) {
        return new Response('Unsupported audio format', { status: 403 });
      }
      const fileUrl = pathToFileURL(filePath).toString();
      return net.fetch(fileUrl, { headers: request.headers });
    } catch {
      return new Response('Failed to stream audio file', { status: 500 });
    }
  });
}

function registerIpcHandlers() {
  ipcMain.handle('mmd:window-minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });

  ipcMain.handle('mmd:window-maximize-toggle', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    if (mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(false);
      emitWindowState();
      return false;
    }
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
    emitWindowState();
    return mainWindow.isMaximized();
  });

  // Close button (X) always fully quits the app immediately (never hides to tray)
  ipcMain.handle('mmd:window-close', () => {
    isQuitting = true;
    tray?.destroy();
    tray = null;
    app.quit();
  });

  ipcMain.handle('mmd:window-get-state', () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { isMaximized: false, isFullScreen: false, isAlwaysOnTop: false };
    }
    return {
      isMaximized: mainWindow.isMaximized(),
      isFullScreen: mainWindow.isFullScreen(),
      isAlwaysOnTop: mainWindow.isAlwaysOnTop(),
    };
  });

  ipcMain.handle('mmd:window-set-mode', (_event, mode, options) => {
    applyNativeWindowMode(mode, options);
  });

  ipcMain.handle('mmd:set-ignore-mouse', (_event, ignore) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (currentMode !== 'mini' && currentMode !== 'island') {
      mainWindow.setIgnoreMouseEvents(false);
      return;
    }
    if (ignore) {
      mainWindow.setIgnoreMouseEvents(true, { forward: true });
    } else {
      mainWindow.setIgnoreMouseEvents(false);
    }
  });

  // Island stays fixed at 460x290 in Electron; no-op handler retained for bridge compatibility
  ipcMain.handle('mmd:island-resize', () => {});

  ipcMain.handle('mmd:window-move-by', (_event, deltaX, deltaY) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const bounds = mainWindow.getBounds();
    mainWindow.setPosition(
      Math.round(bounds.x + (Number(deltaX) || 0)),
      Math.round(bounds.y + (Number(deltaY) || 0))
    );
  });

  ipcMain.handle('mmd:window-always-on-top', (_event, flag) => {
    currentAlwaysOnTop = Boolean(flag);
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (currentMode === 'mini' || currentMode === 'island') {
      mainWindow.setAlwaysOnTop(currentAlwaysOnTop, 'screen-saver');
    } else {
      mainWindow.setAlwaysOnTop(false);
    }
    emitWindowState();
  });

  // NEXA MUSIC is never registered in Windows Startup
  ipcMain.handle('mmd:set-startup', () => {
    if (!app.isPackaged) return;
    try {
      app.setLoginItemSettings({ openAtLogin: false });
    } catch {
      // Ignore on unsupported platforms
    }
  });

  ipcMain.handle('mmd:tray-sync', (_event, state) => {
    if (!state || typeof state !== 'object') return;
    currentTrayState = {
      title: String(state.title || 'NEXA MUSIC'),
      artist: String(state.artist || ''),
      isPlaying: Boolean(state.isPlaying),
      windowMode: state.windowMode || 'full',
    };
    rebuildTrayMenu();
  });

  // Lightweight folder scanner returning disk references (never copies/reads full file buffers)
  ipcMain.handle('mmd:pick-music-folder', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { canceled: true, files: [] };
    }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Windows Music Folder',
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true, files: [] };
    }
    const folderPath = result.filePaths[0];
    const files = [];
    await scanAudioRefsRecursively(folderPath, folderPath, 0, files);
    return { canceled: false, folderPath, files };
  });

  // Lightweight file picker returning disk references (never copies/reads full file buffers)
  ipcMain.handle('mmd:pick-music-files', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { canceled: true, files: [] };
    }
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Local Audio Files',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Audio Files',
          extensions: ['mp3', 'wav', 'flac', 'ogg', 'm4a'],
        },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true, files: [] };
    }
    const files = [];
    for (const filePath of result.filePaths.slice(0, MAX_SCAN_FILES)) {
      const ref = await buildDiskFileRef(filePath, null);
      if (ref) files.push(ref);
    }
    return { canceled: false, files };
  });

  // Open With support: let renderer claim any files passed on startup
  ipcMain.handle('mmd:consume-open-files', () => {
    const queued = [...pendingOpenFiles];
    pendingOpenFiles = [];
    return queued;
  });

  // ---------- Tier 1 Offline Local Lyrics Helpers (Sidecar .lrc + ID3 USLT/SYLT + Vorbis LYRICS) ----------
  function formatMsToLrc(ms) {
    const safeSec = Math.max(0, (Number(ms) || 0) / 1000);
    const mins = Math.floor(safeSec / 60);
    const secs = Math.floor(safeSec % 60);
    const centis = Math.floor((safeSec - Math.floor(safeSec)) * 100);
    return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}]`;
  }

  function decodeId3Bytes(buf, encoding) {
    if (!buf || buf.length === 0) return '';
    if (encoding === 3) return buf.toString('utf8');
    if (encoding === 0) return buf.toString('latin1');
    if (encoding === 1) {
      let start = 0;
      let bigEndian = false;
      if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
        bigEndian = true;
        start = 2;
      } else if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
        start = 2;
      }
      const slice = buf.subarray(start);
      if (!bigEndian) return slice.toString('utf16le');
      const swapped = Buffer.alloc(slice.length - (slice.length % 2));
      for (let i = 0; i + 1 < slice.length; i += 2) {
        swapped[i] = slice[i + 1];
        swapped[i + 1] = slice[i];
      }
      return swapped.toString('utf16le');
    }
    if (encoding === 2) {
      const swapped = Buffer.alloc(buf.length - (buf.length % 2));
      for (let i = 0; i + 1 < buf.length; i += 2) {
        swapped[i] = buf[i + 1];
        swapped[i + 1] = buf[i];
      }
      return swapped.toString('utf16le');
    }
    return buf.toString('utf8');
  }

  function findTerminatorOffset(buf, start, isWide) {
    if (isWide) {
      for (let i = start; i + 1 < buf.length; i += 2) {
        if (buf[i] === 0 && buf[i + 1] === 0) return i;
      }
      return -1;
    }
    for (let i = start; i < buf.length; i++) {
      if (buf[i] === 0) return i;
    }
    return -1;
  }

  function extractId3Lyrics(buf) {
    if (buf.length < 10 || buf.toString('latin1', 0, 3) !== 'ID3') return null;
    const majorVer = buf[3];
    if (majorVer !== 3 && majorVer !== 4) return null;
    const tagSize =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    const limit = Math.min(buf.length, 10 + tagSize);

    let offset = 10;
    let usltLyrics = null;
    let syltLyrics = null;

    while (offset + 10 <= limit) {
      const frameId = buf.toString('latin1', offset, offset + 4);
      if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

      const frameSize =
        majorVer === 4
          ? ((buf[offset + 4] & 0x7f) << 21) |
            ((buf[offset + 5] & 0x7f) << 14) |
            ((buf[offset + 6] & 0x7f) << 7) |
            (buf[offset + 7] & 0x7f)
          : buf.readUInt32BE(offset + 4);

      if (frameSize <= 0 || offset + 10 + frameSize > limit) break;
      const body = buf.subarray(offset + 10, offset + 10 + frameSize);

      if (frameId === 'SYLT' && body.length > 6 && !syltLyrics) {
        const encoding = body[0];
        const tsFormat = body[4]; // 2 = milliseconds
        const isWide = encoding === 1 || encoding === 2;
        const termIdx = findTerminatorOffset(body, 6, isWide);
        let pos = termIdx >= 0 ? termIdx + (isWide ? 2 : 1) : 6;
        const lines = [];
        while (pos < body.length) {
          const textEnd = findTerminatorOffset(body, pos, isWide);
          if (textEnd < 0 || textEnd + (isWide ? 2 : 1) + 4 > body.length) break;
          const lineText = decodeId3Bytes(body.subarray(pos, textEnd), encoding)
            .replace(/\0/g, '')
            .replace(/\r?\n/g, ' ')
            .trim();
          const tsOffset = textEnd + (isWide ? 2 : 1);
          const tsVal = body.readUInt32BE(tsOffset);
          pos = tsOffset + 4;
          if (lineText && tsFormat === 2) {
            lines.push(`${formatMsToLrc(tsVal)} ${lineText}`);
          }
        }
        if (lines.length > 0) syltLyrics = lines.join('\n');
      } else if (frameId === 'USLT' && body.length > 4 && !usltLyrics) {
        const encoding = body[0];
        const isWide = encoding === 1 || encoding === 2;
        const termIdx = findTerminatorOffset(body, 4, isWide);
        const textStart = termIdx >= 0 ? termIdx + (isWide ? 2 : 1) : 4;
        const text = decodeId3Bytes(body.subarray(textStart), encoding)
          .replace(/\0/g, '')
          .trim();
        if (text) usltLyrics = text;
      }

      offset += 10 + frameSize;
    }

    return syltLyrics || usltLyrics || null;
  }

  function extractVorbisCommentsLyrics(buf, startOffset) {
    if (startOffset + 8 > buf.length) return null;
    const vendorLen = buf.readUInt32LE(startOffset);
    let pos = startOffset + 4 + vendorLen;
    if (pos + 4 > buf.length) return null;
    const commentCount = buf.readUInt32LE(pos);
    pos += 4;
    let synced = null;
    let unsynced = null;
    for (let i = 0; i < Math.min(commentCount, 256); i++) {
      if (pos + 4 > buf.length) break;
      const len = buf.readUInt32LE(pos);
      pos += 4;
      if (len <= 0 || pos + len > buf.length) break;
      const comment = buf.toString('utf8', pos, pos + len);
      pos += len;
      const eqIdx = comment.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = comment.slice(0, eqIdx).trim().toUpperCase();
      const val = comment.slice(eqIdx + 1).trim();
      if (!val) continue;
      if (key === 'SYNCEDLYRICS' || (key === 'LYRICS' && /\[\d{1,3}:\d{2}/.test(val))) {
        synced = val;
      } else if (key === 'LYRICS' || key === 'UNSYNCEDLYRICS') {
        unsynced = val;
      }
    }
    return synced || unsynced || null;
  }

  function extractEmbeddedLyricsFromBuffer(buf, ext) {
    if (!buf || buf.length < 16) return null;
    if (ext === '.mp3' || buf.toString('latin1', 0, 3) === 'ID3') {
      return extractId3Lyrics(buf);
    }
    if (buf.toString('latin1', 0, 4) === 'fLaC') {
      let pos = 4;
      while (pos + 4 <= buf.length) {
        const headerByte = buf[pos];
        const isLast = (headerByte & 0x80) !== 0;
        const blockType = headerByte & 0x7f;
        const blockLen = (buf[pos + 1] << 16) | (buf[pos + 2] << 8) | buf[pos + 3];
        pos += 4;
        if (pos + blockLen > buf.length) break;
        if (blockType === 4) {
          const found = extractVorbisCommentsLyrics(buf.subarray(pos, pos + blockLen), 0);
          if (found) return found;
        }
        pos += blockLen;
        if (isLast) break;
      }
    }
    if (buf.toString('latin1', 0, 4) === 'OggS') {
      const marker = Buffer.from([0x03, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]); // \x03vorbis
      const idx = buf.indexOf(marker);
      if (idx >= 0) {
        return extractVorbisCommentsLyrics(buf, idx + marker.length);
      }
    }
    return null;
  }

  function cleanOnlineQuery(raw) {
    return String(raw || '')
      .replace(/\.(mp3|wav|flac|ogg|m4a)$/i, '')
      .replace(/\b(?:www\.)?[a-z0-9-]+\.(?:ir|com|net|org|co|io|me|info)\b/gi, '')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\(([^)]*(official|audio|video|lyric|hq|hd|visualizer|320|128|kbps|remix|remaster|music)[^)]*)\)/gi, ' ')
      .replace(/\b(320|128|192|256)\s*kbps?\b/gi, ' ')
      .replace(/[_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Tier 1 Lyrics (100% Offline): Sidecar .lrc next to audio file + embedded ID3 USLT/SYLT & Vorbis LYRICS
  ipcMain.handle('mmd:read-local-lyrics', async (_event, audioFilePath) => {
    if (!audioFilePath || typeof audioFilePath !== 'string') {
      return { found: false, lrcText: null, source: null };
    }
    try {
      const resolvedAudio = path.resolve(audioFilePath);
      const dir = path.dirname(resolvedAudio);
      const ext = path.extname(resolvedAudio).toLowerCase();
      const stem = path.basename(resolvedAudio, ext);

      // 1A. Sidecar .lrc right next to the audio file
      const directCandidate = path.join(dir, `${stem}.lrc`);
      let matchedLrcPath = null;
      if (fs.existsSync(directCandidate) && fs.statSync(directCandidate).isFile()) {
        matchedLrcPath = directCandidate;
      } else {
        try {
          const entries = await fsp.readdir(dir, { withFileTypes: true });
          const targetLower = `${stem}.lrc`.toLowerCase();
          const found = entries.find(
            (entry) => entry.isFile() && entry.name.toLowerCase() === targetLower
          );
          if (found) matchedLrcPath = path.join(dir, found.name);
        } catch {
          // Ignore directory scan errors
        }
      }

      if (matchedLrcPath) {
        const stat = await fsp.stat(matchedLrcPath);
        if (stat.size > 0 && stat.size <= 512 * 1024) {
          const lrcText = await fsp.readFile(matchedLrcPath, 'utf8');
          if (lrcText.trim()) {
            return { found: true, lrcText, source: 'sidecar', filePath: matchedLrcPath };
          }
        }
      }

      // 1B. Embedded audio metadata tags (ID3 USLT/SYLT, FLAC/OGG Vorbis LYRICS)
      if (SUPPORTED_EXTENSIONS[ext] && fs.existsSync(resolvedAudio)) {
        const handle = await fsp.open(resolvedAudio, 'r');
        try {
          const stat = await handle.stat();
          const readLen = Math.min(stat.size, 512 * 1024);
          if (readLen > 16) {
            const headerBuf = Buffer.alloc(readLen);
            await handle.read(headerBuf, 0, readLen, 0);
            const embedded = extractEmbeddedLyricsFromBuffer(headerBuf, ext);
            if (embedded && embedded.trim()) {
              return { found: true, lrcText: embedded, source: 'embedded', filePath: resolvedAudio };
            }
          }
        } finally {
          await handle.close();
        }
      }

      return { found: false, lrcText: null, source: null };
    } catch {
      return { found: false, lrcText: null, source: null };
    }
  });

  // Tier 2 Lyrics (Free Zero-API-Key Online Lookup via Electron net.fetch; silent fail if offline)
  ipcMain.handle('mmd:fetch-online-lyrics', async (_event, payload) => {
    try {
      const cleanTitle = cleanOnlineQuery(payload?.title);
      const cleanArtist = cleanOnlineQuery(payload?.artist);
      const cleanAlbum = cleanOnlineQuery(payload?.album);
      const durationSec =
        typeof payload?.duration === 'number' && Number.isFinite(payload.duration) && payload.duration > 0
          ? Math.round(payload.duration)
          : 0;

      if (!cleanTitle) {
        return { found: false, syncedLyrics: null, plainLyrics: null };
      }

      const hasRealArtist =
        cleanArtist.length > 0 && cleanArtist.toLowerCase() !== 'unknown artist';
      const hasRealAlbum =
        cleanAlbum.length > 0 &&
        cleanAlbum.toLowerCase() !== 'local library' &&
        cleanAlbum.toLowerCase() !== 'unknown album';

      const fetchJsonWithTimeout = async (url) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 6000);
        try {
          const res = await net.fetch(url, {
            headers: { Accept: 'application/json', 'User-Agent': 'NEXA-MUSIC/1.0' },
            signal: controller.signal,
          });
          if (!res.ok) return null;
          return await res.json();
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      };

      // 2A. Exact /api/get
      if (hasRealArtist) {
        const params = new URLSearchParams({
          track_name: cleanTitle,
          artist_name: cleanArtist,
        });
        if (hasRealAlbum) params.set('album_name', cleanAlbum);
        if (durationSec > 0) params.set('duration', String(durationSec));
        const exact = await fetchJsonWithTimeout(
          `https://lrclib.net/api/get?${params.toString()}`
        );
        if (exact && (exact.syncedLyrics || exact.plainLyrics)) {
          return {
            found: true,
            syncedLyrics: typeof exact.syncedLyrics === 'string' ? exact.syncedLyrics.trim() : null,
            plainLyrics: typeof exact.plainLyrics === 'string' ? exact.plainLyrics.trim() : null,
          };
        }
      }

      // 2B. Fallback /api/search
      const q = hasRealArtist ? `${cleanArtist} ${cleanTitle}` : cleanTitle;
      const list = await fetchJsonWithTimeout(
        `https://lrclib.net/api/search?${new URLSearchParams({ q }).toString()}`
      );
      if (Array.isArray(list) && list.length > 0) {
        let best = null;
        let bestScore = -Infinity;
        const normTitle = cleanTitle.toLowerCase();
        const normArtist = cleanArtist.toLowerCase();
        for (const item of list) {
          const hasSynced = Boolean(item?.syncedLyrics && String(item.syncedLyrics).trim());
          const hasPlain = Boolean(item?.plainLyrics && String(item.plainLyrics).trim());
          if (!hasSynced && !hasPlain) continue;
          let score = hasSynced ? 100 : 25;
          const t = String(item.trackName || '').toLowerCase();
          const a = String(item.artistName || '').toLowerCase();
          if (t === normTitle) score += 45;
          else if (t.includes(normTitle) || normTitle.includes(t)) score += 20;
          if (hasRealArtist) {
            if (a === normArtist) score += 40;
            else if (a.includes(normArtist) || normArtist.includes(a)) score += 18;
          }
          if (durationSec > 0 && typeof item.duration === 'number' && item.duration > 0) {
            const diff = Math.abs(item.duration - durationSec);
            if (diff <= 3) score += 30;
            else if (diff <= 7) score += 15;
            else score -= Math.min(25, diff * 0.5);
          }
          if (score > bestScore) {
            bestScore = score;
            best = item;
          }
        }
        if (best) {
          return {
            found: true,
            syncedLyrics: typeof best.syncedLyrics === 'string' ? best.syncedLyrics.trim() : null,
            plainLyrics: typeof best.plainLyrics === 'string' ? best.plainLyrics.trim() : null,
          };
        }
      }

      return { found: false, syncedLyrics: null, plainLyrics: null };
    } catch {
      return { found: false, syncedLyrics: null, plainLyrics: null };
    }
  });

  // Safely read local audio file as base64 (capped at 32 MB for on-device offline Whisper decoding fallback)
  const MAX_LOCAL_AUDIO_BYTES = 32 * 1024 * 1024;
  ipcMain.handle('mmd:read-audio-base64', async (_event, audioFilePath) => {
    if (!audioFilePath || typeof audioFilePath !== 'string') {
      return { ok: false, error: 'Invalid audio file path.' };
    }
    try {
      const resolved = path.resolve(audioFilePath);
      const ext = path.extname(resolved).toLowerCase();
      const mimeType = SUPPORTED_EXTENSIONS[ext];
      if (!mimeType) {
        return { ok: false, error: 'Unsupported audio file format.' };
      }
      const stat = await fsp.stat(resolved);
      if (!stat.isFile() || stat.size <= 0) {
        return { ok: false, error: 'Audio file is unavailable on disk.' };
      }
      if (stat.size > MAX_LOCAL_AUDIO_BYTES) {
        return {
          ok: false,
          error: 'Audio file exceeds the 32 MB limit for on-device transcription.',
        };
      }
      const buffer = await fsp.readFile(resolved);
      return {
        ok: true,
        base64: buffer.toString('base64'),
        mimeType,
        size: stat.size,
      };
    } catch {
      return { ok: false, error: 'Unable to read audio file from disk.' };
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

  mainWindow.once('ready-to-show', () => {
    mainWindow?.setIgnoreMouseEvents(false);
    mainWindow?.show();
  });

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

  // Close always quits completely instead of leaving a hidden window or tray process
  mainWindow.on('close', () => {
    isQuitting = true;
    tray?.destroy();
    tray = null;
    app.quit();
  });

  const devServerUrl =
    process.env.VITE_DEV_SERVER_URL ||
    (process.argv.includes('--dev') ? 'http://localhost:3000' : '');
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.on('second-instance', (_event, commandLine) => {
  showAndFocusWindow();
  const openedPaths = extractAudioPathsFromArgv(commandLine);
  if (openedPaths.length > 0) {
    void queueOpenWithPaths(openedPaths);
  }
});

app.whenReady().then(async () => {
  // Explicitly ensure NEXA MUSIC is never registered in Windows Startup
  if (app.isPackaged) {
    try {
      app.setLoginItemSettings({ openAtLogin: false });
    } catch {
      // Ignore on unsupported platforms
    }
  }

  registerMediaProtocol();
  registerIpcHandlers();

  const initialPaths = extractAudioPathsFromArgv(process.argv);
  if (initialPaths.length > 0) {
    await queueOpenWithPaths(initialPaths);
  }

  createMainWindow();
  setupSystemTray();
  registerGlobalMediaKeys();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    } else {
      showAndFocusWindow();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  tray?.destroy();
  tray = null;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    isQuitting = true;
    tray?.destroy();
    tray = null;
    app.quit();
  }
});
