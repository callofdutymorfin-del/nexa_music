import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNexaMediaUrl,
  createDesktopBridge,
  DesktopMediaCommand,
  detectElectronApi,
  DiskMediaFileRef,
  getNativeWindowBounds,
  inferAudioMimeType,
  MMDElectronAPI,
  normalizeScannedDiskRefs,
} from './windowBridge';

test('Electron desktop bridge abstraction (click-through, disk streaming, Open With)', async (t) => {
  await t.test(
    'falls back cleanly in browser preview mode when window.mmdElectron is absent',
    async () => {
      assert.equal(detectElectronApi({}), null);

      const bridge = createDesktopBridge(null);
      assert.equal(bridge.isElectron, false);
      assert.equal(bridge.runtimeName, 'browser');

      assert.equal(await bridge.minimizeWindow(), false);
      assert.equal(await bridge.maximizeOrRestoreWindow(), false);
      assert.equal(await bridge.closeWindow(false), false);
      assert.equal(await bridge.applyWindowMode('mini', { alwaysOnTop: true }), false);
      assert.equal(await bridge.setIgnoreMouseEvents(true), false);
      assert.equal(await bridge.moveWindowBy(10, -5), false);
      assert.equal(await bridge.resizeMiniIsland(true), false);
      assert.equal(await bridge.setAlwaysOnTop(true), false);
      assert.equal(await bridge.setLaunchOnStartup(true), false);
      assert.equal(
        await bridge.syncTrayState({
          title: 'NEXA MUSIC',
          artist: 'Ready',
          isPlaying: false,
          windowMode: 'full',
        }),
        false
      );

      // Native pickers return null in browser mode so components trigger HTML <input> pickers
      assert.equal(await bridge.pickMusicFolderNative(), null);
      assert.equal(await bridge.pickMusicFilesNative(), null);
      assert.deepEqual(await bridge.consumeOpenFilesNative(), []);

      const unsubMedia = bridge.subscribeMediaCommands(() => {});
      const unsubOpen = bridge.subscribeOpenFiles(() => {});
      assert.equal(typeof unsubMedia, 'function');
      assert.equal(typeof unsubOpen, 'function');
      unsubMedia();
      unsubOpen();
    }
  );

  await t.test(
    'computes accurate native window bounds including fixed 460x290 transparent Mini Island',
    () => {
      const full = getNativeWindowBounds('full');
      assert.equal(full.resizable, true);
      assert.equal(full.alwaysOnTopRecommended, false);
      assert.ok(full.width >= 1000 && full.height >= 700);

      const mini = getNativeWindowBounds('mini');
      assert.equal(mini.resizable, false);
      assert.equal(mini.alwaysOnTopRecommended, true);
      assert.equal(mini.anchor, 'bottom-right');
      assert.equal(mini.width, 408);
      assert.equal(mini.height, 276);

      const islandCollapsed = getNativeWindowBounds('island', false);
      const islandExpanded = getNativeWindowBounds('island', true);
      assert.equal(islandCollapsed.anchor, 'top-center');
      assert.equal(islandExpanded.anchor, 'top-center');
      // Fixed transparent 460x290 window size prevents OS resize flicker on expand/collapse
      assert.equal(islandCollapsed.width, 460);
      assert.equal(islandCollapsed.height, 290);
      assert.equal(islandExpanded.width, 460);
      assert.equal(islandExpanded.height, 290);

      const fs = getNativeWindowBounds('fullscreen');
      assert.equal(fs.resizable, true);
      assert.equal(fs.alwaysOnTopRecommended, false);
    }
  );

  await t.test(
    'delegates click-through, dragging, tray, media keys, disk pickers, and Open With to Electron IPC',
    async () => {
      const calls: Array<{ name: string; args: unknown[] }> = [];
      const mediaListenerBox: {
        current: ((cmd: DesktopMediaCommand) => void) | null;
      } = { current: null };
      const openFilesListenerBox: {
        current: ((files: DiskMediaFileRef[]) => void) | null;
      } = { current: null };

      const sampleRef: DiskMediaFileRef = {
        filePath: 'C:\\Users\\Alex\\Music\\Synthwave\\01 - Night Drive.flac',
        mediaUrl: buildNexaMediaUrl(
          'C:\\Users\\Alex\\Music\\Synthwave\\01 - Night Drive.flac'
        ),
        name: '01 - Night Drive.flac',
        relativePath: 'Synthwave/01 - Night Drive.flac',
        mimeType: '',
        size: 12048000,
        lastModified: 1700000000000,
      };

      const mockApi: MMDElectronAPI = {
        platform: 'win32',
        isElectron: true,
        minimize: async () => {
          calls.push({ name: 'minimize', args: [] });
        },
        maximizeOrRestore: async () => {
          calls.push({ name: 'maximizeOrRestore', args: [] });
          return true;
        },
        close: async (opts) => {
          calls.push({ name: 'close', args: [opts] });
        },
        getWindowState: async () => ({
          isMaximized: false,
          isFullScreen: false,
          isAlwaysOnTop: true,
        }),
        setWindowMode: async (mode, opts) => {
          calls.push({ name: 'setWindowMode', args: [mode, opts] });
        },
        setIgnoreMouseEvents: async (ignore) => {
          calls.push({ name: 'setIgnoreMouseEvents', args: [ignore] });
        },
        resizeMiniIsland: async (expanded) => {
          calls.push({ name: 'resizeMiniIsland', args: [expanded] });
        },
        moveWindowBy: async (dx, dy) => {
          calls.push({ name: 'moveWindowBy', args: [dx, dy] });
        },
        setAlwaysOnTop: async (flag) => {
          calls.push({ name: 'setAlwaysOnTop', args: [flag] });
        },
        setLaunchOnStartup: async (enabled) => {
          calls.push({ name: 'setLaunchOnStartup', args: [enabled] });
        },
        syncTrayState: async (state) => {
          calls.push({ name: 'syncTrayState', args: [state] });
        },
        onMediaCommand: (listener) => {
          mediaListenerBox.current = listener;
          return () => {
            mediaListenerBox.current = null;
          };
        },
        onWindowStateChange: () => () => {},
        pickMusicFolder: async () => ({
          canceled: false,
          folderPath: 'C:\\Users\\Alex\\Music\\Synthwave',
          files: [sampleRef],
        }),
        pickMusicFiles: async () => ({
          canceled: true,
          files: [],
        }),
        consumeOpenFiles: async () => [sampleRef],
        onOpenFiles: (listener) => {
          openFilesListenerBox.current = listener;
          return () => {
            openFilesListenerBox.current = null;
          };
        },
      };

      assert.equal(detectElectronApi({ mmdElectron: mockApi }), mockApi);

      const bridge = createDesktopBridge(mockApi);
      assert.equal(bridge.isElectron, true);
      assert.equal(bridge.runtimeName, 'electron');
      assert.equal(bridge.platform, 'win32');

      assert.equal(await bridge.minimizeWindow(), true);
      assert.equal(await bridge.maximizeOrRestoreWindow(), true);
      assert.equal(await bridge.closeWindow(false), true);
      assert.equal(
        await bridge.applyWindowMode('island', { alwaysOnTop: true }),
        true
      );
      assert.equal(await bridge.setIgnoreMouseEvents(true), true);
      assert.equal(await bridge.setIgnoreMouseEvents(false), true);
      assert.equal(await bridge.moveWindowBy(14, -8), true);
      assert.equal(await bridge.setAlwaysOnTop(true), true);
      assert.equal(await bridge.setLaunchOnStartup(true), true);
      assert.equal(
        await bridge.syncTrayState({
          title: 'Night Drive',
          artist: 'Synthwave',
          isPlaying: true,
          windowMode: 'island',
        }),
        true
      );

      // Verify media key / tray command subscription
      const received: DesktopMediaCommand[] = [];
      const unsubMedia = bridge.subscribeMediaCommands((cmd) => received.push(cmd));
      mediaListenerBox.current?.('toggle-play');
      mediaListenerBox.current?.('next-track');
      unsubMedia();
      assert.deepEqual(received, ['toggle-play', 'next-track']);

      // Verify lightweight disk reference picker returns path & nexa-media:// URL with inferred MIME
      const pickedFolderRefs = await bridge.pickMusicFolderNative();
      assert.ok(Array.isArray(pickedFolderRefs));
      assert.equal(pickedFolderRefs.length, 1);
      assert.equal(pickedFolderRefs[0].name, '01 - Night Drive.flac');
      assert.equal(pickedFolderRefs[0].mimeType, 'audio/flac');
      assert.ok(pickedFolderRefs[0].mediaUrl.startsWith('nexa-media://local/?path='));

      // Canceled picker returns empty array (not null) in Electron
      const canceledRefs = await bridge.pickMusicFilesNative();
      assert.deepEqual(canceledRefs, []);

      // Open With startup consume & live event delivery
      const startupRefs = await bridge.consumeOpenFilesNative();
      assert.equal(startupRefs.length, 1);
      assert.equal(startupRefs[0].mimeType, 'audio/flac');

      const liveOpenRefs: DiskMediaFileRef[] = [];
      const unsubOpen = bridge.subscribeOpenFiles((refs) =>
        liveOpenRefs.push(...refs)
      );
      openFilesListenerBox.current?.([sampleRef]);
      unsubOpen();
      assert.equal(liveOpenRefs.length, 1);
      assert.equal(liveOpenRefs[0].filePath, sampleRef.filePath);

      assert.ok(
        calls.some(
          (c) => c.name === 'setIgnoreMouseEvents' && c.args[0] === true
        )
      );
      assert.ok(
        calls.some(
          (c) =>
            c.name === 'moveWindowBy' && c.args[0] === 14 && c.args[1] === -8
        )
      );
    }
  );

  await t.test(
    'infers supported audio MIME types and normalizes disk media references safely',
    () => {
      assert.equal(inferAudioMimeType('track.MP3'), 'audio/mpeg');
      assert.equal(inferAudioMimeType('track.wav'), 'audio/wav');
      assert.equal(inferAudioMimeType('track.flac'), 'audio/flac');
      assert.equal(inferAudioMimeType('track.ogg'), 'audio/ogg');
      assert.equal(inferAudioMimeType('track.m4a'), 'audio/mp4');
      assert.equal(inferAudioMimeType('readme'), 'application/octet-stream');

      const refs = normalizeScannedDiskRefs([
        {
          filePath: 'D:\\Music\\ambient.wav',
          mediaUrl: '',
          name: 'ambient.wav',
          relativePath: 'Music/ambient.wav',
          mimeType: '',
          size: 4096,
          lastModified: 1700000000000,
        },
        {
          filePath: '',
          mediaUrl: '',
          name: 'invalid.mp3',
          relativePath: '',
          mimeType: 'audio/mpeg',
          size: 100,
          lastModified: 0,
        },
      ]);
      assert.equal(refs.length, 1);
      assert.equal(refs[0].mimeType, 'audio/wav');
      assert.equal(
        refs[0].mediaUrl,
        buildNexaMediaUrl('D:\\Music\\ambient.wav')
      );
    }
  );
});
