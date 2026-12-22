import { ChangeEvent, useRef, useState } from 'react';
import {
  Check,
  FileAudio,
  FolderOpen,
  FolderPlus,
  Heart,
  ImagePlus,
  ListMusic,
  Maximize2,
  MonitorSpeaker,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Repeat1,
  RotateCcw,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Speaker,
  Trash2,
  Volume1,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { DiskMediaFileRef, getDesktopBridge } from '../desktop/windowBridge';
import {
  AudioOutputDeviceInfo,
  Playlist,
  RepeatMode,
  Track,
} from '../types/player';
import { formatTime, toPercentage } from '../utils/playerLogic';
import { validateAvatarFile } from '../utils/profileLogic';
import { AlbumArtwork } from './AlbumArtwork';
import { EqualizerIcon } from './EqualizerIcon';
import { NexaLogo } from './NexaLogo';

interface MainPlayerCardProps {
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
  isExpanded: boolean;
  eqOpen: boolean;
  eqEnabled: boolean;
  activeEqPresetId: string;
  isImporting: boolean;
  outputDevices: AudioOutputDeviceInfo[];
  activeDeviceId: string;
  isSinkSelectionSupported: boolean;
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
  onToggleExpanded: () => void;
  onOpenEqualizer: () => void;
  onRefreshDevices: () => void;
  onSelectDevice: (deviceId: string) => void;
  onOpenLibrary: () => void;
  onOpenImport: () => void;
  onImportFiles: (files: FileList | File[]) => Promise<void>;
  onImportDiskRefs: (refs: DiskMediaFileRef[]) => Promise<void>;
  onReplaceCoverArt: (trackId: string, file: File) => Promise<void>;
  onGeneratePoster: (trackId: string) => void;
  onResetCoverArt: (trackId: string) => void;
  playlists: Playlist[];
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => void;
  onCreatePlaylistWithTrack: (name: string, trackId: string) => void;
  liveAmbient: boolean;
  onToggleLiveAmbient: () => void;
  onEditTrack?: (track: Track) => void;
}

type ActivePopover = 'none' | 'more' | 'device';

export function MainPlayerCard({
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
  isExpanded,
  eqOpen,
  eqEnabled,
  activeEqPresetId,
  isImporting,
  outputDevices,
  activeDeviceId,
  isSinkSelectionSupported,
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
  onToggleExpanded,
  onOpenEqualizer,
  onRefreshDevices,
  onSelectDevice,
  onOpenLibrary,
  onOpenImport,
  onImportFiles,
  onImportDiskRefs,
  onReplaceCoverArt,
  onGeneratePoster,
  onResetCoverArt,
  playlists,
  onToggleTrackInPlaylist,
  onCreatePlaylistWithTrack,
  liveAmbient,
  onToggleLiveAmbient,
  onEditTrack,
}: MainPlayerCardProps) {
  const [activePopover, setActivePopover] = useState<ActivePopover>('none');
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const emptyFolderInputRef = useRef<HTMLInputElement | null>(null);
  const emptyFilesInputRef = useRef<HTMLInputElement | null>(null);

  const handleEmptyInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const files = input.files ? Array.from(input.files) : [];
    try {
      if (files.length > 0) {
        await onImportFiles(files);
      }
    } finally {
      input.value = '';
    }
  };

  const handleChooseFolder = async () => {
    const refs = await getDesktopBridge().pickMusicFolderNative();
    if (refs === null) {
      emptyFolderInputRef.current?.click();
      return;
    }
    if (refs.length > 0) {
      await onImportDiskRefs(refs);
    }
  };

  const handleChooseFiles = async () => {
    const refs = await getDesktopBridge().pickMusicFilesNative();
    if (refs === null) {
      emptyFilesInputRef.current?.click();
      return;
    }
    if (refs.length > 0) {
      await onImportDiskRefs(refs);
    }
  };

  // Clean dark glassmorphic empty state when no tracks are loaded yet
  if (!track) {
    return (
      <section
        aria-label="Now Playing"
        data-testid="main-player-card"
        data-empty-state="true"
        className={`relative z-10 w-full transition-all duration-500 ${
          isExpanded ? 'max-w-[1120px]' : 'max-w-[1000px]'
        }`}
      >
        <input
          ref={emptyFolderInputRef}
          type="file"
          multiple
          webkitdirectory=""
          onChange={handleEmptyInputChange}
          aria-label="Select local music folder"
          className="sr-only"
        />
        <input
          ref={emptyFilesInputRef}
          type="file"
          multiple
          accept=".mp3,.wav,.flac,.ogg,.m4a,audio/mpeg,audio/wav,audio/flac,audio/ogg,audio/mp4"
          onChange={handleEmptyInputChange}
          aria-label="Select local audio files"
          className="sr-only"
        />

        <div
          className="mmd-glass relative flex flex-col overflow-hidden rounded-3xl border border-white/16 bg-[#0d1420]/42 shadow-[0_34px_95px_rgba(0,0,0,0.62)] md:min-h-[456px] md:flex-row md:items-stretch"
          style={{
            backgroundImage:
              'linear-gradient(135deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.02) 45%, rgba(4, 8, 15, 0.22) 100%)',
            boxShadow:
              '0 34px 95px rgba(0, 0, 0, 0.64), inset 0 1px 0 rgba(255, 255, 255, 0.16)',
          }}
        >
          {/* Left Visual Glass Frame */}
          <div className="relative flex aspect-square w-full shrink-0 flex-col items-center justify-center overflow-hidden rounded-t-3xl bg-[#070d16]/70 p-8 md:aspect-auto md:w-[45%] md:rounded-3xl md:ring-1 md:ring-white/18">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at 35% 32%, ${accentColor}33 0%, transparent 58%), radial-gradient(circle at 72% 70%, ${secondaryColor}2b 0%, transparent 56%)`,
              }}
              aria-hidden="true"
            />
            <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-white/15 bg-black/40 shadow-[0_20px_50px_rgba(0,0,0,0.55)] backdrop-blur-xl">
              <NexaLogo size={64} />
            </div>
            <p className="relative mt-6 text-xs font-semibold tracking-[0.22em] text-white/75 uppercase">
              NEXA MUSIC
            </p>
            <p className="relative mt-1.5 text-[11px] text-white/45">
              Direct Disk Audio Streaming
            </p>
          </div>

          {/* Right Onboarding & Direct Folder / File Picker */}
          <div className="relative flex flex-1 flex-col justify-between gap-6 p-6 sm:p-8 md:w-[55%] lg:px-11 lg:py-10">
            <div>
              <div className="flex items-center gap-2.5">
                <EqualizerIcon
                  isPlaying={false}
                  accentColor={accentColor}
                  getFrequencyLevels={getFrequencyLevels}
                />
                <span className="text-[11px] font-semibold tracking-[0.15em] text-white/60 uppercase">
                  READY FOR YOUR LIBRARY
                </span>
              </div>

              <h1
                data-testid="empty-player-heading"
                className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-[36px] lg:leading-[1.12]"
              >
                Select Your Music Folder
              </h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-white/65">
                Add a folder or individual MP3, FLAC, WAV, OGG, or M4A tracks.
                NEXA MUSIC streams audio directly from your drive without
                copying or altering your files.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => void handleChooseFolder()}
                  data-testid="empty-select-folder-btn"
                  className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-xs font-semibold text-[#061214] shadow-[0_0_30px_rgba(52,211,125,0.28)] transition-transform hover:scale-[1.03] active:scale-[0.98] disabled:opacity-55"
                  style={{ backgroundColor: accentColor }}
                >
                  <FolderOpen className="h-4 w-4" />
                  <span>{isImporting ? 'Scanning...' : 'Select Music Folder'}</span>
                </button>

                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => void handleChooseFiles()}
                  data-testid="empty-select-files-btn"
                  className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-5 py-3 text-xs font-semibold text-white transition-colors hover:bg-white/[0.16] disabled:opacity-55"
                >
                  <FileAudio className="h-4 w-4" />
                  <span>Add Audio Files</span>
                </button>
              </div>
            </div>

            {/* Minimal Bottom Utility Pill */}
            <div className="flex items-center justify-between gap-4 rounded-full border border-white/12 bg-black/32 px-4 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] sm:px-5 sm:py-3">
              <button
                type="button"
                onClick={onOpenLibrary}
                className="inline-flex items-center gap-2 text-xs font-medium text-white/70 transition-colors hover:text-white"
              >
                <ListMusic className="h-4 w-4" />
                <span>Open Library</span>
              </button>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={onToggleLiveAmbient}
                  aria-label={
                    liveAmbient ? 'Live Background: On' : 'Live Background: Off'
                  }
                  aria-pressed={liveAmbient}
                  title={
                    liveAmbient ? 'Live Background: On' : 'Live Background: Off'
                  }
                  data-testid="live-ambient-toggle"
                  className={`relative flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                    liveAmbient
                      ? 'bg-white/[0.08] hover:bg-white/[0.14]'
                      : 'text-white/65 hover:bg-white/10 hover:text-white'
                  }`}
                  style={{ color: liveAmbient ? accentColor : undefined }}
                >
                  <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.85} />
                  {liveAmbient && (
                    <span
                      data-testid="live-ambient-dot"
                      className="absolute bottom-1 h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: accentColor,
                        boxShadow: `0 0 8px ${accentGlowRgba}`,
                      }}
                      aria-hidden="true"
                    />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onOpenEqualizer}
                  aria-label="Audio Equalizer"
                  aria-expanded={eqOpen}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                  style={{
                    color:
                      eqOpen || (eqEnabled && activeEqPresetId !== 'flat')
                        ? accentColor
                        : undefined,
                  }}
                >
                  <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={1.8} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const progressPercent = toPercentage(currentTime, track.duration);
  const effectiveVolume = isMuted ? 0 : volume;
  const volumePercent = toPercentage(effectiveVolume, 100);
  const hasManualCoverOverride =
    Boolean(track.customCoverUrl) &&
    track.customCoverUrl !== track.embeddedCoverUrl;
  const canGeneratePoster = !track.embeddedCoverUrl;
  const hasGeneratedPoster = typeof track.posterThemeIndex === 'number';

  const togglePopover = (target: ActivePopover) => {
    setActivePopover((prev) => {
      const next = prev === target ? 'none' : target;
      if (next === 'device') {
        onRefreshDevices();
      }
      return next;
    });
  };

  const handleCopyTrack = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard
        .writeText(`${track.title} — ${track.artist} (${track.album})`)
        .catch(() => {});
    }
    setCopiedNotice(true);
    setTimeout(() => {
      setCopiedNotice(false);
      setActivePopover('none');
    }, 1100);
  };

  const handleCoverFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const inputEl = event.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;

    const validation = validateAvatarFile(file);
    if (!validation.valid) {
      setCoverError(validation.error);
      inputEl.value = '';
      return;
    }

    setCoverError(null);
    try {
      await onReplaceCoverArt(track.id, file);
      setActivePopover('none');
    } catch {
      setCoverError('Could not apply selected cover image.');
    } finally {
      inputEl.value = '';
    }
  };

  const VolumeIcon =
    effectiveVolume === 0 ? VolumeX : effectiveVolume < 50 ? Volume1 : Volume2;

  return (
    <section
      aria-label="Now Playing"
      data-testid="main-player-card"
      className={`relative z-10 w-full transition-all duration-500 ${
        isExpanded ? 'max-w-[1120px]' : 'max-w-[1000px]'
      }`}
    >
      {/* Hidden cover art file input */}
      <input
        ref={coverInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        onChange={handleCoverFileChange}
        aria-label="Replace track cover art"
        className="sr-only"
      />

      <div
        className="mmd-glass relative flex flex-col overflow-visible rounded-3xl border border-white/16 bg-[#0d1420]/42 shadow-[0_34px_95px_rgba(0,0,0,0.62)] md:min-h-[456px] md:flex-row md:items-stretch"
        style={{
          backgroundImage:
            'linear-gradient(135deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.02) 45%, rgba(4, 8, 15, 0.22) 100%)',
          boxShadow:
            '0 34px 95px rgba(0, 0, 0, 0.64), inset 0 1px 0 rgba(255, 255, 255, 0.16)',
        }}
      >
        {/* Left Half (~45%): Large Square Album Artwork */}
        <div className="group/art relative aspect-square w-full shrink-0 overflow-hidden rounded-t-3xl md:aspect-auto md:w-[45%] md:rounded-3xl md:ring-1 md:ring-white/18 md:shadow-[18px_0_44px_rgba(0,0,0,0.5)]">
          <div className="h-full w-full transition-transform duration-700">
            <AlbumArtwork track={track} />
          </div>

          {/* Subtle glass edge sheen */}
          <div
            className="pointer-events-none absolute inset-0 rounded-t-3xl md:rounded-3xl"
            style={{
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.12) 0%, transparent 32%, transparent 80%, rgba(0,0,0,0.28) 100%)',
            }}
            aria-hidden="true"
          />

          {/* Hover-only cover actions (keeps resting artwork pure) */}
          <div className="absolute right-3.5 bottom-3.5 left-3.5 flex flex-wrap items-center justify-end gap-2 opacity-0 transition-opacity duration-200 group-hover/art:opacity-100 focus-within:opacity-100">
            {canGeneratePoster && (
              <button
                type="button"
                onClick={() => onGeneratePoster(track.id)}
                data-testid="generate-poster-btn"
                aria-label={
                  hasGeneratedPoster
                    ? `Regenerate poster for ${track.title}`
                    : `Generate poster for ${track.title}`
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/68 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-xl transition-colors hover:bg-black/82 focus-visible:outline-2 focus-visible:outline-white/80"
              >
                <Wand2 className="h-3.5 w-3.5" style={{ color: accentColor }} />
                <span>
                  {hasGeneratedPoster ? 'Regenerate Poster' : 'Generate Poster'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              aria-label={`Change cover art for ${track.title}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/60 px-3 py-1.5 text-[11px] font-medium text-white/90 backdrop-blur-xl transition-colors hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white/80"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>Change Cover</span>
            </button>
          </div>
        </div>

        {/* Right Half (~55%): Controls & Metadata */}
        <div className="relative flex flex-1 flex-col justify-between gap-6 p-6 sm:p-8 md:w-[55%] lg:px-11 lg:py-10">
          {/* Top Block: Real-Time 4-Bar Analyser Indicator + Source + Title Row */}
          <div>
            {/* Eyebrow row */}
            <div className="flex items-center gap-2.5">
              <EqualizerIcon
                isPlaying={isPlaying}
                accentColor={accentColor}
                getFrequencyLevels={getFrequencyLevels}
              />
              <span className="text-[11px] font-semibold tracking-[0.15em] text-white/65 uppercase">
                PLAYING FROM ALBUM
              </span>
            </div>

            {/* Title & Artist + Circular Heart & More Buttons */}
            <div className="mt-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1
                    data-testid="track-title"
                    className="truncate text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-[38px] lg:leading-[1.12]"
                  >
                    {track.title}
                  </h1>
                  {onEditTrack && (
                    <button
                      type="button"
                      onClick={() => onEditTrack(track)}
                      data-testid="edit-track-metadata-btn"
                      aria-label={`Edit track info for ${track.title}`}
                      title="Edit track info"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/35 opacity-60 transition-all duration-200 hover:bg-white/10 hover:text-white hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-white/70"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <p
                    data-testid="track-artist"
                    className="truncate text-base font-medium text-white/70 sm:text-lg"
                  >
                    {track.artist}
                  </p>
                  {track.verified && (
                    <span
                      title="Verified Artist"
                      className="inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full transition-colors duration-500"
                      style={{ backgroundColor: accentColor }}
                      aria-hidden="true"
                    >
                      <Check className="h-3 w-3 text-[#061214]" strokeWidth={3.2} />
                    </span>
                  )}
                </div>
              </div>

              {/* Heart & More circular translucent buttons */}
              <div className="relative flex shrink-0 items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onToggleLike}
                  aria-label={
                    isLiked ? `Unlike ${track.title}` : `Like ${track.title}`
                  }
                  aria-pressed={isLiked}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] transition-all duration-200 hover:scale-105 hover:bg-white/[0.15] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
                >
                  <Heart
                    className="h-5 w-5 transition-all duration-300"
                    strokeWidth={2}
                    style={{
                      color: isLiked ? accentColor : 'rgba(255, 255, 255, 0.78)',
                      fill: isLiked ? accentColor : 'transparent',
                    }}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => togglePopover('more')}
                  aria-label="More track options"
                  aria-expanded={activePopover === 'more'}
                  className={`flex h-11 w-11 items-center justify-center rounded-full border transition-all duration-200 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 ${
                    activePopover === 'more'
                      ? 'border-white/25 bg-white/18 text-white'
                      : 'border-white/15 bg-white/[0.08] text-white/80 hover:bg-white/[0.15] hover:text-white'
                  }`}
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>

                {/* More options dropdown */}
                {activePopover === 'more' && (
                  <div
                    role="menu"
                    aria-label="Track actions"
                    className="absolute top-14 right-0 z-40 w-60 rounded-2xl border border-white/15 bg-[#0c111b]/95 p-2 shadow-[0_24px_60px_rgba(0,0,0,0.72)] backdrop-blur-2xl"
                  >
                    <div className="border-b border-white/10 px-3 py-2">
                      <p className="truncate text-xs font-semibold text-white">
                        {track.album}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-white/50">
                        {track.genre} · {track.year}
                      </p>
                    </div>
                    <div className="mt-1 flex flex-col gap-0.5">
                      {canGeneratePoster && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onGeneratePoster(track.id);
                            setActivePopover('none');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-white/90 transition-colors hover:bg-white/10 hover:text-white"
                        >
                          <Wand2
                            className="h-3.5 w-3.5"
                            style={{ color: accentColor }}
                          />
                          <span>
                            {hasGeneratedPoster
                              ? 'Regenerate Poster'
                              : 'Generate Poster'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActivePopover('none');
                          coverInputRef.current?.click();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        <ImagePlus className="h-3.5 w-3.5 text-white/60" />
                        <span>Replace Cover Art</span>
                      </button>

                      {hasManualCoverOverride && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onResetCoverArt(track.id);
                            setActivePopover('none');
                          }}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-white/60" />
                          <span>Reset Cover Art</span>
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActivePopover('none');
                          onOpenImport();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        <FolderPlus className="h-3.5 w-3.5 text-white/60" />
                        <span>Import Local Music</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onOpenLibrary();
                          setActivePopover('none');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        <ListMusic className="h-3.5 w-3.5 text-white/60" />
                        <span>Browse All Tracks</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onSeek(0);
                          setActivePopover('none');
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-white/60" />
                        <span>Restart Track</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleCopyTrack}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        <Share2 className="h-3.5 w-3.5 text-white/60" />
                        <span>
                          {copiedNotice ? 'Copied Track Info' : 'Copy Track Details'}
                        </span>
                      </button>

                      {/* Add / Remove from User Playlists */}
                      <div className="mt-1 border-t border-white/10 pt-1.5">
                        <p className="px-3 py-1 text-[10px] font-semibold tracking-wider text-white/45 uppercase">
                          Add to Playlist
                        </p>
                        <div className="max-h-32 space-y-0.5 overflow-y-auto">
                          {playlists.map((pl) => {
                            const inPl = pl.trackIds.includes(track.id);
                            return (
                              <button
                                key={pl.id}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  onToggleTrackInPlaylist(pl.id, track.id);
                                }}
                                className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                              >
                                <span className="truncate">{pl.name}</span>
                                {inPl && (
                                  <Check
                                    className="h-3.5 w-3.5 shrink-0"
                                    style={{ color: accentColor }}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {creatingPlaylist ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const trimmed = newPlaylistName.trim();
                              if (!trimmed) return;
                              onCreatePlaylistWithTrack(trimmed, track.id);
                              setNewPlaylistName('');
                              setCreatingPlaylist(false);
                              setActivePopover('none');
                            }}
                            className="mt-1 flex gap-1.5 px-2 pb-1"
                          >
                            <input
                              type="text"
                              value={newPlaylistName}
                              onChange={(e) => setNewPlaylistName(e.target.value)}
                              placeholder="Playlist name..."
                              aria-label="New playlist name"
                              autoFocus
                              maxLength={60}
                              className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/45 px-2 py-1 text-xs text-white placeholder:text-white/35 focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={!newPlaylistName.trim()}
                              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[#061214] disabled:opacity-40"
                              style={{ backgroundColor: accentColor }}
                            >
                              Add
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => setCreatingPlaylist(true)}
                            className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                          >
                            <Plus className="h-3.5 w-3.5 text-white/55" />
                            <span>New Playlist</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {coverError && (
              <p role="alert" className="mt-2 text-xs font-medium text-rose-400">
                {coverError}
              </p>
            )}
          </div>

          {/* Progress Bar + Timestamps */}
          <div className="space-y-2.5">
            <div className="group relative flex h-5 items-center">
              {/* Background track */}
              <div className="h-[5px] w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full transition-colors duration-500"
                  style={{
                    width: `${progressPercent}%`,
                    background: `linear-gradient(90deg, ${secondaryColor} 0%, ${accentColor} 100%)`,
                  }}
                />
              </div>

              {/* Glowing thumb */}
              <div
                className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-150 group-hover:scale-125"
                style={{
                  left: `${progressPercent}%`,
                  backgroundColor: accentColor,
                  boxShadow: `0 0 14px ${accentGlowRgba}, 0 0 4px #ffffffaa`,
                }}
                aria-hidden="true"
              />

              {/* Native accessible range input overlay */}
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
                aria-label="Seek track position"
                aria-valuetext={`${formatTime(currentTime)} of ${formatTime(track.duration)}`}
                className="pulse-slider absolute inset-0 h-full w-full"
              />
            </div>

            <div className="flex items-center justify-between text-xs font-medium tabular-nums text-white/60">
              <span data-testid="elapsed-time">{formatTime(currentTime)}</span>
              <span data-testid="duration-time">{formatTime(track.duration)}</span>
            </div>
          </div>

          {/* Main Centered Playback Controls */}
          <div className="flex items-center justify-center gap-6 sm:gap-8 lg:gap-9">
            {/* Shuffle */}
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label={shuffle ? 'Disable Shuffle' : 'Enable Shuffle'}
              aria-pressed={shuffle}
              className="relative flex h-11 w-11 items-center justify-center rounded-full transition-all duration-200 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
              style={{
                color: shuffle ? accentColor : 'rgba(255, 255, 255, 0.72)',
              }}
            >
              <Shuffle className="h-[22px] w-[22px]" strokeWidth={2} />
              {shuffle && (
                <span
                  className="absolute bottom-1 h-1.5 w-1.5 rounded-full transition-colors duration-500"
                  style={{
                    backgroundColor: accentColor,
                    boxShadow: `0 0 8px ${accentGlowRgba}`,
                  }}
                  aria-hidden="true"
                />
              )}
            </button>

            {/* Previous */}
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="flex h-12 w-12 items-center justify-center rounded-full text-white/90 transition-all duration-200 hover:scale-105 hover:bg-white/[0.08] hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
            >
              <SkipBack className="h-7 w-7 fill-current" strokeWidth={1.6} />
            </button>

            {/* Large Solid White Circular Play/Pause Button */}
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-[#070b10] transition-all duration-200 hover:scale-[1.05] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:h-[70px] sm:w-[70px]"
              style={{
                boxShadow: `0 0 36px rgba(255, 255, 255, 0.3), 0 0 56px ${track.palette.glowRgba}`,
              }}
            >
              {isPlaying ? (
                <Pause className="h-7 w-7 fill-current" strokeWidth={1.8} />
              ) : (
                <Play
                  className="h-7 w-7 translate-x-[2px] fill-current"
                  strokeWidth={1.8}
                />
              )}
            </button>

            {/* Next */}
            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="flex h-12 w-12 items-center justify-center rounded-full text-white/90 transition-all duration-200 hover:scale-105 hover:bg-white/[0.08] hover:text-white active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
            >
              <SkipForward className="h-7 w-7 fill-current" strokeWidth={1.6} />
            </button>

            {/* Repeat */}
            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}. Click to change.`}
              aria-pressed={repeatMode !== 'off'}
              className="relative flex h-11 w-11 items-center justify-center rounded-full transition-all duration-200 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
              style={{
                color:
                  repeatMode !== 'off'
                    ? accentColor
                    : 'rgba(255, 255, 255, 0.72)',
              }}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="h-[22px] w-[22px]" strokeWidth={2} />
              ) : (
                <Repeat className="h-[22px] w-[22px]" strokeWidth={2} />
              )}
              {repeatMode !== 'off' && (
                <span
                  className="absolute bottom-1 h-1.5 w-1.5 rounded-full transition-colors duration-500"
                  style={{
                    backgroundColor: accentColor,
                    boxShadow: `0 0 8px ${accentGlowRgba}`,
                  }}
                  aria-hidden="true"
                />
              )}
            </button>
          </div>

          {/* Bottom Utility Bar (Nested Dark Translucent Pill) */}
          <div className="relative">
            {/* Real Audio Output Devices Popover */}
            {activePopover === 'device' && (
              <div
                role="dialog"
                aria-label="Output Devices"
                className="absolute right-0 bottom-16 z-40 w-full max-w-[300px] rounded-2xl border border-white/15 bg-[#0b111b]/95 p-3 shadow-[0_24px_60px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
              >
                <div className="mb-2 flex items-center justify-between px-2">
                  <p className="text-xs font-semibold tracking-wide text-white/70 uppercase">
                    Audio Output
                  </p>
                  <button
                    type="button"
                    onClick={onRefreshDevices}
                    aria-label="Refresh output devices"
                    className="flex h-6 w-6 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="space-y-1">
                  {outputDevices.map((device) => {
                    const isSelected = device.deviceId === activeDeviceId;
                    return (
                      <button
                        key={device.deviceId}
                        type="button"
                        onClick={() => {
                          onSelectDevice(device.deviceId);
                          setActivePopover('none');
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
                          isSelected
                            ? 'bg-white/12 text-white'
                            : 'text-white/75 hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        <Speaker
                          className="h-4 w-4 shrink-0"
                          style={{
                            color: isSelected ? accentColor : undefined,
                          }}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className="truncate text-xs font-semibold"
                            style={{
                              color: isSelected ? accentColor : undefined,
                            }}
                          >
                            {device.label}
                          </p>
                          <p className="truncate text-[11px] text-white/45">
                            {isSinkSelectionSupported
                              ? device.isDefault
                                ? 'Default system output'
                                : 'Direct Web Audio output'
                              : 'Managed by browser / OS'}
                          </p>
                        </div>
                        {isSelected && (
                          <Check
                            className="h-4 w-4 shrink-0"
                            style={{ color: accentColor }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Nested Dark Translucent Utility Pill */}
            <div className="flex items-center justify-between gap-4 rounded-full border border-white/12 bg-black/32 px-4 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] sm:gap-6 sm:px-5 sm:py-3">
              {/* Left: Volume Icon + Sleek Slider */}
              <div className="flex flex-1 items-center gap-3 sm:max-w-[240px]">
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={effectiveVolume === 0 ? 'Unmute volume' : 'Mute volume'}
                  aria-pressed={effectiveVolume === 0}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
                >
                  <VolumeIcon className="h-[19px] w-[19px]" strokeWidth={1.9} />
                </button>

                <div className="group relative flex h-5 flex-1 items-center">
                  <div className="h-[4px] w-full overflow-hidden rounded-full bg-white/16">
                    <div
                      className="h-full rounded-full transition-colors duration-500"
                      style={{
                        width: `${volumePercent}%`,
                        background: `linear-gradient(90deg, ${secondaryColor} 0%, #ffffff 100%)`,
                      }}
                    />
                  </div>
                  <div
                    className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.8)] transition-transform duration-150 group-hover:scale-120"
                    style={{ left: `${volumePercent}%` }}
                    aria-hidden="true"
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={effectiveVolume}
                    onChange={(e) => onVolumeChange(Number(e.target.value))}
                    aria-label="Volume"
                    aria-valuetext={`${effectiveVolume}%`}
                    className="pulse-slider absolute inset-0 h-full w-full"
                  />
                </div>
              </div>

              {/* Right: Live Background, Equalizer, Device, Fullscreen Icons */}
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <div className="group/live relative">
                  <button
                    type="button"
                    onClick={onToggleLiveAmbient}
                    aria-label={
                      liveAmbient
                        ? 'Live Background: On'
                        : 'Live Background: Off'
                    }
                    aria-pressed={liveAmbient}
                    title={
                      liveAmbient
                        ? 'Live Background: On'
                        : 'Live Background: Off'
                    }
                    data-testid="live-ambient-toggle"
                    className={`relative flex h-9 w-9 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-white/70 ${
                      liveAmbient
                        ? 'bg-white/[0.08] hover:bg-white/[0.14]'
                        : 'text-white/65 hover:bg-white/10 hover:text-white'
                    }`}
                    style={{
                      color: liveAmbient ? accentColor : undefined,
                    }}
                  >
                    <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.85} />
                    {liveAmbient && (
                      <span
                        data-testid="live-ambient-dot"
                        className="absolute bottom-1 h-1.5 w-1.5 rounded-full transition-colors duration-500"
                        style={{
                          backgroundColor: accentColor,
                          boxShadow: `0 0 8px ${accentGlowRgba}`,
                        }}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                  {/* Clean glass hover tooltip */}
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute -top-9 left-1/2 z-30 -translate-x-1/2 rounded-lg border border-white/15 bg-[#0b111c]/92 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-white/90 opacity-0 shadow-lg backdrop-blur-xl transition-opacity duration-150 group-hover/live:opacity-100 group-focus-within/live:opacity-100"
                  >
                    {liveAmbient
                      ? 'Live Background: On'
                      : 'Live Background: Off'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActivePopover('none');
                    onOpenEqualizer();
                  }}
                  aria-label="Audio Equalizer"
                  aria-expanded={eqOpen}
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-white/70 ${
                    eqOpen
                      ? 'bg-white/15 text-white'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                  style={{
                    color:
                      eqOpen || (eqEnabled && activeEqPresetId !== 'flat')
                        ? accentColor
                        : undefined,
                  }}
                >
                  <SlidersHorizontal className="h-[18px] w-[18px]" strokeWidth={1.8} />
                </button>

                <button
                  type="button"
                  onClick={() => togglePopover('device')}
                  aria-label="Output Devices"
                  aria-expanded={activePopover === 'device'}
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-white/70 ${
                    activePopover === 'device'
                      ? 'bg-white/15 text-white'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                  style={{
                    color: activePopover === 'device' ? accentColor : undefined,
                  }}
                >
                  <MonitorSpeaker className="h-[18px] w-[18px]" strokeWidth={1.8} />
                </button>

                <button
                  type="button"
                  onClick={onToggleExpanded}
                  aria-label="Enter Fullscreen Now Playing"
                  title="Fullscreen Now Playing"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
                >
                  <Maximize2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
