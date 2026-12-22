import { WindowMode } from '../types/player';

export type DesktopMediaCommand =
  | 'toggle-play'
  | 'next-track'
  | 'prev-track'
  | 'stop'
  | 'show-full'
  | 'open-mini'
  | 'open-island';

export interface DesktopTrayPlaybackState {
  title: string;
  artist: string;
  isPlaying: boolean;
  windowMode: WindowMode;
}

export interface DesktopWindowBounds {
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  resizable: boolean;
  anchor: 'center' | 'top-center' | 'bottom-right';
  alwaysOnTopRecommended: boolean;
}

/**
 * Lightweight disk file reference returned by Electron folder/file pickers & Open With.
 * Never copies or loads full audio file buffers into memory or IndexedDB.
 */
export interface DiskMediaFileRef {
  filePath: string;
  mediaUrl: string;
  name: string;
  relativePath: string;
  mimeType: string;
  size: number;
  lastModified: number;
}

export interface NativeScannedAudioFile {
  name: string;
  relativePath: string;
  mimeType: string;
  size: number;
  lastModified: number;
  filePath?: string;
  mediaUrl?: string;
  data?: ArrayBuffer | Uint8Array;
}

export interface NativePickResult {
  canceled: boolean;
  folderPath?: string;
  files: NativeScannedAudioFile[];
}

export interface DesktopWindowState {
  isMaximized: boolean;
  isFullScreen: boolean;
  isAlwaysOnTop: boolean;
}

/**
 * Low-level IPC contract exposed by electron/preload.cjs on `window.nexaElectron` & `window.mmdElectron`.
 */
export interface MMDElectronAPI {
  readonly platform: string;
  readonly isElectron: true;

  // Custom frameless window controls
  minimize: () => Promise<void>;
  maximizeOrRestore: () => Promise<boolean>;
  close: (options?: { minimizeToTray?: boolean }) => Promise<void>;
  getWindowState: () => Promise<DesktopWindowState>;

  // Native window modes, click-through hit testing, dragging & always-on-top
  setWindowMode: (
    mode: WindowMode,
    options?: {
      alwaysOnTop?: boolean;
      islandExpanded?: boolean;
      bounds?: DesktopWindowBounds;
    }
  ) => Promise<void>;
  setIgnoreMouseEvents?: (ignore: boolean) => Promise<void>;
  resizeMiniIsland: (expanded: boolean) => Promise<void>;
  moveWindowBy: (deltaX: number, deltaY: number) => Promise<void>;
  setAlwaysOnTop: (flag: boolean) => Promise<void>;
  setLaunchOnStartup: (enabled: boolean) => Promise<void>;

  // System tray & global media key bridge
  syncTrayState: (state: DesktopTrayPlaybackState) => Promise<void>;
  onMediaCommand: (
    listener: (command: DesktopMediaCommand) => void
  ) => () => void;
  onWindowStateChange: (
    listener: (state: DesktopWindowState) => void
  ) => () => void;

  // Native Windows file/folder pickers & Open With support (lightweight disk refs)
  pickMusicFolder: () => Promise<NativePickResult>;
  pickMusicFiles: () => Promise<NativePickResult>;
  consumeOpenFiles?: () => Promise<DiskMediaFileRef[]>;
  onOpenFiles?: (listener: (files: DiskMediaFileRef[]) => void) => () => void;

  // Zero-API-Key & Offline Lyrics IPC
  readLocalLyrics?: (filePath: string) => Promise<LocalLyricsResult>;
  fetchOnlineLyrics?: (
    payload: OnlineLyricsQuery
  ) => Promise<OnlineLyricsResult>;
  readAudioBase64?: (filePath: string) => Promise<AudioBase64Result>;
}

export interface LocalLyricsResult {
  found: boolean;
  lrcText: string | null;
  source: 'sidecar' | 'embedded' | null;
  filePath?: string;
}

export interface OnlineLyricsQuery {
  title: string;
  artist: string;
  album?: string;
  duration?: number;
}

export interface OnlineLyricsResult {
  found: boolean;
  syncedLyrics: string | null;
  plainLyrics: string | null;
}

export interface AudioBase64Result {
  ok: boolean;
  base64?: string;
  mimeType?: string;
  size?: number;
  error?: string;
}

declare global {
  interface Window {
    mmdElectron?: MMDElectronAPI;
    nexaElectron?: MMDElectronAPI;
  }
}

export interface MMDDesktopBridge {
  readonly isElectron: boolean;
  readonly runtimeName: 'electron' | 'browser';
  readonly platform: string;

