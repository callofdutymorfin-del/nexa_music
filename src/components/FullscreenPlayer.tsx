import {
  ChangeEvent,
  CSSProperties,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Check,
  Cpu,
  FileText,
  FolderOpen,
  Heart,
  Loader2,
  Mic2,
  Minimize2,
  Minus,
  Music2,
  Palette,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Upload,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LyricsAnimationStyle, RepeatMode, Track } from '../types/player';
import {
  buildTrackLyricsKey,
  clampSyncOffset,
  computeLineProgress,
  computeTypewriterVisibleCount,
  findActiveLyricIndex,
  hexToRgba,
  loadLyricsPaletteConfig,
  LYRICS_PALETTE_OPTIONS,
  LyricsDocument,
  LyricsPaletteConfig,
  LyricsPaletteId,
  LyricsSource,
  resolveLyricsForTrack,
  saveLyricsPaletteConfig,
  saveLyricsToCache,
  splitLyricWords,
  transcribeTrackOfflineWithWhisper,
  updateCachedLyricsOffset,
} from '../utils/lyricsEngine';
import { formatTime, toPercentage } from '../utils/playerLogic';
import { LYRICS_ANIMATION_OPTIONS } from '../utils/settingsLogic';
import { AlbumArtwork } from './AlbumArtwork';
import { EqualizerIcon } from './EqualizerIcon';

interface FullscreenPlayerProps {
  track: Track | null;
  accentColor: string;
  secondaryColor: string;
  accentGlowRgba: string;
  isPlaying: boolean;
  currentTime: number;
  isLiked: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  volume: number;
  isMuted: boolean;
  eqEnabled: boolean;
  lyricsAnimationStyle: LyricsAnimationStyle;
  getFrequencyLevels: () => [number, number, number, number];
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleLike: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onOpenEqualizer: () => void;
  onOpenImport: () => void;
  onChangeLyricsAnimationStyle: (style: LyricsAnimationStyle) => void;
  onExitFullscreen: () => void;
}

const SOURCE_LABELS: Record<LyricsSource, string> = {
  sidecar: 'Local .lrc Sidecar',
  embedded: 'Embedded Track Lyrics',
  lrclib: 'LRCLIB Synced',
  'whisper-offline': 'Whisper Offline AI',
  custom: 'Custom Lyrics',
  none: 'Offline Ready',
};

const STRICT_FRAMELESS_STYLE: CSSProperties = {
  background: 'transparent',
  backgroundColor: 'transparent',
  backdropFilter: 'none',
  WebkitBackdropFilter: 'none',
  border: 'none',
  boxShadow: 'none',
};

function getPaletteHighlightColors(
  palette: LyricsPaletteConfig,
  accentColor: string,
  secondaryColor: string,
  accentGlowRgba: string
): { primary: string; secondary: string; glow: string } {
  const safeAccent = accentColor || '#30e88d';
  const safeSecondary = secondaryColor || '#38bdf8';
  switch (palette.id) {
    case 'nexa-gradient':
      return { primary: safeAccent, secondary: safeSecondary, glow: accentGlowRgba };
    case 'crystal':
      return { primary: '#ffffff', secondary: '#e2e8f0', glow: 'rgba(255,255,255,0.42)' };
    case 'warm-gold':
      return { primary: '#fef3c7', secondary: '#fbbf24', glow: 'rgba(251,191,36,0.45)' };
    case 'ice-violet':
      return { primary: '#e0f2fe', secondary: '#c4b5fd', glow: 'rgba(196,181,253,0.46)' };
    case 'custom':
      return {
        primary: palette.customColor,
        secondary: palette.customColor,
        glow: hexToRgba(palette.customColor, 0.55),
      };
    case 'adaptive':
    default:
      return { primary: '#ffffff', secondary: safeAccent, glow: accentGlowRgba };
  }
}

function getActiveLineStyle(
  palette: LyricsPaletteConfig,
  accentColor: string,
  secondaryColor: string,
  accentGlowRgba: string
): { className: string; style: CSSProperties } {
  const safeAccent = accentColor || '#30e88d';
  const safeSecondary = secondaryColor || '#38bdf8';

  switch (palette.id) {
    case 'nexa-gradient':
      return {
        className: 'bg-clip-text text-transparent',
        style: {
          backgroundImage: `linear-gradient(110deg, ${safeAccent} 0%, ${safeSecondary} 100%)`,
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          filter: `drop-shadow(0 3px 16px rgba(0, 0, 0, 0.78)) drop-shadow(0 0 26px ${accentGlowRgba})`,
        },
      };

    case 'crystal':
      return {
        className: 'text-white',
        style: {
          color: '#ffffff',
          textShadow:
            '0 2px 14px rgba(0, 0, 0, 0.82), 0 6px 32px rgba(0, 0, 0, 0.56)',
        },
      };

    case 'warm-gold':
      return {
        className: 'bg-clip-text text-transparent',
        style: {
          backgroundImage: 'linear-gradient(125deg, #fef3c7 0%, #fbbf24 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          filter:
            'drop-shadow(0 3px 16px rgba(0, 0, 0, 0.78)) drop-shadow(0 0 24px rgba(251, 191, 36, 0.42))',
        },
      };

    case 'ice-violet':
      return {
        className: 'bg-clip-text text-transparent',
        style: {
          backgroundImage: 'linear-gradient(125deg, #e0f2fe 0%, #c4b5fd 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          filter:
            'drop-shadow(0 3px 16px rgba(0, 0, 0, 0.78)) drop-shadow(0 0 24px rgba(196, 181, 253, 0.44))',
        },
      };

    case 'custom':
      return {
        className: '',
        style: {
          color: palette.customColor,
          textShadow: `0 2px 16px rgba(0, 0, 0, 0.82), 0 0 26px ${hexToRgba(palette.customColor, 0.55)}`,
        },
      };

    case 'adaptive':
    default:
      return {
        className: 'text-white',
        style: {
          color: '#ffffff',
          textShadow: `0 2px 14px rgba(0, 0, 0, 0.78), 0 0 26px ${accentGlowRgba}`,
        },
      };
  }
}

