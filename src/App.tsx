import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioEngine } from './audio/AudioEngine';
import {
  clampEqGain,
  detectMatchingPresetId,
  FLAT_EQ_BANDS,
  TEN_BAND_EQ_PRESETS,
} from './audio/eqPresets';
import { AmbientBackground } from './components/AmbientBackground';
import { EqualizerPanel } from './components/EqualizerPanel';
import { ExportWindowsSourceButton } from './components/ExportWindowsSourceButton';
import { FullscreenPlayer } from './components/FullscreenPlayer';
import { ImportMusicModal } from './components/ImportMusicModal';
import { LibraryView } from './components/LibraryView';
import { LikedSongsView } from './components/LikedSongsView';
import { MainPlayerCard } from './components/MainPlayerCard';
import { MiniIsland } from './components/MiniIsland';
import { MiniPlayerCard } from './components/MiniPlayerCard';
import { NexaLogo } from './components/NexaLogo';
import { SearchView } from './components/SearchView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { TopRightControls } from './components/TopRightControls';
import { TrackMetadataModal } from './components/TrackMetadataModal';
import { DEFAULT_ACCENT_PALETTE, DEFAULT_LIKED_IDS } from './data/tracks';
import {
  DesktopMediaCommand,
  DiskMediaFileRef,
  getDesktopBridge,
} from './desktop/windowBridge';
import {
  AudioOutputDeviceInfo,
  LibraryTab,
  NavSection,
  PlayerSettings,
  Playlist,
  RepeatMode,
  TenBandGains,
  Track,
  WindowMode,
} from './types/player';
import {
  addTrackToPlaylist,
  createPlaylist,
  deletePlaylist,
  mergeUniqueTracks,
  recordRecentlyPlayed,
  removeTrackFromPlaylist,
  renamePlaylist,
  toggleTrackInPlaylist,
} from './utils/libraryLogic';
import {
  importDiskMediaRefs,
  importLocalAudioFiles,
  processTrackCoverFile,
} from './utils/musicMetadata';
import {
  clamp,
  getNextRepeatMode,
  getNextTrackIndex,
  resolvePreviousAction,
  toggleLikedTrackId,
} from './utils/playerLogic';
import {
  generateTrackPosterDataUrl,
  nextPosterThemeIndex,
} from './utils/posterGenerator';
import {
  loadUserProfile,
  saveUserProfile,
  UserProfile,
} from './utils/profileLogic';
import {
  applyTrackMetadataOverride,
  hasTrackOverride,
  loadTrackOverrides,
  persistTrackOverrides,
  removeTrackOverride,
  TrackMetadataOverrideMap,
  TrackMetadataPatch,
  upsertTrackOverride,
} from './utils/trackOverrides';
import {
  computeGlassBlurPx,
  DEFAULT_PLAYER_SETTINGS,
  resolveFallbackArtworkVariant,
  sanitizePlayerSettings,
  toggleLiveAmbientSetting,
} from './utils/settingsLogic';
import {
  clearAllLibraryDb,
  deleteCoverOverrideFromDb,
  deleteLocalTrackFromDb,
  loadAllCoverOverridesFromDb,
  loadTrackRefsFromDb,
  saveCoverOverrideToDb,
  saveTrackRefsToDb,
} from './utils/storageDb';

const STORAGE_KEY = 'mmd-pulse-state-v3';
const LEGACY_STORAGE_KEY = 'mmd-pulse-state-v2';

interface PersistedState {
  likedIds: string[];
  playlists: Playlist[];
  recentlyPlayedIds: string[];
  volume: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  eqEnabled: boolean;
  eqBands: TenBandGains;
  settings: PlayerSettings;
}

function loadPersistedState(): Partial<PersistedState> {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

function sanitizeEqBands(input: unknown): TenBandGains {
  if (Array.isArray(input) && input.length === 10) {
    return input.map((v) => clampEqGain(Number(v))) as TenBandGains;
  }
  return [...FLAT_EQ_BANDS];
}

function sanitizePlaylists(input: unknown): Playlist[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (item): item is Playlist =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as Playlist).id === 'string' &&
        typeof (item as Playlist).name === 'string' &&
        Array.isArray((item as Playlist).trackIds)
    )
    .map((pl) => ({
      id: pl.id,
      name: pl.name.trim() || 'Untitled Playlist',
      trackIds: pl.trackIds.filter((id): id is string => typeof id === 'string'),
      createdAt: typeof pl.createdAt === 'number' ? pl.createdAt : Date.now(),
      updatedAt: typeof pl.updatedAt === 'number' ? pl.updatedAt : Date.now(),
    }));
}

function sanitizeStringArray(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input.filter((id): id is string => typeof id === 'string');
}