  minimizeWindow: () => Promise<boolean>;
  maximizeOrRestoreWindow: () => Promise<boolean>;
  closeWindow: (minimizeToTray: boolean) => Promise<boolean>;
  applyWindowMode: (
    mode: WindowMode,
    options?: { alwaysOnTop?: boolean; islandExpanded?: boolean }
  ) => Promise<boolean>;
  setIgnoreMouseEvents: (ignore: boolean) => Promise<boolean>;
  resizeMiniIsland: (expanded: boolean) => Promise<boolean>;
  moveWindowBy: (deltaX: number, deltaY: number) => Promise<boolean>;
  setAlwaysOnTop: (flag: boolean) => Promise<boolean>;
  setLaunchOnStartup: (enabled: boolean) => Promise<boolean>;
  syncTrayState: (state: DesktopTrayPlaybackState) => Promise<boolean>;
  subscribeMediaCommands: (
    listener: (command: DesktopMediaCommand) => void
  ) => () => void;
  subscribeWindowState: (
    listener: (state: DesktopWindowState) => void
  ) => () => void;

  /**
   * Opens the native Electron folder dialog & returns lightweight disk references.
   * Returns `null` in browser preview so callers seamlessly trigger `<input webkitdirectory>`.
   */
  pickMusicFolderNative: () => Promise<DiskMediaFileRef[] | null>;
  /**
   * Opens the native Electron multi-file picker & returns lightweight disk references.
   * Returns `null` in browser preview so callers seamlessly trigger `<input type="file">`.
   */
  pickMusicFilesNative: () => Promise<DiskMediaFileRef[] | null>;
  /**
   * Claims any audio files launched via Windows "Open With" at startup.
   */
  consumeOpenFilesNative: () => Promise<DiskMediaFileRef[]>;
  /**
   * Subscribes to live "Open With" file events (e.g., second-instance launch).
   */
  subscribeOpenFiles: (
    listener: (files: DiskMediaFileRef[]) => void
  ) => () => void;

  /**
   * Checks for a sidecar .lrc file or embedded ID3/Vorbis lyrics on disk (Electron only).
   */
  readLocalLyrics: (filePath: string) => Promise<LocalLyricsResult>;
  /**
   * Fetches free zero-API-key LRCLIB lyrics via Electron net.fetch (returns null in browser mode so renderer fetches directly).
   */
  fetchOnlineLyrics: (
    payload: OnlineLyricsQuery
  ) => Promise<OnlineLyricsResult | null>;
  /**
   * Safely reads a local audio file as base64 for on-device Whisper decoding fallback (Electron only).
   */
  readAudioBase64: (filePath: string) => Promise<AudioBase64Result>;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
};

export function inferAudioMimeType(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot === -1) return 'application/octet-stream';
  const ext = fileName.slice(dot).toLowerCase();
  return MIME_BY_EXTENSION[ext] ?? 'application/octet-stream';
}

export function buildNexaMediaUrl(filePath: string): string {
  return `nexa-media://local/?path=${encodeURIComponent(filePath)}`;
}

/**
 * Pure deterministic native window dimensions for each NEXA MUSIC window mode.
 * Mini Island uses a fixed transparent 460x290 window with click-through margins.
 */
export function getNativeWindowBounds(
  mode: WindowMode,
  _islandExpanded = false
): DesktopWindowBounds {
  switch (mode) {
    case 'mini':
      return {
        width: 408,
        height: 276,
        minWidth: 360,
        minHeight: 224,
        resizable: false,
        anchor: 'bottom-right',
        alwaysOnTopRecommended: true,
      };
    case 'island':
      return {
        width: 460,
        height: 290,
        minWidth: 460,
        minHeight: 290,
        resizable: false,
        anchor: 'top-center',
        alwaysOnTopRecommended: true,
      };
    case 'fullscreen':
      return {
        width: 1280,
        height: 820,
        minWidth: 920,
        minHeight: 620,
        resizable: true,
        anchor: 'center',
        alwaysOnTopRecommended: false,
      };
    case 'full':
    default:
      return {
        width: 1200,
        height: 780,
        minWidth: 920,
        minHeight: 620,
        resizable: true,
        anchor: 'center',
        alwaysOnTopRecommended: false,
      };
  }
}