export function FullscreenPlayer({
  track,
  accentColor,
  secondaryColor,
  accentGlowRgba,
  isPlaying,
  currentTime,
  isLiked,
  shuffle,
  repeatMode,
  volume,
  isMuted,
  eqEnabled,
  lyricsAnimationStyle,
  getFrequencyLevels,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleLike,
  onToggleShuffle,
  onCycleRepeat,
  onVolumeChange,
  onToggleMute,
  onOpenEqualizer,
  onOpenImport,
  onChangeLyricsAnimationStyle,
  onExitFullscreen,
}: FullscreenPlayerProps) {
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [lyricsDoc, setLyricsDoc] = useState<LyricsDocument | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsStatusText, setLyricsStatusText] = useState('');
  const [lyricsError, setLyricsError] = useState<string | null>(null);
  const [syncOffset, setSyncOffset] = useState(0);

  // On-demand offline Whisper AI state
  const [whisperRunning, setWhisperRunning] = useState(false);
  const [whisperProgressText, setWhisperProgressText] = useState('');
  const whisperAbortRef = useRef<AbortController | null>(null);

  // Selectable lyrics color palette (persisted in localStorage)
  const [paletteConfig, setPaletteConfig] = useState<LyricsPaletteConfig>(() =>
    loadLyricsPaletteConfig()
  );

  // Compact bottom-dock Lyrics Appearance & Tools popover & Quick Edit modal
  const [toolsOpen, setToolsOpen] = useState(false);
  const [customEditorOpen, setCustomEditorOpen] = useState(false);
  const [customLrcDraft, setCustomLrcDraft] = useState('');

  // High-frequency smooth clock for real-time Typewriter & Karaoke Glow animations
  const [smoothEffectiveTime, setSmoothEffectiveTime] = useState(
    currentTime + syncOffset
  );
  const clockAnchorRef = useRef<{ mediaTime: number; perfNow: number }>({
    mediaTime: currentTime + syncOffset,
    perfNow: typeof performance !== 'undefined' ? performance.now() : 0,
  });

  const lrcFileInputRef = useRef<HTMLInputElement | null>(null);
  const toolsAnchorRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);

  // Exact vertical coordinates of the open space between bottom of hero artwork/info and top of bottom playback dock
  const [lyricsSlot, setLyricsSlot] = useState<{
    top: number;
    height: number;
  } | null>(null);

  const measureLyricsSlot = useCallback(() => {
    const sectionEl = sectionRef.current;
    const heroEl = heroRef.current;
    const dockEl = dockRef.current;
    if (!sectionEl || !heroEl || !dockEl) return;

    const sectionRect = sectionEl.getBoundingClientRect();
    const heroRect = heroEl.getBoundingClientRect();
    const dockRect = dockEl.getBoundingClientRect();

    const gapTop = heroRect.bottom - sectionRect.top;
    const gapHeight = Math.max(0, dockRect.top - heroRect.bottom);

    setLyricsSlot((prev) => {
      if (
        prev &&
        Math.abs(prev.top - gapTop) < 0.5 &&
        Math.abs(prev.height - gapHeight) < 0.5
      ) {
        return prev;
      }
      return { top: gapTop, height: gapHeight };
    });
  }, []);

  useLayoutEffect(() => {
    measureLyricsSlot();
    const frameId = window.requestAnimationFrame(measureLyricsSlot);

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => measureLyricsSlot())
        : null;
    if (observer) {
      if (sectionRef.current) observer.observe(sectionRef.current);
      if (heroRef.current) observer.observe(heroRef.current);
      if (dockRef.current) observer.observe(dockRef.current);
    }

    window.addEventListener('resize', measureLyricsSlot);
    return () => {
      window.cancelAnimationFrame(frameId);
      observer?.disconnect();
      window.removeEventListener('resize', measureLyricsSlot);
    };
  }, [measureLyricsSlot, track?.id, lyricsOpen]);

  const progressPercent = track ? toPercentage(currentTime, track.duration) : 0;
  const effectiveVolume = isMuted ? 0 : volume;
  const volumePercent = toPercentage(effectiveVolume, 100);
  const trackKey = track ? buildTrackLyricsKey(track) : '';

  // Keep smooth clock anchored to latest currentTime + syncOffset
  useEffect(() => {
    const nextMediaTime = currentTime + syncOffset;
    clockAnchorRef.current = {
      mediaTime: nextMediaTime,
      perfNow: typeof performance !== 'undefined' ? performance.now() : 0,
    };
    setSmoothEffectiveTime(nextMediaTime);
  }, [currentTime, syncOffset]);

  // Escape hierarchy: Close modal -> Close popover -> Exit fullscreen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (customEditorOpen) {
          setCustomEditorOpen(false);
          return;
        }
        if (toolsOpen) {
          setToolsOpen(false);
          return;
        }
        onExitFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onExitFullscreen, customEditorOpen, toolsOpen]);

  // Close popover on outside click
  useEffect(() => {
    if (!toolsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        toolsAnchorRef.current &&
        !toolsAnchorRef.current.contains(e.target as Node)
      ) {
        setToolsOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [toolsOpen]);

  // Close popover if Lyrics mode is turned OFF
  useEffect(() => {
    if (!lyricsOpen) {
      setToolsOpen(false);
    }
  }, [lyricsOpen]);

  // Cancel any in-flight Whisper job on unmount or track change
  useEffect(() => {
    return () => {
      whisperAbortRef.current?.abort();
      whisperAbortRef.current = null;
    };
  }, [trackKey]);

  // Resolve Tier 1 (Offline cache + sidecar/embedded) -> Tier 2 (Free LRCLIB, silent fail offline)
  useEffect(() => {
    if (!lyricsOpen || !track) return;
    const controller = new AbortController();
    let cancelled = false;

    setLyricsLoading(true);
    setLyricsStatusText('Loading lyrics…');
    setLyricsError(null);
    setCustomEditorOpen(false);

    void resolveLyricsForTrack(track, {
      signal: controller.signal,
      onTierProgress: (label) => {
        if (!cancelled) setLyricsStatusText(label);
      },
    })
      .then((result) => {
        if (cancelled) return;
        setLyricsDoc(result.doc);
        setSyncOffset(result.doc?.offsetSeconds ?? 0);
        if (!result.doc) {
          setLyricsStatusText(result.statusMessage || 'No lyrics found yet');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLyricsDoc(null);
          setLyricsStatusText('No lyrics found yet');
        }
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [lyricsOpen, track]);

  // Strict vocal timing: NEVER show line 0 before first line's timestamp,
  // and render NOTHING on blank instrumental break timestamps.
  const activeLineIndex = useMemo(() => {
    if (!lyricsDoc || !lyricsDoc.lines.length) return -1;
    return findActiveLyricIndex(lyricsDoc.lines, currentTime, syncOffset);
  }, [lyricsDoc, currentTime, syncOffset]);

  const rawActiveLine =
    lyricsDoc && activeLineIndex >= 0 ? lyricsDoc.lines[activeLineIndex] : null;

  const primaryLine =
    rawActiveLine && rawActiveLine.text.trim().length > 0 ? rawActiveLine : null;

  const nextLineEntry =
    lyricsDoc &&
    activeLineIndex >= 0 &&
    activeLineIndex + 1 < lyricsDoc.lines.length
      ? lyricsDoc.lines[activeLineIndex + 1]
      : null;

  // Only show an upcoming preview line when the active line is vocal AND the immediate next line is vocal (not an instrumental break)
  const upcomingLine =
    primaryLine && nextLineEntry && nextLineEntry.text.trim().length > 0
      ? nextLineEntry
      : null;

  // Run lightweight 60fps RAF loop only when real-time progressive effects are active during playback
  const needsContinuousClock = Boolean(
    lyricsOpen &&
      isPlaying &&
      primaryLine &&
      (lyricsAnimationStyle === 'typewriter' ||
        lyricsAnimationStyle === 'karaoke-glow')
  );

  useEffect(() => {
    if (!needsContinuousClock) return;
    let frameId = 0;
    const tick = () => {
      const anchor = clockAnchorRef.current;
      const elapsedSec = (performance.now() - anchor.perfNow) / 1000;
      setSmoothEffectiveTime(anchor.mediaTime + Math.max(0, elapsedSec));
      frameId = window.requestAnimationFrame(tick);
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [needsContinuousClock]);

  const activeLineProgress = useMemo(() => {
    if (!primaryLine) return 0;
    const nextStart = nextLineEntry ? nextLineEntry.time : null;
    return computeLineProgress(
      smoothEffectiveTime,
      primaryLine.time,
      nextStart,
      4.2
    );
  }, [primaryLine, nextLineEntry, smoothEffectiveTime]);

  const activeLineDurationSec = useMemo(() => {
    if (!primaryLine) return 4.0;
    const raw =
      nextLineEntry && nextLineEntry.time > primaryLine.time
        ? nextLineEntry.time - primaryLine.time
        : 4.0;
    return Math.max(1.0, Math.min(12.0, raw));
  }, [primaryLine, nextLineEntry]);

  const activePalettePresentation = useMemo(
    () =>
      getActiveLineStyle(
        paletteConfig,
        accentColor,
        secondaryColor,
        accentGlowRgba
      ),
    [paletteConfig, accentColor, secondaryColor, accentGlowRgba]
  );

  const highlightColors = useMemo(
    () =>
      getPaletteHighlightColors(
        paletteConfig,
        accentColor,
        secondaryColor,
        accentGlowRgba
      ),
    [paletteConfig, accentColor, secondaryColor, accentGlowRgba]
  );

  const handleSelectPalette = useCallback((id: LyricsPaletteId) => {
    setPaletteConfig((prev) =>
      saveLyricsPaletteConfig({
        ...prev,
        id,
      })
    );
  }, []);

  const handleCustomColorChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const nextHex = e.target.value;
      setPaletteConfig((prev) =>
        saveLyricsPaletteConfig({
          ...prev,
          id: 'custom',
          customColor: nextHex,
        })
      );
    },
    []
  );

  const handleAdjustOffset = useCallback(
    (delta: number) => {
      setSyncOffset((prev) => {
        const next = clampSyncOffset(prev + delta);
        if (trackKey) {
          updateCachedLyricsOffset(trackKey, next);
        }
        return next;
      });
    },
    [trackKey]
  );

  const handleResetOffset = useCallback(() => {
    setSyncOffset(0);
    if (trackKey) {
      updateCachedLyricsOffset(trackKey, 0);
    }
  }, [trackKey]);

  const handleCancelWhisper = useCallback(() => {
    whisperAbortRef.current?.abort();
    whisperAbortRef.current = null;
    setWhisperRunning(false);
    setWhisperProgressText('');
  }, []);

  const handleTranscribeOfflineWhisper = useCallback(async () => {
    if (!track) return;
    if (whisperRunning) {
      handleCancelWhisper();
      return;
    }

    const controller = new AbortController();
    whisperAbortRef.current = controller;
    setToolsOpen(false);
    setWhisperRunning(true);
    setLyricsError(null);
    setWhisperProgressText('Preparing offline Whisper AI…');

    try {
      const result = await transcribeTrackOfflineWithWhisper(track, {
        signal: controller.signal,
        onProgress: (update) => {
          setWhisperProgressText(update.message);
        },
      });
      if (controller.signal.aborted) return;

      if ('doc' in result) {
        setLyricsDoc(result.doc);
        setSyncOffset(result.doc.offsetSeconds);
        setLyricsError(null);
      } else {
        setLyricsError(result.error);
      }
    } finally {
      if (whisperAbortRef.current === controller) {
        whisperAbortRef.current = null;
      }
      setWhisperRunning(false);
      setWhisperProgressText('');
    }
  }, [track, whisperRunning, handleCancelWhisper]);

  const handleOpenCustomEditor = useCallback(() => {
    setToolsOpen(false);
    setCustomLrcDraft(lyricsDoc?.rawLrc ?? '');
    setCustomEditorOpen(true);
  }, [lyricsDoc]);

  const handleSaveCustomLrc = useCallback(() => {
    if (!track) return;
    const trimmed = customLrcDraft.trim();
    if (!trimmed) return;
    const saved = saveLyricsToCache(
      trackKey,
      trimmed,
      'custom',
      0,
      track.duration
    );
    setLyricsDoc(saved);
    setSyncOffset(saved.offsetSeconds);
    setLyricsError(null);
    setCustomEditorOpen(false);
  }, [track, trackKey, customLrcDraft]);

  const handleCustomLrcFileUpload = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const input = e.currentTarget;
      const file = input.files?.[0];
      try {
        if (!file || !track) return;
        const text = await file.text();
        if (!text.trim()) return;
        const saved = saveLyricsToCache(
          trackKey,
          text,
          'custom',
          0,
          track.duration
        );
        setLyricsDoc(saved);
        setSyncOffset(saved.offsetSeconds);
        setLyricsError(null);
        setToolsOpen(false);
        setCustomEditorOpen(false);
      } finally {
        input.value = '';
      }
    },
    [track, trackKey]
  );

  const renderVolumeIcon = () => {
    if (isMuted || effectiveVolume === 0) return <VolumeX className="h-4 w-4" />;
    if (effectiveVolume < 45) return <Volume1 className="h-4 w-4" />;
    return <Volume2 className="h-4 w-4" />;
  };

  const isTightLyricsGap = (lyricsSlot?.height ?? 140) < 92;

  /**
   * Renders the active vocal line with the user-selected animation style.
   * Strictly preserves connected Persian/Arabic cursive ligatures in every mode.
   */
  const renderAnimatedActiveLine = () => {
    if (!primaryLine) return null;

    const baseSizeClass = isTightLyricsGap
      ? primaryLine.dir === 'rtl'
        ? 'text-[1.15rem] leading-[1.45] sm:text-[1.35rem]'
        : 'text-[1.1rem] leading-[1.28] tracking-[-0.015em] sm:text-[1.3rem]'
      : primaryLine.dir === 'rtl'
        ? 'text-[1.4rem] leading-[1.55] sm:text-[1.85rem]'
        : 'text-[1.35rem] leading-[1.3] tracking-[-0.015em] sm:text-[1.8rem]';

    const seekToLine = () => {
      if (primaryLine.time >= 0) {
        onSeek(Math.max(0, primaryLine.time - syncOffset));
      }
    };

    // 1. TYPEWRITER: Single sliced string text node (NEVER per-letter spans -> 100% joined Persian cursive!)
    if (lyricsAnimationStyle === 'typewriter') {
      const visibleCount = computeTypewriterVisibleCount(
        primaryLine.text,
        activeLineProgress
      );
      const visibleSlice = primaryLine.text.slice(0, visibleCount);
      return (
        <p
          key={`${primaryLine.id}-typewriter`}
          dir={primaryLine.dir}
          data-testid="floating-lyric-active"
          data-lyric-active="true"
          data-lyric-effect="typewriter"
          onClick={seekToLine}
          className={`nexa-lyrics-font pointer-events-auto line-clamp-2 max-w-full cursor-pointer font-bold ${baseSizeClass} ${activePalettePresentation.className}`}
          style={{
            ...STRICT_FRAMELESS_STYLE,
            ...activePalettePresentation.style,
          }}
        >
          {visibleSlice}
          <span
            aria-hidden="true"
            className="nexa-typewriter-cursor"
            style={{
              backgroundColor: highlightColors.primary,
              boxShadow: `0 0 10px ${highlightColors.glow}`,
            }}
          />
        </p>
      );
    }

    // 2. WORD-BY-WORD RISE: Splits strictly by spaces into whole intact words (preserving Persian letter joins!)
    if (lyricsAnimationStyle === 'word-rise') {
      const words = splitLyricWords(primaryLine.text);
      const totalStaggerWindow = Math.min(activeLineDurationSec * 0.52, 2.2);
      const perWordStep =
        words.length > 1 ? totalStaggerWindow / (words.length - 1) : 0;

      return (
        <p
          key={`${primaryLine.id}-word-rise`}
          dir={primaryLine.dir}
          data-testid="floating-lyric-active"
          data-lyric-active="true"
          data-lyric-effect="word-rise"
          onClick={seekToLine}
          className={`nexa-lyrics-font pointer-events-auto flex max-w-full cursor-pointer flex-wrap items-baseline justify-center gap-x-[0.34em] gap-y-0.5 font-bold ${baseSizeClass}`}
          style={STRICT_FRAMELESS_STYLE}
        >
          {words.map((word, idx) => (
            <span
              key={`${primaryLine.id}-w-${idx}`}
              data-lyric-word="true"
              className={`nexa-lyric-word-rise ${activePalettePresentation.className}`}
              style={{
                ...activePalettePresentation.style,
                animationDelay: `${Math.round(idx * perWordStep * 1000)}ms`,
              }}
            >
              {word}
            </span>
          ))}
        </p>
      );
    }

    // 3. KARAOKE GLOW: Smooth progressive luminous color fill sweeping RTL (270deg) or LTR (90deg)
    if (lyricsAnimationStyle === 'karaoke-glow') {
      const fillPercent = Math.round(
        Math.max(4, Math.min(100, activeLineProgress * 104))
      );
      const softEdge = Math.min(100, fillPercent + 9);
      const gradientDirection = primaryLine.dir === 'rtl' ? '270deg' : '90deg';
      const unlitColor = 'rgba(255, 255, 255, 0.34)';

      return (
        <p
          key={`${primaryLine.id}-karaoke`}
          dir={primaryLine.dir}
          data-testid="floating-lyric-active"
          data-lyric-active="true"
          data-lyric-effect="karaoke-glow"
          onClick={seekToLine}
          className={`nexa-lyrics-font pointer-events-auto line-clamp-2 max-w-full cursor-pointer bg-clip-text font-bold text-transparent ${baseSizeClass}`}
          style={{
            ...STRICT_FRAMELESS_STYLE,
            backgroundImage: `linear-gradient(${gradientDirection}, ${highlightColors.primary} 0%, ${highlightColors.secondary} ${fillPercent}%, ${unlitColor} ${softEdge}%, ${unlitColor} 100%)`,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            filter: `drop-shadow(0 3px 16px rgba(0, 0, 0, 0.8)) drop-shadow(0 0 22px ${highlightColors.glow})`,
          }}
        >
          {primaryLine.text}
        </p>
      );
    }

    // 4. SPOTLIGHT POP / 5. SOFT FADE / 6. BLUR RISE
    const effectClass =
      lyricsAnimationStyle === 'spotlight-pop'
        ? 'nexa-lyric-spotlight-pop'
        : lyricsAnimationStyle === 'soft-fade'
          ? 'nexa-lyric-soft-fade'
          : 'nexa-lyric-blur-rise';

    return (
      <p
        key={`${primaryLine.id}-${lyricsAnimationStyle}`}
        dir={primaryLine.dir}
        data-testid="floating-lyric-active"
        data-lyric-active="true"
        data-lyric-effect={lyricsAnimationStyle}
        onClick={seekToLine}
        className={`nexa-lyrics-font ${effectClass} pointer-events-auto line-clamp-2 max-w-full cursor-pointer font-bold ${baseSizeClass} ${activePalettePresentation.className}`}
        style={{
          ...STRICT_FRAMELESS_STYLE,
          ...activePalettePresentation.style,
        }}
      >
        {primaryLine.text}
      </p>
    );
  };

  if (!track) {
    return (
      <section
        aria-label="Fullscreen Now Playing"
        data-testid="fullscreen-player"
        className="relative z-20 flex h-full w-full flex-col items-center justify-between px-6 py-7 sm:px-12 sm:py-10"
      >
        {/* Ultra-clean top bar (zero Exit Fullscreen / Lyrics text clutter) */}
        <div
          data-testid="fullscreen-top-bar"
          className="flex w-full max-w-[1040px] items-center justify-between"
        >
          <span className="text-[11px] font-semibold tracking-[0.2em] text-white/55 uppercase">
            NEXA MUSIC
          </span>
          <button
            type="button"
            onClick={onExitFullscreen}
            aria-label="Exit Fullscreen (Esc)"
            title="Exit Fullscreen (Esc)"
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Minimize2 className="h-4 w-4" />
          </button>
        </div>

        <div className="mmd-glass my-auto flex max-w-md flex-col items-center rounded-3xl border border-white/15 bg-[#0a1019]/70 px-8 py-10 text-center shadow-[0_32px_90px_rgba(0,0,0,0.72)]">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/14 bg-white/[0.06]">
            <Music2 className="h-7 w-7" style={{ color: accentColor }} />
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-white">
            No Track Selected
          </h1>
          <p className="mt-2 text-sm text-white/60">
            Select a local music folder or audio files to enjoy fullscreen playback.
          </p>
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                onExitFullscreen();
                onOpenImport();
              }}
              className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-[#061214]"
              style={{ backgroundColor: accentColor }}
            >
              <FolderOpen className="h-4 w-4" />
              <span>Select Music</span>
            </button>
          </div>
        </div>
        <div />
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      aria-label="Fullscreen Now Playing"
      data-testid="fullscreen-player"
      data-lyrics-open={lyricsOpen ? 'true' : 'false'}
      data-lyrics-effect={lyricsAnimationStyle}
      className="relative z-20 flex h-full w-full flex-col items-center justify-between overflow-hidden px-6 py-6 sm:px-12 sm:py-8"
    >
      {/* Hidden custom .lrc file picker */}
      <input
        ref={lrcFileInputRef}
        type="file"
        accept=".lrc,.txt,text/plain"
        onChange={handleCustomLrcFileUpload}
        aria-label="Upload custom LRC lyrics file"
        className="sr-only"
      />

      {/* Ultra-Clean Top Bar: Zero "Exit Fullscreen" or "Lyrics" text pills */}
      <div
        data-testid="fullscreen-top-bar"
        className="relative z-20 flex w-full max-w-[1040px] items-center justify-between"
      >
        <div className="flex items-center gap-2.5">
          <EqualizerIcon
            isPlaying={isPlaying}
            accentColor={accentColor}
            getFrequencyLevels={getFrequencyLevels}
          />
          <span className="text-[11px] font-semibold tracking-[0.2em] text-white/60 uppercase">
            {track.album}
          </span>
        </div>
      </div>

      {/* Main Stage: Strictly Locked Centered Artwork + Track Info Block (0px shift when Lyrics toggles) */}
      <div className="flex w-full max-w-[1040px] flex-1 flex-col items-center justify-center py-2">
        <div
          ref={heroRef}
          data-testid="fullscreen-hero-block"
          className="my-auto flex w-full flex-col items-center justify-center gap-7 md:flex-row md:gap-14"
        >
          <div
            data-testid="fullscreen-artwork"
            className="relative aspect-square w-[min(64vw,300px)] shrink-0 overflow-hidden rounded-[28px] ring-1 ring-white/18 sm:w-[min(42vh,380px)]"
            style={{
              boxShadow: `0 38px 95px rgba(0, 0, 0, 0.72), 0 0 80px ${track.palette.glowRgba}`,
            }}
          >
            <AlbumArtwork track={track} />
          </div>

          <div className="flex min-w-0 max-w-[480px] flex-col items-center text-center md:items-start md:text-left">
            <p className="text-xs font-semibold tracking-[0.22em] text-white/55 uppercase">
              NOW PLAYING
            </p>
            <h1
              dir="auto"
              data-testid="fullscreen-track-title"
              className="nexa-lyrics-font mt-2 line-clamp-2 text-3xl leading-[1.12] font-extrabold tracking-tight text-white sm:text-5xl"
            >
              {track.title}
            </h1>
            <p
              dir="auto"
              data-testid="fullscreen-track-artist"
              className="nexa-lyrics-font mt-2 text-lg font-medium text-white/75 sm:text-xl"
            >
              {track.artist}
            </p>
            <p className="mt-1 text-xs font-medium tracking-wide text-white/45">
              {track.album} · {track.year} · {track.genre}
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 md:justify-start">
              <button
                type="button"
                onClick={onToggleLike}
                aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
                aria-pressed={isLiked}
                className="mmd-glass inline-flex items-center gap-2 rounded-full border border-white/14 bg-white/[0.08] px-4 py-2 text-xs font-semibold text-white/90 transition-colors hover:bg-white/[0.16]"
              >
                <Heart
                  className="h-4 w-4"
                  style={{
                    color: isLiked ? accentColor : 'rgba(255,255,255,0.8)',
                    fill: isLiked ? accentColor : 'transparent',
                  }}
                />
                <span>{isLiked ? 'Liked' : 'Add to Liked'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenEqualizer}
                aria-label="Open 10-Band Equalizer"
                className="mmd-glass inline-flex items-center gap-2 rounded-full border border-white/14 bg-white/[0.08] px-4 py-2 text-xs font-semibold text-white/85 transition-colors hover:bg-white/[0.16]"
              >
                <SlidersHorizontal
                  className="h-3.5 w-3.5"
                  style={{ color: eqEnabled ? accentColor : undefined }}
                />
                <span>Equalizer</span>
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* INDEPENDENT FRAMELESS FLOATING LYRICS OVERLAY — Zero layout shift, centered at exact midpoint between hero bottom & dock top */}
      {lyricsOpen && lyricsSlot && lyricsSlot.height > 20 && (
        <div
          data-testid="fullscreen-floating-lyrics"
          data-lyrics-palette={paletteConfig.id}
          data-lyrics-effect={lyricsAnimationStyle}
          aria-live="polite"
          className="pointer-events-none absolute inset-x-0 z-20 flex flex-col items-center justify-center px-6 text-center sm:px-12"
          style={{
            ...STRICT_FRAMELESS_STYLE,
            top: `${lyricsSlot.top}px`,
            height: `${lyricsSlot.height}px`,
          }}
        >
          <div
            className="flex max-h-full w-full max-w-[940px] flex-col items-center justify-center"
            style={STRICT_FRAMELESS_STYLE}
          >
            {whisperRunning ? (
              <div
                className="nexa-lyric-enter flex flex-col items-center gap-1.5"
                style={STRICT_FRAMELESS_STYLE}
              >
                <p
                  className="nexa-lyrics-font inline-flex items-center gap-2 text-base font-semibold text-white/90 sm:text-lg"
                  style={{
                    ...STRICT_FRAMELESS_STYLE,
                    textShadow: '0 2px 14px rgba(0,0,0,0.8)',
                  }}
                >
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    style={{ color: accentColor }}
                  />
                  <span>{whisperProgressText || 'Transcribing offline…'}</span>
                </p>
                <button
                  type="button"
                  onClick={handleCancelWhisper}
                  className="pointer-events-auto text-xs font-medium text-white/50 transition-colors hover:text-white/90"
                  style={{
                    ...STRICT_FRAMELESS_STYLE,
                    textShadow: '0 1px 10px rgba(0,0,0,0.75)',
                  }}
                >
                  Cancel
                </button>
              </div>
            ) : lyricsLoading ? (
              <p
                className="nexa-lyrics-font inline-flex items-center gap-2 text-base font-medium text-white/75"
                style={{
                  ...STRICT_FRAMELESS_STYLE,
                  textShadow: '0 2px 14px rgba(0,0,0,0.8)',
                }}
              >
                <Loader2
                  className="h-4 w-4 animate-spin"
                  style={{ color: accentColor }}
                />
                <span>{lyricsStatusText || 'Loading lyrics…'}</span>
              </p>
            ) : lyricsDoc && lyricsDoc.lines.length > 0 ? (
              /* Strict vocal timing: when before first vocal line or on a blank instrumental line, render NOTHING */
              primaryLine ? (
                <div
                  className="flex w-full flex-col items-center justify-center gap-1"
                  style={STRICT_FRAMELESS_STYLE}
                >
                  {renderAnimatedActiveLine()}

                  {upcomingLine && !isTightLyricsGap && (
                    <button
                      key={`next-${upcomingLine.id}`}
                      type="button"
                      dir={upcomingLine.dir}
                      data-testid="floating-lyric-next"
                      onClick={() => {
                        if (upcomingLine.time >= 0) {
                          onSeek(Math.max(0, upcomingLine.time - syncOffset));
                        }
                      }}
                      className={`nexa-lyrics-font nexa-lyric-preview-enter pointer-events-auto line-clamp-1 max-w-[85%] cursor-pointer text-sm font-normal text-white/45 transition-opacity duration-300 hover:text-white/80 sm:text-[0.95rem] ${
                        upcomingLine.dir === 'rtl'
                          ? 'leading-[1.6]'
                          : 'tracking-[-0.005em]'
                      }`}
                      style={{
                        ...STRICT_FRAMELESS_STYLE,
                        textShadow: '0 2px 12px rgba(0, 0, 0, 0.78)',
                      }}
                    >
                      {upcomingLine.text}
                    </button>
                  )}
                </div>
              ) : null
            ) : (
              <div
                className="flex flex-col items-center gap-1.5"
                style={STRICT_FRAMELESS_STYLE}
              >
                <p
                  className="nexa-lyrics-font text-base font-medium text-white/60"
                  style={{
                    ...STRICT_FRAMELESS_STYLE,
                    textShadow: '0 2px 14px rgba(0,0,0,0.82)',
                  }}
                >
                  {lyricsError || lyricsStatusText || 'No lyrics found yet'}
                </p>
                <div
                  className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 text-xs font-medium text-white/55"
                  style={{
                    ...STRICT_FRAMELESS_STYLE,
                    textShadow: '0 1px 10px rgba(0,0,0,0.85)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => void handleTranscribeOfflineWhisper()}
                    className="transition-colors hover:text-white"
                    style={{ ...STRICT_FRAMELESS_STYLE, color: accentColor }}
                  >
                    Transcribe Offline (AI)
                  </button>
                  <span className="text-white/25">·</span>
                  <button
                    type="button"
                    onClick={() => lrcFileInputRef.current?.click()}
                    className="transition-colors hover:text-white"
                    style={STRICT_FRAMELESS_STYLE}
                  >
                    Load .lrc
                  </button>
                  <span className="text-white/25">·</span>
                  <button
                    type="button"
                    onClick={handleOpenCustomEditor}
                    className="transition-colors hover:text-white"
                    style={STRICT_FRAMELESS_STYLE}
                  >
                    Paste Lyrics
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Floating Glass Playback Dock (with discreet icon-only Lyrics, Palette/Effects, and Exit Fullscreen controls) */}
      <div
        ref={dockRef}
        data-testid="fullscreen-dock"
        className="mmd-glass relative z-30 w-full max-w-[820px] rounded-3xl border border-white/14 bg-[#080d16]/62 px-6 py-4 shadow-[0_28px_80px_rgba(0,0,0,0.62)] sm:px-8 sm:py-5"
      >
        {/* Progress bar */}
        <div className="group relative flex h-5 items-center">
          <div className="h-[4px] w-full overflow-hidden rounded-full bg-white/16">
            <div
              className="h-full rounded-full"
              style={{
                width: `${progressPercent}%`,
                background: `linear-gradient(90deg, ${secondaryColor} 0%, ${accentColor} 100%)`,
              }}
            />
          </div>
          <div
            className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: `${progressPercent}%`,
              backgroundColor: accentColor,
              boxShadow: `0 0 16px ${accentGlowRgba}`,
            }}
          />
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.floor(track.duration))}
            step={1}
            value={Math.min(
              Math.max(1, Math.floor(track.duration)),
              Math.floor(currentTime)
            )}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Fullscreen seek position"
            className="pulse-slider absolute inset-0 h-full w-full"
          />
        </div>
        <div className="flex items-center justify-between text-[11px] font-medium tabular-nums text-white/55">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(track.duration)}</span>
        </div>

        {/* Transport, Volume & Discreet Icon-Only Utility Cluster */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <div className="hidden w-36 items-center gap-2 sm:flex">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute volume' : 'Mute volume'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
            >
              {renderVolumeIcon()}
            </button>
            <div className="relative flex h-4 flex-1 items-center">
              <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/16">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${volumePercent}%`,
                    backgroundColor: secondaryColor,
                  }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={effectiveVolume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="Fullscreen volume"
                className="pulse-slider absolute inset-0 h-full w-full"
              />
            </div>
          </div>

          <div className="mx-auto flex items-center gap-5 sm:mx-0 sm:gap-6">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label={shuffle ? 'Disable Shuffle' : 'Enable Shuffle'}
              aria-pressed={shuffle}
              className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-white/10"
              style={{ color: shuffle ? accentColor : 'rgba(255,255,255,0.6)' }}
            >
              <Shuffle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="flex h-10 w-10 items-center justify-center rounded-full text-white/85 hover:bg-white/10 hover:text-white"
            >
              <SkipBack className="h-5 w-5 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#070b10] shadow-[0_0_32px_rgba(255,255,255,0.34)] transition-transform hover:scale-105 active:scale-95"
            >
              {isPlaying ? (
                <Pause className="h-6 w-6 fill-current" />
              ) : (
                <Play className="h-6 w-6 translate-x-[1.5px] fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="flex h-10 w-10 items-center justify-center rounded-full text-white/85 hover:bg-white/10 hover:text-white"
            >
              <SkipForward className="h-5 w-5 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}`}
              aria-pressed={repeatMode !== 'off'}
              className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-white/10"
              style={{
                color:
                  repeatMode !== 'off' ? accentColor : 'rgba(255,255,255,0.6)',
              }}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="h-4 w-4" />
              ) : (
                <Repeat className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Discreet Icon-Only Dock Cluster: Synced Lyrics, Style/Effects Popover, Exit Fullscreen */}
          <div
            ref={toolsAnchorRef}
            className="relative flex w-auto items-center justify-end gap-1.5 sm:w-36"
          >
            <button
              type="button"
              onClick={() => setLyricsOpen((prev) => !prev)}
              aria-label={lyricsOpen ? 'Hide Synced Lyrics' : 'Show Synced Lyrics'}
              aria-pressed={lyricsOpen}
              title={lyricsOpen ? 'Hide Synced Lyrics' : 'Show Synced Lyrics'}
              data-testid="fullscreen-lyrics-toggle"
              className="relative flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-white/70"
              style={{
                color: lyricsOpen ? accentColor : 'rgba(255,255,255,0.62)',
                backgroundColor: lyricsOpen ? 'rgba(255,255,255,0.09)' : 'transparent',
              }}
            >
              <Mic2 className="h-4 w-4" />
              {lyricsOpen && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0.5 h-1 w-1 rounded-full"
                  style={{
                    backgroundColor: accentColor,
                    boxShadow: `0 0 8px ${accentColor}`,
                  }}
                />
              )}
            </button>

            {lyricsOpen && (
              <button
                type="button"
                onClick={() => setToolsOpen((prev) => !prev)}
                aria-label="Lyrics style, animation effect, and offline tools"
                aria-expanded={toolsOpen}
                title="Lyrics Style, Animation & Tools"
                data-testid="lyrics-tools-toggle"
                className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-white/70"
                style={{
                  color: toolsOpen ? accentColor : 'rgba(255,255,255,0.68)',
                  backgroundColor: toolsOpen ? 'rgba(255,255,255,0.12)' : 'transparent',
                }}
              >
                <Palette className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onExitFullscreen}
              aria-label="Exit Fullscreen (Esc)"
              title="Exit Fullscreen (Esc)"
              data-testid="fullscreen-exit-btn"
              className="flex h-8 w-8 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
            >
              <Minimize2 className="h-4 w-4" />
            </button>

            {/* Compact Upward Glassmorphic Popover: Palettes, 6 Animation Effects, Sync Offset & Offline Tools */}
            {lyricsOpen && toolsOpen && (
              <div
                role="dialog"
                aria-label="Lyrics palette, animation effects, and offline tools"
                data-testid="lyrics-tools-popover"
                className="mmd-glass absolute right-0 bottom-12 z-50 w-[320px] rounded-2xl border border-white/15 bg-[#090e18]/92 p-4 text-left shadow-[0_24px_70px_rgba(0,0,0,0.82)] backdrop-blur-2xl"
              >
                <div className="flex items-center justify-between pb-2.5">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-white/85 uppercase">
                      Lyrics Appearance
                    </p>
                    <p className="mt-0.5 text-[11px] text-white/45">
                      {lyricsDoc
                        ? `${SOURCE_LABELS[lyricsDoc.source]}${lyricsDoc.isEstimatedSync ? ' · Paced' : ''}`
                        : '100% Offline Ready'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setToolsOpen(false)}
                    aria-label="Close lyrics tools"
                    className="flex h-6 w-6 items-center justify-center rounded-full text-white/55 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* 6 Selectable Color Palette Swatches */}
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {LYRICS_PALETTE_OPTIONS.map((option) => {
                    const selected = paletteConfig.id === option.id;
                    const swatchBg =
                      option.id === 'adaptive'
                        ? `radial-gradient(circle at 30% 30%, #ffffff 0%, ${accentColor} 68%, #0f172a 100%)`
                        : option.id === 'nexa-gradient'
                          ? `linear-gradient(135deg, ${accentColor} 0%, ${secondaryColor} 100%)`
                          : option.id === 'custom'
                            ? paletteConfig.customColor
                            : option.swatchBackground;

                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleSelectPalette(option.id)}
                        aria-label={`Lyrics palette: ${option.label}`}
                        aria-pressed={selected}
                        data-testid={`lyrics-palette-${option.id}`}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-all ${
                          selected
                            ? 'border-white/45 bg-white/[0.14] text-white'
                            : 'border-white/10 bg-white/[0.04] text-white/70 hover:border-white/25 hover:bg-white/[0.09] hover:text-white'
                        }`}
                      >
                        <span
                          className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full ring-1 ring-white/25"
                          style={{ background: swatchBg }}
                        >
                          {selected && (
                            <Check className="h-2.5 w-2.5 text-[#061014] drop-shadow" />
                          )}
                        </span>
                        <span className="truncate text-[11px] font-semibold">
                          {option.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Hex Color Picker */}
                {paletteConfig.id === 'custom' && (
                  <div className="mt-2.5 flex items-center justify-between rounded-xl border border-white/10 bg-black/35 px-3 py-2">
                    <label
                      htmlFor="nexa-custom-lyrics-color"
                      className="text-[11px] font-medium text-white/70"
                    >
                      Custom Text Color
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-white/60 uppercase">
                        {paletteConfig.customColor}
                      </span>
                      <input
                        id="nexa-custom-lyrics-color"
                        type="color"
                        value={paletteConfig.customColor}
                        onChange={handleCustomColorChange}
                        data-testid="lyrics-custom-color-input"
                        className="h-6 w-7 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                      />
                    </div>
                  </div>
                )}

                {/* 6 Selectable Lyrics Display Effects */}
                <div className="mt-3 border-t border-white/10 pt-3">
                  <p className="mb-1.5 text-[10px] font-semibold tracking-[0.16em] text-white/55 uppercase">
                    Display Effect
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {LYRICS_ANIMATION_OPTIONS.map((effect) => {
                      const selected = lyricsAnimationStyle === effect.id;
                      return (
                        <button
                          key={effect.id}
                          type="button"
                          onClick={() => onChangeLyricsAnimationStyle(effect.id)}
                          aria-pressed={selected}
                          data-testid={`lyrics-effect-${effect.id}`}
                          title={effect.description}
                          className={`rounded-xl border px-2 py-1.5 text-center text-[11px] font-semibold transition-all ${
                            selected
                              ? 'border-white/45 bg-white/[0.15] text-white'
                              : 'border-white/10 bg-white/[0.04] text-white/68 hover:border-white/25 hover:bg-white/[0.09] hover:text-white'
                          }`}
                        >
                          {effect.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sync Offset Controls */}
                <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
                  <span className="text-[11px] font-medium text-white/65">
                    Sync Offset
                  </span>
                  <div
                    className="inline-flex items-center rounded-full border border-white/12 bg-black/40 p-0.5 text-[11px] font-medium text-white/85"
                    aria-label="Lyrics sync offset controls"
                  >
                    <button
                      type="button"
                      onClick={() => handleAdjustOffset(-0.25)}
                      aria-label="Delay lyrics by 0.25 seconds"
                      title="Delay lyrics (-0.25s)"
                      data-testid="lyrics-offset-minus"
                      className="flex h-6 w-6 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/14 hover:text-white"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={handleResetOffset}
                      title="Reset sync offset to 0.00s"
                      data-testid="lyrics-offset-value"
                      className="min-w-[52px] px-1.5 text-center tabular-nums text-white/85 hover:text-white"
                    >
                      {syncOffset >= 0
                        ? `+${syncOffset.toFixed(2)}s`
                        : `${syncOffset.toFixed(2)}s`}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustOffset(0.25)}
                      aria-label="Advance lyrics by 0.25 seconds"
                      title="Advance lyrics (+0.25s)"
                      data-testid="lyrics-offset-plus"
                      className="flex h-6 w-6 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/14 hover:text-white"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Offline Action Buttons: Local Whisper AI, Load .lrc File, Quick Edit / Paste */}
                <div className="mt-3 flex flex-col gap-1.5 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={() => void handleTranscribeOfflineWhisper()}
                    data-testid="lyrics-whisper-btn"
                    className="flex w-full items-center justify-between rounded-xl border border-white/12 bg-white/[0.07] px-3 py-2 text-xs font-semibold text-white/90 transition-colors hover:bg-white/[0.14]"
                  >
                    <span className="inline-flex items-center gap-2">
                      {whisperRunning ? (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          style={{ color: accentColor }}
                        />
                      ) : (
                        <Cpu
                          className="h-3.5 w-3.5"
                          style={{ color: accentColor }}
                        />
                      )}
                      <span>
                        {whisperRunning
                          ? 'Cancel Offline AI'
                          : 'Transcribe Offline (AI)'}
                      </span>
                    </span>
                    <span className="text-[10px] font-medium text-white/45">
                      On-Device
                    </span>
                  </button>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setToolsOpen(false);
                        lrcFileInputRef.current?.click();
                      }}
                      data-testid="lyrics-load-lrc-btn"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2 text-[11px] font-semibold text-white/85 transition-colors hover:bg-white/[0.12] hover:text-white"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Load .lrc</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleOpenCustomEditor}
                      data-testid="lyrics-quick-edit-btn"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2 text-[11px] font-semibold text-white/85 transition-colors hover:bg-white/[0.12] hover:text-white"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Quick Edit</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Compact Quick Edit / Paste Lyrics Modal */}
      {customEditorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-6 backdrop-blur-md"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCustomEditorOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick edit or paste lyrics"
            data-testid="custom-lrc-editor"
            className="mmd-glass flex h-[420px] w-full max-w-xl flex-col gap-3 rounded-3xl border border-white/15 bg-[#090e18]/92 p-5 shadow-[0_32px_90px_rgba(0,0,0,0.82)]"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-white">
                  Quick Edit / Paste Lyrics
                </p>
                <p className="text-xs text-white/55">
                  Paste synced [mm:ss.xx] LRC or plain Persian/English lyrics. Saved locally offline.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => lrcFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-white/[0.08] px-3 py-1.5 text-xs font-semibold text-white/90 hover:bg-white/16"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Choose .lrc</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCustomEditorOpen(false)}
                  aria-label="Close custom lyrics editor"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <textarea
              dir="auto"
              value={customLrcDraft}
              onChange={(e) => setCustomLrcDraft(e.target.value)}
              placeholder={
                '[00:05.00] شب‌های روشن و صدای بارون\n[00:11.00] Midnight echoes floating in the glass'
              }
              aria-label="Custom LRC text input"
              className="nexa-lyrics-font nexa-lyrics-scroll flex-1 resize-none rounded-2xl border border-white/14 bg-black/45 p-4 text-sm leading-relaxed text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCustomEditorOpen(false)}
                className="rounded-full border border-white/12 bg-white/[0.06] px-4 py-1.5 text-xs font-semibold text-white/75 hover:bg-white/12"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCustomLrc}
                disabled={!customLrcDraft.trim()}
                data-testid="save-custom-lrc-btn"
                className="rounded-full px-5 py-1.5 text-xs font-bold text-[#061214] transition-opacity disabled:opacity-40"
                style={{ backgroundColor: accentColor }}
              >
                Save Lyrics
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