export default function App() {
  const [persisted] = useState<Partial<PersistedState>>(() =>
    typeof window !== 'undefined' ? loadPersistedState() : {}
  );

  const [settings, setSettings] = useState<PlayerSettings>(() =>
    sanitizePlayerSettings(persisted.settings)
  );

  // Start completely clean with zero built-in sample tracks
  const [rawTracks, setRawTracks] = useState<Track[]>([]);
  const [trackIndex, setTrackIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);

  const [likedIds, setLikedIds] = useState<string[]>(() =>
    Array.isArray(persisted.likedIds)
      ? sanitizeStringArray(persisted.likedIds)
      : [...DEFAULT_LIKED_IDS]
  );
  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    sanitizePlaylists(persisted.playlists)
  );
  const [recentlyPlayedIds, setRecentlyPlayedIds] = useState<string[]>(() =>
    sanitizeStringArray(persisted.recentlyPlayedIds)
  );

  const [shuffle, setShuffle] = useState<boolean>(
    () => persisted.shuffle ?? true
  );
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(
    () => persisted.repeatMode ?? 'all'
  );
  const [volume, setVolume] = useState<number>(() =>
    clamp(persisted.volume ?? 58, 0, 100)
  );
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // 10-band real Web Audio EQ state (honors persistEqSettings preference)
  const [eqOpen, setEqOpen] = useState<boolean>(false);
  const [eqEnabled, setEqEnabled] = useState<boolean>(() =>
    settings.persistEqSettings ? (persisted.eqEnabled ?? true) : true
  );
  const [eqBands, setEqBands] = useState<TenBandGains>(() =>
    settings.persistEqSettings
      ? sanitizeEqBands(persisted.eqBands)
      : [...FLAT_EQ_BANDS]
  );
  const activeEqPresetId = detectMatchingPresetId(eqBands);

  // Audio output devices
  const [outputDevices, setOutputDevices] = useState<AudioOutputDeviceInfo[]>([
    {
      deviceId: 'default',
      label: 'System Default Audio Output',
      isDefault: true,
    },
  ]);
  const [activeDeviceId, setActiveDeviceId] = useState<string>('default');
  const [isSinkSelectionSupported, setIsSinkSelectionSupported] =
    useState<boolean>(false);

  // Window Modes + Navigation & Library sub-state
  const [windowMode, setWindowMode] = useState<WindowMode>('full');
  const [activeNav, setActiveNav] = useState<NavSection>('home');
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('all');
  const [selectedAlbumKey, setSelectedAlbumKey] = useState<string | null>(null);
  const [selectedArtistKey, setSelectedArtistKey] = useState<string | null>(
    null
  );
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    null
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isZenMode, setIsZenMode] = useState<boolean>(false);

  // Import local music modal state
  const [importOpen, setImportOpen] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [lastImportMessage, setLastImportMessage] = useState<string | null>(
    null
  );

  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    loadUserProfile()
  );

  // Non-destructive localStorage track metadata overrides (never touches audio files on disk)
  const [metadataOverrides, setMetadataOverrides] =
    useState<TrackMetadataOverrideMap>(() => loadTrackOverrides());
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);

  const handleSaveTrackMetadata = useCallback(
    (track: Track, patch: TrackMetadataPatch) => {
      setMetadataOverrides((prev) => {
        const next = upsertTrackOverride(prev, track, patch);
        persistTrackOverrides(next);
        return next;
      });
    },
    []
  );

  const handleResetTrackMetadata = useCallback((track: Track) => {
    setMetadataOverrides((prev) => {
      const next = removeTrackOverride(prev, track);
      persistTrackOverrides(next);
      return next;
    });
  }, []);

  // Apply fallback artwork theme + non-destructive metadata overrides live everywhere
  const tracks = useMemo(() => {
    return rawTracks.map((rawTrack) => {
      let nextTrack = applyTrackMetadataOverride(rawTrack, metadataOverrides);
      if (settings.fallbackArtworkTheme !== 'auto') {
        const nextVariant = resolveFallbackArtworkVariant(
          nextTrack,
          settings.fallbackArtworkTheme
        );
        if (nextVariant !== nextTrack.artworkVariant) {
          nextTrack = { ...nextTrack, artworkVariant: nextVariant };
        }
      }
      return nextTrack;
    });
  }, [rawTracks, metadataOverrides, settings.fallbackArtworkTheme]);

  const editingTrack = useMemo(
    () => (editingTrackId ? tracks.find((t) => t.id === editingTrackId) ?? null : null),
    [editingTrackId, tracks]
  );

  const currentTrack: Track | null = tracks[trackIndex] ?? tracks[0] ?? null;
  const isCurrentLiked = currentTrack ? likedIds.includes(currentTrack.id) : false;
  const localTrackCount = rawTracks.length;

  // Sync UI accent to active track palette or default NEXA MUSIC emerald
  const activePalette = currentTrack?.palette ?? DEFAULT_ACCENT_PALETTE;
  const activeAccent = settings.dynamicAccent
    ? activePalette.accent
    : DEFAULT_ACCENT_PALETTE.accent;
  const activeSecondary = settings.dynamicAccent
    ? activePalette.secondary
    : DEFAULT_ACCENT_PALETTE.secondary;
  const activeAccentGlow = settings.dynamicAccent
    ? activePalette.accentGlowRgba
    : DEFAULT_ACCENT_PALETTE.accentGlowRgba;

  const desktopBridge = useMemo(() => getDesktopBridge(), []);
  const isElectronTransparentMode =
    desktopBridge.isElectron &&
    (windowMode === 'mini' || windowMode === 'island');

  // Toggle fully transparent HTML/body canvas when Electron is in Mini Player or Mini Island mode
  useEffect(() => {
    document.documentElement.dataset.transparentWindow =
      isElectronTransparentMode ? 'true' : 'false';
    return () => {
      document.documentElement.dataset.transparentWindow = 'false';
    };
  }, [isElectronTransparentMode]);

  // Apply Glass Blur Intensity live in real time across the entire interface via CSS custom property
  useEffect(() => {
    const blurPx = computeGlassBlurPx(settings.glassBlurIntensity);
    document.documentElement.style.setProperty(
      '--mmd-glass-blur',
      `${blurPx}px`
    );
  }, [settings.glassBlurIntensity]);

  // Sync window mode, always-on-top, startup, and tray state with Electron desktop bridge
  useEffect(() => {
    void desktopBridge.applyWindowMode(windowMode, {
      alwaysOnTop: settings.alwaysOnTopMini,
      islandExpanded: false,
    });
  }, [desktopBridge, windowMode, settings.alwaysOnTopMini]);

  useEffect(() => {
    if (windowMode === 'mini' || windowMode === 'island') {
      void desktopBridge.setAlwaysOnTop(settings.alwaysOnTopMini);
    } else {
      void desktopBridge.setAlwaysOnTop(false);
    }
  }, [desktopBridge, windowMode, settings.alwaysOnTopMini]);

  // Never register NEXA MUSIC in Windows Startup
  useEffect(() => {
    if (desktopBridge.isElectron) {
      void desktopBridge.setLaunchOnStartup(false);
    }
  }, [desktopBridge]);

  useEffect(() => {
    void desktopBridge.syncTrayState({
      title: currentTrack?.title ?? 'NEXA MUSIC',
      artist: currentTrack?.artist ?? 'No track loaded',
      isPlaying: Boolean(currentTrack) && isPlaying,
      windowMode,
    });
  }, [
    desktopBridge,
    currentTrack,
    isPlaying,
    windowMode,
  ]);

  // Keep native browser Fullscreen API synced with windowMode === 'fullscreen'
  const enterFullscreenMode = useCallback(() => {
    setIsZenMode(false);
    setWindowMode('fullscreen');
    if (
      typeof document !== 'undefined' &&
      !document.fullscreenElement &&
      typeof document.documentElement.requestFullscreen === 'function'
    ) {
      document.documentElement.requestFullscreen().catch(() => {
        // Gracefully fall back to in-viewport cinematic fullscreen
      });
    }
  }, []);

  const exitFullscreenMode = useCallback(() => {
    setWindowMode('full');
    if (
      typeof document !== 'undefined' &&
      document.fullscreenElement &&
      typeof document.exitFullscreen === 'function'
    ) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const handleSetWindowMode = useCallback(
    (nextMode: WindowMode) => {
      setIsZenMode(false);
      if (nextMode === 'fullscreen') {
        enterFullscreenMode();
        return;
      }
      if (
        typeof document !== 'undefined' &&
        document.fullscreenElement &&
        typeof document.exitFullscreen === 'function'
      ) {
        document.exitFullscreen().catch(() => {});
      }
      setWindowMode(nextMode);
    },
    [enterFullscreenMode]
  );

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setWindowMode((prev) => (prev === 'fullscreen' ? 'full' : prev));
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Refs to keep AudioEngine callbacks reading fresh state without re-creating the engine
  const engineRef = useRef<AudioEngine | null>(null);
  const stateRef = useRef({
    tracks,
    trackIndex,
    repeatMode,
    shuffle,
  });
  stateRef.current = { tracks, trackIndex, repeatMode, shuffle };

  // Hydrate persisted lightweight disk track references & custom cover/poster overrides on load
  useEffect(() => {
    let cancelled = false;

    void Promise.all([
      loadTrackRefsFromDb(),
      loadAllCoverOverridesFromDb(),
    ]).then(([persistedRefs, coverOverrides]) => {
      if (cancelled) return;
      if (persistedRefs.length === 0) return;

      const hydrated = persistedRefs.map((track) => {
        const override = coverOverrides[track.id];
        return override ? { ...track, customCoverUrl: override } : track;
      });

      setRawTracks((prev) => {
        const merged = mergeUniqueTracks(prev, hydrated);
        if (prev.length === 0 && merged.length > 0) {
          setTrackIndex(0);
          setCurrentTime(0);
          engineRef.current?.loadTrack(merged[0], {
            autoplay: false,
            startTime: 0,
          });
        }
        return merged;
      });
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Mount real Web Audio API Engine once — never unmounts across any view or window mode change
  useEffect(() => {
    const engine = new AudioEngine({
      onTimeUpdate: (time) => {
        setCurrentTime(time);
      },
      onDurationChange: (newDuration) => {
        const { trackIndex: idx } = stateRef.current;
        setRawTracks((prev) =>
          prev.map((t, i) =>
            i === idx && !t.isSynthesizedSample
              ? { ...t, duration: Math.round(newDuration) }
              : t
          )
        );
      },
      onPlayStateChange: (playing) => {
        setIsPlaying(playing);
        if (playing) {
          const active = stateRef.current.tracks[stateRef.current.trackIndex];
          if (active) {
            setRecentlyPlayedIds((prev) =>
              recordRecentlyPlayed(prev, active.id)
            );
          }
        }
      },
      onEnded: () => {
        const {
          tracks: list,
          trackIndex: idx,
          repeatMode: rep,
          shuffle: shuf,
        } = stateRef.current;

        if (list.length === 0) {
          setIsPlaying(false);
          return;
        }

        if (rep === 'one') {
          engine.seek(0);
          void engine.play();
          return;
        }

        const isLast = idx === list.length - 1;
        if (rep === 'off' && !shuf && isLast) {
          setIsPlaying(false);
          return;
        }

        const nextIdx = getNextTrackIndex(idx, list.length, shuf);
        const nextTrack = list[nextIdx];
        if (!nextTrack) return;

        setTrackIndex(nextIdx);
        setCurrentTime(0);
        setRecentlyPlayedIds((prev) =>
          recordRecentlyPlayed(prev, nextTrack.id)
        );
        engine.loadTrack(nextTrack, { autoplay: true, startTime: 0 });
      },
    });

    engineRef.current = engine;
    engine.setVolume(volume);
    engine.setMuted(isMuted);
    engine.setEqBands(eqBands);
    engine.setEqEnabled(eqEnabled);
    setIsSinkSelectionSupported(engine.isSinkSelectionSupported());

    // Enumerate initial audio output devices
    void engine.enumerateOutputDevices().then((devices) => {
      setOutputDevices(devices);
      if (devices.length > 0) {
        setActiveDeviceId(devices[0].deviceId);
      }
    });

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync volume & mute to AudioEngine GainNode
  useEffect(() => {
    engineRef.current?.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    engineRef.current?.setMuted(isMuted);
  }, [isMuted]);

  // Sync 10-band EQ gains & bypass toggle to AudioEngine BiquadFilterNode chain
  useEffect(() => {
    engineRef.current?.setEqBands(eqBands);
  }, [eqBands]);

  useEffect(() => {
    engineRef.current?.setEqEnabled(eqEnabled);
  }, [eqEnabled]);

  // Persist user playlists, liked songs, recently played, EQ (if enabled), and settings
  useEffect(() => {
    try {
      const payload: PersistedState = {
        likedIds,
        playlists,
        recentlyPlayedIds,
        volume,
        shuffle,
        repeatMode,
        eqEnabled: settings.persistEqSettings ? eqEnabled : true,
        eqBands: settings.persistEqSettings ? eqBands : [...FLAT_EQ_BANDS],
        settings,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    likedIds,
    playlists,
    recentlyPlayedIds,
    volume,
    shuffle,
    repeatMode,
    eqEnabled,
    eqBands,
    settings,
  ]);

  const getFrequencyLevels = useCallback((): [number, number, number, number] => {
    return (
      engineRef.current?.getFourBarLevels() ?? [0.22, 0.35, 0.28, 0.2]
    );
  }, []);

  const handleTogglePlay = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || stateRef.current.tracks.length === 0) return;
    if (isPlaying) {
      engine.pause();
    } else {
      void engine.play();
    }
  }, [isPlaying]);

  const switchToTrackIndex = useCallback(
    (nextIdx: number, startTime = 0, autoplay = true) => {
      const target = stateRef.current.tracks[nextIdx];
      if (!target) return;
      setTrackIndex(nextIdx);
      setCurrentTime(startTime);
      if (autoplay) {
        setRecentlyPlayedIds((prev) => recordRecentlyPlayed(prev, target.id));
      }
      engineRef.current?.loadTrack(target, { autoplay, startTime });
    },
    []
  );

  const handleNext = useCallback(() => {
    const { trackIndex: idx, tracks: list, shuffle: shuf } = stateRef.current;
    if (list.length === 0) return;
    const nextIdx = getNextTrackIndex(idx, list.length, shuf);
    switchToTrackIndex(nextIdx, 0, true);
  }, [switchToTrackIndex]);

  const handlePrev = useCallback(() => {
    const { trackIndex: idx, tracks: list } = stateRef.current;
    if (list.length === 0) return;
    const { nextIndex, nextTime } = resolvePreviousAction(
      idx,
      currentTime,
      list.length
    );
    if (nextIndex === idx) {
      engineRef.current?.seek(nextTime);
      if (!isPlaying) {
        void engineRef.current?.play();
      }
    } else {
      switchToTrackIndex(nextIndex, nextTime, true);
    }
  }, [currentTime, isPlaying, switchToTrackIndex]);

  const handleSeek = useCallback(
    (seconds: number) => {
      if (!currentTrack) return;
      const clamped = clamp(seconds, 0, currentTrack.duration);
      setCurrentTime(clamped);
      engineRef.current?.seek(clamped);
    },
    [currentTrack]
  );

  const handleToggleLike = useCallback((id: string) => {
    setLikedIds((prev) => toggleLikedTrackId(prev, id));
  }, []);

  const handleVolumeChange = useCallback((nextVol: number) => {
    const clamped = clamp(nextVol, 0, 100);
    setVolume(clamped);
    if (clamped > 0) {
      setIsMuted(false);
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      if (prev && volume === 0) {
        setVolume(58);
      }
      return !prev;
    });
  }, [volume]);

  const handleSelectTrackFromView = useCallback(
    (trackId: string) => {
      const idx = stateRef.current.tracks.findIndex((t) => t.id === trackId);
      if (idx === -1) return;
      if (idx === stateRef.current.trackIndex) {
        handleTogglePlay();
      } else {
        switchToTrackIndex(idx, 0, true);
      }
    },
    [handleTogglePlay, switchToTrackIndex]
  );

  const handlePlayTrackList = useCallback(
    (trackIds: string[]) => {
      if (trackIds.length === 0) return;
      const firstIdx = stateRef.current.tracks.findIndex(
        (t) => t.id === trackIds[0]
      );
      if (firstIdx === -1) return;
      switchToTrackIndex(firstIdx, 0, true);
    },
    [switchToTrackIndex]
  );

  // Playlist CRUD handlers
  const handleCreatePlaylist = useCallback((name: string): Playlist | null => {
    let createdRef: Playlist | null = null;
    setPlaylists((prev) => {
      const res = createPlaylist(prev, name);
      if (!res) return prev;
      createdRef = res.created;
      return res.playlists;
    });
    return createdRef;
  }, []);

  const handleRenamePlaylist = useCallback((playlistId: string, name: string) => {
    setPlaylists((prev) => renamePlaylist(prev, playlistId, name));
  }, []);

  const handleDeletePlaylist = useCallback((playlistId: string) => {
    setPlaylists((prev) => deletePlaylist(prev, playlistId));
  }, []);

  const handleToggleTrackInPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setPlaylists((prev) => toggleTrackInPlaylist(prev, playlistId, trackId));
    },
    []
  );

  const handleRemoveTrackFromPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        removeTrackFromPlaylist(prev, playlistId, trackId)
      );
    },
    []
  );

  const handleCreatePlaylistWithTrack = useCallback(
    (name: string, trackId: string) => {
      setPlaylists((prev) => {
        const res = createPlaylist(prev, name);
        if (!res) return prev;
        return addTrackToPlaylist(res.playlists, res.created.id, trackId);
      });
    },
    []
  );

  // EQ handlers
  const handleSelectEqPreset = useCallback((presetId: string) => {
    const preset = TEN_BAND_EQ_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setEqBands([...preset.bands]);
  }, []);

  const handleChangeEqBand = useCallback((bandIndex: number, db: number) => {
    setEqBands((prev) => {
      const updated = [...prev] as TenBandGains;
      updated[bandIndex] = clampEqGain(db);
      return updated;
    });
  }, []);

  const handleResetEq = useCallback(() => {
    setEqBands([...FLAT_EQ_BANDS]);
  }, []);

  // Device handlers
  const handleRefreshDevices = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    void engine.enumerateOutputDevices().then((devices) => {
      setOutputDevices(devices);
    });
  }, []);

  const handleSelectDevice = useCallback((deviceId: string) => {
    setActiveDeviceId(deviceId);
    void engineRef.current?.setOutputDevice(deviceId);
  }, []);

  // Direct Disk Streaming Import (Electron folder/file picker & Windows Open With) — ZERO file copying
  const handleImportDiskRefs = useCallback(async (refs: DiskMediaFileRef[]) => {
    if (!refs || refs.length === 0) return;
    setIsImporting(true);
    setLastImportMessage(null);
    try {
      const { tracks: importedTracks, skippedCount } =
        await importDiskMediaRefs(refs);

      if (importedTracks.length === 0) {
        setLastImportMessage(
          'No supported audio files found (.mp3, .wav, .flac, .ogg, .m4a).'
        );
        return;
      }

      // Persist lightweight metadata + disk path references ONLY (zero audio binaries)
      await saveTrackRefsToDb(importedTracks);

      const currentTracks = stateRef.current.tracks;
      const mergedTracks = mergeUniqueTracks(currentTracks, importedTracks);
      const firstTrackId = importedTracks[0].id;
      const targetIndex = mergedTracks.findIndex((t) => t.id === firstTrackId);

      setRawTracks(mergedTracks);
      if (targetIndex !== -1) {
        setTrackIndex(targetIndex);
        setCurrentTime(0);
        setRecentlyPlayedIds((prev) =>
          recordRecentlyPlayed(prev, mergedTracks[targetIndex].id)
        );
        engineRef.current?.loadTrack(mergedTracks[targetIndex], {
          autoplay: true,
          startTime: 0,
        });
      }

      const skippedNote =
        skippedCount > 0 ? ` (${skippedCount} non-audio skipped)` : '';
      setLastImportMessage(
        `Added ${importedTracks.length} ${
          importedTracks.length === 1 ? 'track' : 'tracks'
        }${skippedNote} streaming directly from disk. Now playing "${importedTracks[0].title}".`
      );
    } finally {
      setIsImporting(false);
    }
  }, []);

  // Browser FileList / Drag-and-Drop Import (streams via in-memory object URL, zero Blob copying to DB)
  const handleImportFiles = useCallback(async (fileList: FileList | File[]) => {
    setIsImporting(true);
    setLastImportMessage(null);
    try {
      const { tracks: importedTracks, skippedCount } =
        await importLocalAudioFiles(fileList);

      if (importedTracks.length === 0) {
        setLastImportMessage(
          'No supported audio files found (.mp3, .wav, .flac, .ogg, .m4a).'
        );
        return;
      }

      const currentTracks = stateRef.current.tracks;
      const mergedTracks = mergeUniqueTracks(currentTracks, importedTracks);
      const firstTrackId = importedTracks[0].id;
      const targetIndex = mergedTracks.findIndex((t) => t.id === firstTrackId);

      setRawTracks(mergedTracks);
      if (targetIndex !== -1) {
        setTrackIndex(targetIndex);
        setCurrentTime(0);
        setRecentlyPlayedIds((prev) =>
          recordRecentlyPlayed(prev, mergedTracks[targetIndex].id)
        );
        engineRef.current?.loadTrack(mergedTracks[targetIndex], {
          autoplay: true,
          startTime: 0,
        });
      }

      const skippedNote =
        skippedCount > 0 ? ` (${skippedCount} non-audio skipped)` : '';
      setLastImportMessage(
        `Added ${importedTracks.length} ${
          importedTracks.length === 1 ? 'track' : 'tracks'
        }${skippedNote}. Now playing "${importedTracks[0].title}".`
      );
    } finally {
      setIsImporting(false);
    }
  }, []);

  // Windows "Open With" integration (startup args + second-instance live delivery)
  useEffect(() => {
    if (!desktopBridge.isElectron) return;
    let cancelled = false;

    void desktopBridge.consumeOpenFilesNative().then((refs) => {
      if (!cancelled && refs.length > 0) {
        void handleImportDiskRefs(refs);
      }
    });

    const unsubscribe = desktopBridge.subscribeOpenFiles((refs) => {
      if (refs.length > 0) {
        void handleImportDiskRefs(refs);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [desktopBridge, handleImportDiskRefs]);

  // Safe Delete: removes reference ONLY from app state & IndexedDB (NEVER touches files on disk)
  const handleDeleteLocalTrack = useCallback((trackId: string) => {
    void deleteLocalTrackFromDb(trackId);
    void deleteCoverOverrideFromDb(trackId);

    setRawTracks((prev) => {
      const idx = prev.findIndex((t) => t.id === trackId);
      if (idx === -1) return prev;
      const nextList = prev.filter((t) => t.id !== trackId);

      if (nextList.length === 0) {
        setTrackIndex(0);
        setCurrentTime(0);
        setIsPlaying(false);
        engineRef.current?.clearTrack();
      } else if (stateRef.current.trackIndex === idx) {
        const fallbackIdx = Math.max(0, idx - 1);
        setTrackIndex(fallbackIdx);
        setCurrentTime(0);
        engineRef.current?.loadTrack(nextList[fallbackIdx], {
          autoplay: false,
          startTime: 0,
        });
      } else if (stateRef.current.trackIndex > idx) {
        setTrackIndex((cur) => Math.max(0, cur - 1));
      }

      return nextList;
    });

    setLikedIds((prev) => prev.filter((id) => id !== trackId));
    setRecentlyPlayedIds((prev) => prev.filter((id) => id !== trackId));
    setPlaylists((prev) =>
      prev.map((pl) => ({
        ...pl,
        trackIds: pl.trackIds.filter((id) => id !== trackId),
      }))
    );
  }, []);

  const handleClearLibraryCache = useCallback(async () => {
    await clearAllLibraryDb();
    setRawTracks([]);
    setTrackIndex(0);
    setCurrentTime(0);
    setIsPlaying(false);
    setPlaylists([]);
    setRecentlyPlayedIds([]);
    setLikedIds([]);
    setSelectedAlbumKey(null);
    setSelectedArtistKey(null);
    setSelectedPlaylistId(null);
    setLastImportMessage(null);
    engineRef.current?.clearTrack();
  }, []);

  const handleReplaceCoverArt = useCallback(
    async (trackId: string, file: File) => {
      const coverDataUrl = await processTrackCoverFile(file);
      setRawTracks((prev) =>
        prev.map((t) =>
          t.id === trackId
            ? {
                ...t,
                customCoverUrl: coverDataUrl,
                posterThemeIndex: undefined,
              }
            : t
        )
      );
      await saveCoverOverrideToDb(trackId, coverDataUrl);
    },
    []
  );

  // Built-in Canvas Poster Generator for tracks without embedded artwork
  const handleGeneratePoster = useCallback((trackId: string) => {
    const target = stateRef.current.tracks.find((t) => t.id === trackId);
    if (!target) return;

    const nextThemeIndex = nextPosterThemeIndex(
      target.posterThemeIndex,
      `${target.title}|${target.artist}`
    );

    try {
      const poster = generateTrackPosterDataUrl({
        title: target.title,
        artist: target.artist,
        album: target.album,
        themeIndex: nextThemeIndex,
      });

      setRawTracks((prev) =>
        prev.map((t) =>
          t.id === trackId
            ? {
                ...t,
                customCoverUrl: poster.dataUrl,
                posterThemeIndex: poster.themeIndex,
              }
            : t
        )
      );
      void saveCoverOverrideToDb(trackId, poster.dataUrl);
    } catch {
      // Ignore if canvas is unavailable
    }
  }, []);

  const handleResetCoverArt = useCallback((trackId: string) => {
    void deleteCoverOverrideFromDb(trackId);
    setRawTracks((prev) =>
      prev.map((t) =>
        t.id === trackId
          ? {
              ...t,
              customCoverUrl: t.embeddedCoverUrl ?? null,
              posterThemeIndex: undefined,
            }
          : t
      )
    );
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<PlayerSettings>) => {
    setSettings((prev) => sanitizePlayerSettings({ ...prev, ...patch }));
  }, []);

  const handleToggleLiveAmbient = useCallback(() => {
    setSettings((prev) => toggleLiveAmbientSetting(prev));
  }, []);

  const handleResetSettingsDefaults = useCallback(() => {
    setSettings({ ...DEFAULT_PLAYER_SETTINGS });
  }, []);

  const handleUpdateProfile = useCallback((nextProfile: UserProfile) => {
    setUserProfile(nextProfile);
    saveUserProfile(nextProfile);
  }, []);

  const handleSelectNav = useCallback((nav: NavSection) => {
    setActiveNav(nav);
    setIsZenMode(false);
    setWindowMode('full');
  }, []);

  const handleOpenSettingsPage = useCallback(() => {
    setIsZenMode(false);
    setWindowMode('full');
    setActiveNav((prev) => (prev === 'settings' ? 'home' : 'settings'));
  }, []);

  const handleOpenAlbumInLibrary = useCallback((albumKey: string) => {
    setWindowMode('full');
    setActiveNav('library');
    setLibraryTab('albums');
    setSelectedAlbumKey(albumKey);
    setSelectedArtistKey(null);
    setSelectedPlaylistId(null);
  }, []);

  const handleOpenArtistInLibrary = useCallback((artistKey: string) => {
    setWindowMode('full');
    setActiveNav('library');
    setLibraryTab('artists');
    setSelectedArtistKey(artistKey);
    setSelectedAlbumKey(null);
    setSelectedPlaylistId(null);
  }, []);

  // Keyboard playback shortcuts (ignoring inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowRight' && e.shiftKey) {
        e.preventDefault();
        handleNext();
      } else if (e.code === 'ArrowLeft' && e.shiftKey) {
        e.preventDefault();
        handlePrev();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleSeek(currentTime + 5);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(currentTime - 5);
      } else if (e.key.toLowerCase() === 'm') {
        handleToggleMute();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentTime,
    handleNext,
    handlePrev,
    handleSeek,
    handleToggleMute,
    handleTogglePlay,
  ]);

  // Subscribe to native Electron Global Media Keys & System Tray context menu commands
  useEffect(() => {
    return desktopBridge.subscribeMediaCommands(
      (command: DesktopMediaCommand) => {
        switch (command) {
          case 'toggle-play':
            handleTogglePlay();
            break;
          case 'next-track':
            handleNext();
            break;
          case 'prev-track':
            handlePrev();
            break;
          case 'stop':
            engineRef.current?.pause();
            break;
          case 'show-full':
            setIsZenMode(false);
            handleSetWindowMode('full');
            break;
          case 'open-mini':
            handleSetWindowMode('mini');
            break;
          case 'open-island':
            handleSetWindowMode('island');
            break;
        }
      }
    );
  }, [
    desktopBridge,
    handleNext,
    handlePrev,
    handleSetWindowMode,
    handleTogglePlay,
  ]);

  const isLiveAmbient =
    settings.ambientMotion && settings.ambientSpeed !== 'static';

  const showSidebar = windowMode === 'full';
  const showTopRightChrome =
    windowMode !== 'fullscreen' && !isElectronTransparentMode;

  return (
    <div
      className={`relative flex h-screen w-screen overflow-hidden text-white ${
        isElectronTransparentMode ? 'bg-transparent' : 'bg-[#070b10]'
      }`}
      data-playing={isPlaying ? 'true' : 'false'}
      data-track-id={currentTrack?.id ?? ''}
      data-window-mode={windowMode}
      data-desktop-runtime={desktopBridge.runtimeName}
    >
      {/* Full-screen artwork-reactive or custom-colored background */}
      {!isElectronTransparentMode && (
        <AmbientBackground
          currentTrack={currentTrack}
          ambientIntensity={settings.ambientIntensity}
          ambientSpeed={settings.ambientSpeed}
          liveAmbient={isLiveAmbient}
          isFullscreen={windowMode === 'fullscreen'}
          customBackgroundEnabled={settings.customBackgroundEnabled}
          customBackgroundColor={settings.customBackgroundColor}
        />
      )}

      {/* Narrow Glass Left Sidebar (hidden in Mini, Island, and Fullscreen modes) */}
      {showSidebar && (
        <Sidebar
          activeNav={activeNav === 'settings' ? 'home' : activeNav}
          onSelectNav={handleSelectNav}
          accentColor={activeAccent}
          likedCount={likedIds.length}
          userProfile={userProfile}
          onUpdateProfile={handleUpdateProfile}
          onOpenSettings={() => {
            setWindowMode('full');
            setActiveNav('settings');
          }}
        />
      )}

      {/* Mobile Top-Left Brand Mark (Full mode only) */}
      {showSidebar && (
        <div className="fixed top-4 left-4 z-30 flex items-center gap-2.5 md:hidden">
          <button
            type="button"
            onClick={() => handleSelectNav('home')}
            aria-label="NEXA MUSIC Home"
            title="NEXA MUSIC"
            className="flex items-center gap-2.5 rounded-2xl focus-visible:outline-2 focus-visible:outline-white/70"
          >
            <NexaLogo size={34} />
            <span className="inline-flex items-baseline gap-1.5 text-xs tracking-[0.2em] uppercase">
              <span className="font-semibold text-white/85">NEXA</span>
              <span className="font-light text-white/45">MUSIC</span>
            </span>
          </button>
        </div>
      )}

      {/* Subtle Desktop Top-Left Brand Signature (aligned with Top-Right Window Controls) */}
      {showTopRightChrome && (
        <div
          data-testid="brand-signature"
          className={`electron-no-drag fixed top-5 z-30 hidden h-9 items-center select-none md:flex ${
            showSidebar ? 'left-[108px]' : 'left-6'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              if (windowMode !== 'full') {
                handleSetWindowMode('full');
              }
              handleSelectNav('home');
            }}
            aria-label="NEXA MUSIC"
            title="NEXA MUSIC"
            className="group inline-flex items-center gap-2 rounded-full px-1.5 py-1 opacity-85 transition-opacity duration-200 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60"
          >
            <NexaLogo size={20} />
            <span className="inline-flex items-baseline gap-1.5 text-xs tracking-[0.2em] uppercase">
              <span className="font-semibold text-white/85">NEXA</span>
              <span className="font-light text-white/45">MUSIC</span>
            </span>
          </button>
        </div>
      )}

      {/* Top-Right Floating Minimal Controls (hidden in Fullscreen and transparent Electron mini/island) */}
      {showTopRightChrome && (
        <TopRightControls
          accentColor={activeAccent}
          windowMode={windowMode}
          isSettingsActive={windowMode === 'full' && activeNav === 'settings'}
          importOpen={importOpen}
          minimizeToTrayOnClose={false}
          onOpenSettings={handleOpenSettingsPage}
          onOpenImport={() => setImportOpen(true)}
          onToggleMiniPlayer={() =>
            handleSetWindowMode(windowMode === 'mini' ? 'full' : 'mini')
          }
          onToggleMiniIsland={() =>
            handleSetWindowMode(windowMode === 'island' ? 'full' : 'island')
          }
          onEnterFullscreen={enterFullscreenMode}
          onMinimizeWindow={() => {
            if (desktopBridge.isElectron) {
              void desktopBridge.minimizeWindow();
            } else {
              handleSetWindowMode(windowMode === 'mini' ? 'full' : 'mini');
            }
          }}
          onMaximizeWindow={() => {
            if (desktopBridge.isElectron) {
              void desktopBridge.maximizeOrRestoreWindow();
            } else {
              enterFullscreenMode();
            }
          }}
          onCloseAction={() => {
            if (desktopBridge.isElectron) {
              // Always fully quit the Electron desktop app immediately when clicking X
              void desktopBridge.closeWindow(false);
              return;
            }
            setWindowMode('full');
            setIsZenMode((prev) => !prev);
          }}
        />
      )}

      {/* === MODE 4: FULLSCREEN NOW PLAYING === */}
      {windowMode === 'fullscreen' ? (
        <main className="relative z-10 flex h-full w-full flex-1 flex-col">
          <FullscreenPlayer
            track={currentTrack}
            accentColor={activeAccent}
            secondaryColor={activeSecondary}
            accentGlowRgba={activeAccentGlow}
            isPlaying={isPlaying}
            currentTime={currentTime}
            isLiked={isCurrentLiked}
            shuffle={shuffle}
            repeatMode={repeatMode}
            volume={volume}
            isMuted={isMuted}
            eqEnabled={eqEnabled}
            lyricsAnimationStyle={settings.lyricsAnimationStyle}
            getFrequencyLevels={getFrequencyLevels}
            onTogglePlay={handleTogglePlay}
            onPrev={handlePrev}
            onNext={handleNext}
            onSeek={handleSeek}
            onToggleLike={() => {
              if (currentTrack) handleToggleLike(currentTrack.id);
            }}
            onToggleShuffle={() => setShuffle((prev) => !prev)}
            onCycleRepeat={() =>
              setRepeatMode((prev) => getNextRepeatMode(prev))
            }
            onVolumeChange={handleVolumeChange}
            onToggleMute={handleToggleMute}
            onOpenEqualizer={() => setEqOpen(true)}
            onOpenImport={() => setImportOpen(true)}
            onChangeLyricsAnimationStyle={(lyricsAnimationStyle) =>
              handleUpdateSettings({ lyricsAnimationStyle })
            }
            onExitFullscreen={exitFullscreenMode}
          />
        </main>
      ) : windowMode === 'island' ? (
        /* === MODE 3: FLOATING MINI ISLAND === */
        <main
          className={`relative z-10 flex h-full w-full flex-1 flex-col items-center justify-center ${
            isElectronTransparentMode ? 'bg-transparent p-0' : 'px-6 text-center'
          }`}
        >
          <MiniIsland
            track={currentTrack}
            accentColor={activeAccent}
            secondaryColor={activeSecondary}
            isPlaying={isPlaying}
            currentTime={currentTime}
            isLiked={isCurrentLiked}
            isMuted={isMuted}
            alwaysOnTop={settings.alwaysOnTopMini}
            getFrequencyLevels={getFrequencyLevels}
            onTogglePlay={handleTogglePlay}
            onPrev={handlePrev}
            onNext={handleNext}
            onSeek={handleSeek}
            onToggleLike={() => {
              if (currentTrack) handleToggleLike(currentTrack.id);
            }}
            onToggleMute={handleToggleMute}
            onToggleAlwaysOnTop={() =>
              handleUpdateSettings({
                alwaysOnTopMini: !settings.alwaysOnTopMini,
              })
            }
            onSwitchToMini={() => handleSetWindowMode('mini')}
            onExpandToFull={() => handleSetWindowMode('full')}
            onOpenImport={() => setImportOpen(true)}
          />

          {!isElectronTransparentMode && (
            <div className="pointer-events-auto mt-10 flex flex-col items-center gap-3">
              <p className="text-xs font-medium tracking-[0.16em] text-white/45 uppercase">
                Mini Island Active · Hover, click, or drag capsule above
              </p>
              <button
                type="button"
                onClick={() => handleSetWindowMode('full')}
                className="mmd-glass rounded-full border border-white/15 bg-black/30 px-4 py-2 text-xs font-semibold text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              >
                Return to Full Player
              </button>
            </div>
          )}
        </main>
      ) : windowMode === 'mini' ? (
        /* === MODE 2: COMPACT MINI PLAYER === */
        <main
          className={`relative z-10 flex h-full w-full flex-1 flex-col items-center justify-center ${
            isElectronTransparentMode ? 'bg-transparent p-3' : 'p-6'
          }`}
        >
          <MiniPlayerCard
            track={currentTrack}
            accentColor={activeAccent}
            secondaryColor={activeSecondary}
            isPlaying={isPlaying}
            currentTime={currentTime}
            isLiked={isCurrentLiked}
            volume={volume}
            isMuted={isMuted}
            alwaysOnTop={settings.alwaysOnTopMini}
            onTogglePlay={handleTogglePlay}
            onPrev={handlePrev}
            onNext={handleNext}
            onSeek={handleSeek}
            onToggleLike={() => {
              if (currentTrack) handleToggleLike(currentTrack.id);
            }}
            onVolumeChange={handleVolumeChange}
            onToggleMute={handleToggleMute}
            onToggleAlwaysOnTop={() =>
              handleUpdateSettings({
                alwaysOnTopMini: !settings.alwaysOnTopMini,
              })
            }
            onSwitchToIsland={() => handleSetWindowMode('island')}
            onExpand={() => handleSetWindowMode('full')}
            onOpenImport={() => setImportOpen(true)}
          />
        </main>
      ) : (
        /* === MODE 1: FULL APPLICATION (DEFAULT) === */
        <main className="relative z-10 flex h-full flex-1 flex-col items-center justify-center overflow-y-auto px-4 pt-16 pb-24 sm:px-8 md:px-10 md:py-10 lg:px-14">
          {isZenMode ? (
            <div className="flex flex-col items-center gap-4 text-center">
              <p className="text-xs font-semibold tracking-[0.2em] text-white/55 uppercase">
                {currentTrack
                  ? `${currentTrack.title} · ${currentTrack.artist}`
                  : 'NEXA MUSIC'}
              </p>
              <button
                type="button"
                onClick={() => setIsZenMode(false)}
                className="mmd-glass rounded-full border border-white/20 bg-black/40 px-5 py-2.5 text-xs font-semibold text-white transition-all hover:bg-white/15"
              >
                Restore Player
              </button>
            </div>
          ) : activeNav === 'settings' ? (
            <SettingsView
              settings={settings}
              accentColor={activeAccent}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              windowMode={windowMode}
              localTrackCount={localTrackCount}
              playlistCount={playlists.length}
              isImporting={isImporting}
              onUpdateSettings={handleUpdateSettings}
              onSetWindowMode={handleSetWindowMode}
              onOpenEqualizer={() => setEqOpen(true)}
              onImportFiles={handleImportFiles}
              onImportDiskRefs={handleImportDiskRefs}
              onClearLibraryCache={handleClearLibraryCache}
              onResetSettingsDefaults={handleResetSettingsDefaults}
              onTogglePlay={handleTogglePlay}
              onBackToNowPlaying={() => setActiveNav('home')}
            />
          ) : activeNav === 'library' ? (
            <LibraryView
              tracks={tracks}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              likedIds={likedIds}
              playlists={playlists}
              recentlyPlayedIds={recentlyPlayedIds}
              accentColor={activeAccent}
              isImporting={isImporting}
              lastImportMessage={lastImportMessage}
              activeTab={libraryTab}
              selectedAlbumKey={selectedAlbumKey}
              selectedArtistKey={selectedArtistKey}
              selectedPlaylistId={selectedPlaylistId}
              getFrequencyLevels={getFrequencyLevels}
              onTabChange={setLibraryTab}
              onSelectAlbum={setSelectedAlbumKey}
              onSelectArtist={setSelectedArtistKey}
              onSelectPlaylist={setSelectedPlaylistId}
              onSelectTrack={handleSelectTrackFromView}
              onPlayTrackList={handlePlayTrackList}
              onTogglePlay={handleTogglePlay}
              onToggleLike={handleToggleLike}
              onImportFiles={handleImportFiles}
              onImportDiskRefs={handleImportDiskRefs}
              onGeneratePoster={handleGeneratePoster}
              onCreatePlaylist={handleCreatePlaylist}
              onRenamePlaylist={handleRenamePlaylist}
              onDeletePlaylist={handleDeletePlaylist}
              onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
              onCreatePlaylistWithTrack={handleCreatePlaylistWithTrack}
              onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
              onEditTrack={(track) => setEditingTrackId(track.id)}
              onDeleteLocalTrack={handleDeleteLocalTrack}
              onBackToNowPlaying={() => setActiveNav('home')}
            />
          ) : activeNav === 'search' ? (
            <SearchView
              tracks={tracks}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              likedIds={likedIds}
              playlists={playlists}
              searchQuery={searchQuery}
              accentColor={activeAccent}
              getFrequencyLevels={getFrequencyLevels}
              onSearchChange={setSearchQuery}
              onSelectTrack={handleSelectTrackFromView}
              onTogglePlay={handleTogglePlay}
              onToggleLike={handleToggleLike}
              onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
              onCreatePlaylistWithTrack={handleCreatePlaylistWithTrack}
              onGeneratePoster={handleGeneratePoster}
              onEditTrack={(track) => setEditingTrackId(track.id)}
              onDeleteLocalTrack={handleDeleteLocalTrack}
              onOpenAlbumInLibrary={handleOpenAlbumInLibrary}
              onOpenArtistInLibrary={handleOpenArtistInLibrary}
              onBackToNowPlaying={() => setActiveNav('home')}
            />
          ) : activeNav === 'liked' ? (
            <LikedSongsView
              tracks={tracks}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              likedIds={likedIds}
              playlists={playlists}
              accentColor={activeAccent}
              getFrequencyLevels={getFrequencyLevels}
              onSelectTrack={handleSelectTrackFromView}
              onPlayAllLiked={handlePlayTrackList}
              onTogglePlay={handleTogglePlay}
              onToggleLike={handleToggleLike}
              onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
              onCreatePlaylistWithTrack={handleCreatePlaylistWithTrack}
              onGeneratePoster={handleGeneratePoster}
              onEditTrack={(track) => setEditingTrackId(track.id)}
              onDeleteLocalTrack={handleDeleteLocalTrack}
              onBackToNowPlaying={() => setActiveNav('home')}
            />
          ) : (
            <MainPlayerCard
              track={currentTrack}
              accentColor={activeAccent}
              secondaryColor={activeSecondary}
              accentGlowRgba={activeAccentGlow}
              isPlaying={isPlaying}
              currentTime={currentTime}
              isLiked={isCurrentLiked}
              shuffle={shuffle}
              repeatMode={repeatMode}
              volume={volume}
              isMuted={isMuted}
              isExpanded={false}
              eqOpen={eqOpen}
              eqEnabled={eqEnabled}
              activeEqPresetId={activeEqPresetId}
              isImporting={isImporting}
              outputDevices={outputDevices}
              activeDeviceId={activeDeviceId}
              isSinkSelectionSupported={isSinkSelectionSupported}
              getFrequencyLevels={getFrequencyLevels}
              onTogglePlay={handleTogglePlay}
              onPrev={handlePrev}
              onNext={handleNext}
              onSeek={handleSeek}
              onToggleLike={() => {
                if (currentTrack) handleToggleLike(currentTrack.id);
              }}
              onToggleShuffle={() => setShuffle((prev) => !prev)}
              onCycleRepeat={() =>
                setRepeatMode((prev) => getNextRepeatMode(prev))
              }
              onVolumeChange={handleVolumeChange}
              onToggleMute={handleToggleMute}
              onToggleExpanded={enterFullscreenMode}
              onOpenEqualizer={() => setEqOpen(true)}
              onRefreshDevices={handleRefreshDevices}
              onSelectDevice={handleSelectDevice}
              onOpenLibrary={() => setActiveNav('library')}
              onOpenImport={() => setImportOpen(true)}
              onImportFiles={handleImportFiles}
              onImportDiskRefs={handleImportDiskRefs}
              onReplaceCoverArt={handleReplaceCoverArt}
              onGeneratePoster={handleGeneratePoster}
              onResetCoverArt={handleResetCoverArt}
              playlists={playlists}
              onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
              onCreatePlaylistWithTrack={handleCreatePlaylistWithTrack}
              liveAmbient={isLiveAmbient}
              onToggleLiveAmbient={handleToggleLiveAmbient}
              onEditTrack={(track) => setEditingTrackId(track.id)}
            />
          )}
        </main>
      )}

      {/* Glassmorphic 10-Band Equalizer Modal (never interrupts playback in any mode) */}
      <EqualizerPanel
        isOpen={eqOpen}
        accentColor={activeAccent}
        secondaryColor={activeSecondary}
        eqEnabled={eqEnabled}
        activePresetId={activeEqPresetId}
        bands={eqBands}
        onToggleEnabled={() => setEqEnabled((prev) => !prev)}
        onSelectPreset={handleSelectEqPreset}
        onChangeBand={handleChangeEqBand}
        onReset={handleResetEq}
        onClose={() => setEqOpen(false)}
      />

      {/* Glassmorphic Local Music Import Modal */}
      <ImportMusicModal
        isOpen={importOpen}
        accentColor={activeAccent}
        isImporting={isImporting}
        lastImportMessage={lastImportMessage}
        onImportFiles={handleImportFiles}
        onImportDiskRefs={handleImportDiskRefs}
        onClose={() => setImportOpen(false)}
      />

      {/* Ultra-Minimal Track Metadata Editor Modal (non-destructive localStorage persistence) */}
      <TrackMetadataModal
        track={editingTrack}
        hasOverride={
          editingTrack ? hasTrackOverride(metadataOverrides, editingTrack) : false
        }
        accentColor={activeAccent}
        onSave={handleSaveTrackMetadata}
        onReset={handleResetTrackMetadata}
        onClose={() => setEditingTrackId(null)}
      />

      {/* Preview-Only Windows Source ZIP Export Button (hidden in Electron desktop app) */}
      <ExportWindowsSourceButton />
    </div>
  );
}