export function normalizeScannedDiskRefs(
  scanned: NativeScannedAudioFile[]
): DiskMediaFileRef[] {
  const refs: DiskMediaFileRef[] = [];
  for (const item of scanned) {
    if (!item?.name) continue;
    const filePath = (item.filePath || '').trim();
    const mediaUrl = (item.mediaUrl || '').trim() || (filePath ? buildNexaMediaUrl(filePath) : '');
    if (!filePath && !mediaUrl) continue;
    refs.push({
      filePath,
      mediaUrl,
      name: item.name,
      relativePath: item.relativePath || item.name,
      mimeType: item.mimeType || inferAudioMimeType(item.name),
      size: Number(item.size) || 0,
      lastModified: Number(item.lastModified) || Date.now(),
    });
  }
  return refs;
}

/**
 * Legacy helper retained for backward compatibility with unit tests converting raw buffers.
 */
export function convertScannedFilesToBrowserFiles(
  scanned: NativeScannedAudioFile[]
): File[] {
  return scanned.map((item) => {
    const mime = item.mimeType || inferAudioMimeType(item.name);
    let rawBytes: Uint8Array<ArrayBuffer>;
    if (!item.data) {
      rawBytes = new Uint8Array(new ArrayBuffer(0));
    } else if (item.data instanceof Uint8Array) {
      const copy = new Uint8Array(new ArrayBuffer(item.data.byteLength));
      copy.set(item.data);
      rawBytes = copy;
    } else {
      rawBytes = new Uint8Array(item.data.slice(0));
    }

    const file = new File([rawBytes], item.name, {
      type: mime,
      lastModified: item.lastModified || Date.now(),
    });

    if (item.relativePath) {
      try {
        Object.defineProperty(file, 'webkitRelativePath', {
          value: item.relativePath,
          configurable: true,
        });
      } catch {
        // Ignore if runtime freezes File prototype properties
      }
    }
    return file;
  });
}

export function detectElectronApi(
  globalObj:
    | { mmdElectron?: MMDElectronAPI; nexaElectron?: MMDElectronAPI }
    | undefined = typeof window !== 'undefined' ? window : undefined
): MMDElectronAPI | null {
  if (globalObj?.nexaElectron?.isElectron) {
    return globalObj.nexaElectron;
  }
  if (globalObj?.mmdElectron?.isElectron) {
    return globalObj.mmdElectron;
  }
  return null;
}

export function isDesktopAppEnvironment(
  win: Record<string, unknown> | undefined = typeof window !== 'undefined'
    ? (window as unknown as Record<string, unknown>)
    : undefined,
  userAgent: string = typeof navigator !== 'undefined'
    ? navigator.userAgent
    : ''
): boolean {
  return Boolean(
    win?.mmdElectron ||
      win?.nexaElectron ||
      userAgent.toLowerCase().includes('electron')
  );
}

/**
 * Factory creating a unified MMDDesktopBridge.
 * Automatically delegates to Electron IPC when `window.nexaElectron` or `window.mmdElectron` is present,
 * and falls back cleanly to no-op/in-viewport browser behavior in web preview.
 */
export function createDesktopBridge(
  electronApi: MMDElectronAPI | null = detectElectronApi()
): MMDDesktopBridge {
  const isElectron = Boolean(electronApi);
  const platform =
    electronApi?.platform ??
    (typeof navigator !== 'undefined' ? navigator.platform || 'web' : 'web');

  return {
    isElectron,
    runtimeName: isElectron ? 'electron' : 'browser',
    platform,

    async minimizeWindow(): Promise<boolean> {
      if (!electronApi) return false;
      try {
        await electronApi.minimize();
        return true;
      } catch {
        return false;
      }
    },

    async maximizeOrRestoreWindow(): Promise<boolean> {
      if (!electronApi) return false;
      try {
        await electronApi.maximizeOrRestore();
        return true;
      } catch {
        return false;
      }
    },

    async closeWindow(minimizeToTray: boolean): Promise<boolean> {
      if (!electronApi) return false;
      try {
        await electronApi.close({ minimizeToTray });
        return true;
      } catch {
        return false;
      }
    },

    async applyWindowMode(
      mode: WindowMode,
      options?: { alwaysOnTop?: boolean; islandExpanded?: boolean }
    ): Promise<boolean> {
      if (!electronApi) return false;
      try {
        const bounds = getNativeWindowBounds(
          mode,
          Boolean(options?.islandExpanded)
        );
        await electronApi.setWindowMode(mode, {
          alwaysOnTop: options?.alwaysOnTop,
          islandExpanded: options?.islandExpanded,
          bounds,
        });
        return true;
      } catch {
        return false;
      }
    },

    async setIgnoreMouseEvents(ignore: boolean): Promise<boolean> {
      if (!electronApi || typeof electronApi.setIgnoreMouseEvents !== 'function') {
        return false;
      }
      try {
        await electronApi.setIgnoreMouseEvents(Boolean(ignore));
        return true;
      } catch {
        return false;
      }
    },

    async resizeMiniIsland(expanded: boolean): Promise<boolean> {
      if (!electronApi) return false;
      try {
        await electronApi.resizeMiniIsland(expanded);
        return true;
      } catch {
        return false;
      }
    },

    async moveWindowBy(deltaX: number, deltaY: number): Promise<boolean> {
      if (!electronApi) return false;
      try {
        await electronApi.moveWindowBy(deltaX, deltaY);
        return true;
      } catch {
        return false;
      }
    },

    async setAlwaysOnTop(flag: boolean): Promise<boolean> {
      if (!electronApi) return false;
      try {
        await electronApi.setAlwaysOnTop(flag);
        return true;
      } catch {
        return false;
      }
    },

    async setLaunchOnStartup(enabled: boolean): Promise<boolean> {
      if (!electronApi) return false;
      try {
        await electronApi.setLaunchOnStartup(enabled);
        return true;
      } catch {
        return false;
      }
    },

    async syncTrayState(state: DesktopTrayPlaybackState): Promise<boolean> {
      if (!electronApi) return false;
      try {
        await electronApi.syncTrayState(state);
        return true;
      } catch {
        return false;
      }
    },

    subscribeMediaCommands(
      listener: (command: DesktopMediaCommand) => void
    ): () => void {
      if (!electronApi) return () => {};
      try {
        return electronApi.onMediaCommand(listener);
      } catch {
        return () => {};
      }
    },

    subscribeWindowState(
      listener: (state: DesktopWindowState) => void
    ): () => void {
      if (!electronApi) return () => {};
      try {
        return electronApi.onWindowStateChange(listener);
      } catch {
        return () => {};
      }
    },

    async pickMusicFolderNative(): Promise<DiskMediaFileRef[] | null> {
      if (!electronApi) return null;
      const result = await electronApi.pickMusicFolder();
      if (result.canceled) return [];
      return normalizeScannedDiskRefs(result.files);
    },

    async pickMusicFilesNative(): Promise<DiskMediaFileRef[] | null> {
      if (!electronApi) return null;
      const result = await electronApi.pickMusicFiles();
      if (result.canceled) return [];
      return normalizeScannedDiskRefs(result.files);
    },

    async consumeOpenFilesNative(): Promise<DiskMediaFileRef[]> {
      if (!electronApi || typeof electronApi.consumeOpenFiles !== 'function') {
        return [];
      }
      try {
        const files = await electronApi.consumeOpenFiles();
        return normalizeScannedDiskRefs(files);
      } catch {
        return [];
      }
    },

    subscribeOpenFiles(
      listener: (files: DiskMediaFileRef[]) => void
    ): () => void {
      if (!electronApi || typeof electronApi.onOpenFiles !== 'function') {
        return () => {};
      }
      try {
        return electronApi.onOpenFiles((files) => {
          listener(normalizeScannedDiskRefs(files));
        });
      } catch {
        return () => {};
      }
    },

    async readLocalLyrics(filePath: string): Promise<LocalLyricsResult> {
      if (
        !electronApi ||
        typeof electronApi.readLocalLyrics !== 'function' ||
        !filePath
      ) {
        return { found: false, lrcText: null, source: null };
      }
      try {
        return await electronApi.readLocalLyrics(filePath);
      } catch {
        return { found: false, lrcText: null, source: null };
      }
    },

    async fetchOnlineLyrics(
      payload: OnlineLyricsQuery
    ): Promise<OnlineLyricsResult | null> {
      if (
        !electronApi ||
        typeof electronApi.fetchOnlineLyrics !== 'function'
      ) {
        return null;
      }
      try {
        return await electronApi.fetchOnlineLyrics(payload);
      } catch {
        return { found: false, syncedLyrics: null, plainLyrics: null };
      }
    },

    async readAudioBase64(filePath: string): Promise<AudioBase64Result> {
      if (
        !electronApi ||
        typeof electronApi.readAudioBase64 !== 'function' ||
        !filePath
      ) {
        return { ok: false, error: 'Native disk audio reader unavailable in browser mode.' };
      }
      try {
        return await electronApi.readAudioBase64(filePath);
      } catch {
        return { ok: false, error: 'Failed to read audio bytes from disk.' };
      }
    },
  };
}

let cachedBridge: MMDDesktopBridge | null = null;

/**
 * Shared singleton bridge for the React application.
 */
export function getDesktopBridge(): MMDDesktopBridge {
  if (!cachedBridge) {
    cachedBridge = createDesktopBridge();
  }
  return cachedBridge;
}
