import { ChangeEvent, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  FileAudio,
  FolderOpen,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { DiskMediaFileRef, getDesktopBridge } from '../desktop/windowBridge';
import {
  AmbientAnimationSpeed,
  FallbackArtworkTheme,
  LyricsAnimationStyle,
  PlayerSettings,
  Track,
  WindowMode,
} from '../types/player';
import {
  loadLyricsPaletteConfig,
  LYRICS_PALETTE_OPTIONS,
  LyricsPaletteConfig,
  LyricsPaletteId,
  saveLyricsPaletteConfig,
} from '../utils/lyricsEngine';
import {
  computeGlassBlurPx,
  CUSTOM_BACKGROUND_SWATCHES,
  FALLBACK_THEME_OPTIONS,
  LYRICS_ANIMATION_OPTIONS,
} from '../utils/settingsLogic';
import { AlbumArtwork } from './AlbumArtwork';

interface SettingsViewProps {
  settings: PlayerSettings;
  accentColor: string;
  currentTrack: Track | null;
  isPlaying: boolean;
  windowMode: WindowMode;
  localTrackCount: number;
  playlistCount: number;
  isImporting: boolean;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onSetWindowMode: (mode: WindowMode) => void;
  onOpenEqualizer: () => void;
  onImportFiles: (files: FileList | File[]) => Promise<void>;
  onImportDiskRefs: (refs: DiskMediaFileRef[]) => Promise<void>;
  onClearLibraryCache: () => Promise<void>;
  onResetSettingsDefaults: () => void;
  onTogglePlay: () => void;
  onBackToNowPlaying: () => void;
}

type SettingsTabId = 'appearance' | 'lyrics' | 'audio-system';

const SETTINGS_TABS: ReadonlyArray<{ id: SettingsTabId; label: string }> = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'lyrics', label: 'Lyrics' },
  { id: 'audio-system', label: 'Audio & System' },
];

const SPEED_OPTIONS: ReadonlyArray<{ id: AmbientAnimationSpeed; label: string }> = [
  { id: 'static', label: 'Static' },
  { id: 'slow', label: 'Slow' },
  { id: 'normal', label: 'Normal' },
];

const WINDOW_MODE_OPTIONS: ReadonlyArray<{ id: WindowMode; label: string }> = [
  { id: 'full', label: 'Full' },
  { id: 'mini', label: 'Mini' },
  { id: 'island', label: 'Island' },
  { id: 'fullscreen', label: 'Fullscreen' },
];

function CompactSwitch({
  checked,
  label,
  accentColor,
  testId,
  onChange,
}: {
  checked: boolean;
  label: string;
  accentColor: string;
  testId?: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      data-testid={testId}
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative h-5 w-9 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
      style={{
        backgroundColor: checked ? accentColor : 'rgba(255,255,255,0.16)',
      }}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function SettingsView({
  settings,
  accentColor,
  currentTrack,
  isPlaying,
  windowMode,
  localTrackCount,
  playlistCount,
  isImporting,
  onUpdateSettings,
  onSetWindowMode,
  onOpenEqualizer,
  onImportFiles,
  onImportDiskRefs,
  onClearLibraryCache,
  onResetSettingsDefaults,
  onTogglePlay,
  onBackToNowPlaying,
}: SettingsViewProps) {
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<SettingsTabId>('appearance');
  const [confirmClear, setConfirmClear] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const [lyricsPalette, setLyricsPalette] = useState<LyricsPaletteConfig>(() =>
    loadLyricsPaletteConfig()
  );

  const blurPx = computeGlassBlurPx(settings.glassBlurIntensity);

  const handleSelectLyricsPalette = (id: LyricsPaletteId) => {
    setLyricsPalette((prev) => saveLyricsPaletteConfig({ ...prev, id }));
  };

  const handleCustomLyricsColor = (e: ChangeEvent<HTMLInputElement>) => {
    const customColor = e.target.value;
    setLyricsPalette((prev) =>
      saveLyricsPaletteConfig({ ...prev, id: 'custom', customColor })
    );
  };

  const handleFileInput = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const files = input.files ? Array.from(input.files) : [];
    try {
      if (files.length > 0) {
        await onImportFiles(files);
        setStatusMessage(`Imported ${files.length} file${files.length === 1 ? '' : 's'}.`);
      }
    } finally {
      input.value = '';
    }
  };

  const handleChooseFolder = async () => {
    const nativeRefs = await getDesktopBridge().pickMusicFolderNative();
    if (nativeRefs === null) {
      folderInputRef.current?.click();
      return;
    }
    if (nativeRefs.length > 0) {
      await onImportDiskRefs(nativeRefs);
      setStatusMessage(
        `Added ${nativeRefs.length} track${nativeRefs.length === 1 ? '' : 's'} from folder.`
      );
    }
  };

  const handleChooseFiles = async () => {
    const nativeRefs = await getDesktopBridge().pickMusicFilesNative();
    if (nativeRefs === null) {
      filesInputRef.current?.click();
      return;
    }
    if (nativeRefs.length > 0) {
      await onImportDiskRefs(nativeRefs);
      setStatusMessage(
        `Added ${nativeRefs.length} track${nativeRefs.length === 1 ? '' : 's'}.`
      );
    }
  };

  const handleConfirmClear = async () => {
    setIsClearing(true);
    try {
      await onClearLibraryCache();
      setConfirmClear(false);
      setStatusMessage('Library cache cleared (local files untouched).');
    } finally {
      setIsClearing(false);
    }
  };

  return (
    <section
      aria-label="NEXA MUSIC Settings"
      data-testid="settings-view"
      className="relative z-10 mx-auto flex max-h-[calc(100vh-6rem)] w-full max-w-xl flex-col gap-3"
    >
      {/* Hidden native folder & files pickers */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        onChange={handleFileInput}
        aria-label="Import folder from settings"
        className="sr-only"
      />
      <input
        ref={filesInputRef}
        type="file"
        multiple
        accept=".mp3,.wav,.flac,.ogg,.m4a,audio/mpeg,audio/wav,audio/flac,audio/ogg,audio/mp4"
        onChange={handleFileInput}
        aria-label="Add files from settings"
        className="sr-only"
      />

      {/* Minimal Header */}
      <div className="flex items-center justify-between px-1">
        <h1 className="text-lg font-semibold tracking-tight text-white">
          Settings
        </h1>
        <button
          type="button"
          onClick={onBackToNowPlaying}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/80 transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Now Playing</span>
        </button>
      </div>

      {/* Minimal Frosted-Glass Segmented Switcher */}
      <div
        role="tablist"
        aria-label="Settings sections"
        data-testid="settings-tabs"
        className="mmd-glass grid grid-cols-3 rounded-2xl border border-white/12 bg-[#0a1019]/58 p-1 shadow-[0_14px_38px_rgba(0,0,0,0.45)]"
      >
        {SETTINGS_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`settings-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-xl px-3 py-2 text-xs font-medium transition-all focus-visible:outline-2 focus-visible:outline-white/70 ${
                active
                  ? 'bg-white/[0.13] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                  : 'text-white/55 hover:text-white/85'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Single Clean Dark Glassmorphic Container */}
      <div
        data-testid="settings-panel"
        className="mmd-glass flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/14 bg-[#0a1019]/64 shadow-[0_28px_80px_rgba(0,0,0,0.62)]"
      >
        {statusMessage && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] bg-white/[0.03] px-5 py-2 text-xs text-white/80">
            <span className="inline-flex items-center gap-2 truncate">
              <Check
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: accentColor }}
              />
              <span className="truncate">{statusMessage}</span>
            </span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-[11px] text-white/45 hover:text-white/80"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* TAB 1: APPEARANCE */}
          {activeTab === 'appearance' && (
            <div
              role="tabpanel"
              aria-label="Appearance"
              data-testid="settings-tabpanel-appearance"
              className="divide-y divide-white/[0.06]"
            >
              {/* Custom Background Color + Conditional Inline Swatch Row */}
              <div className="px-5 py-3.5">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[13px] font-medium text-white/90">
                    Custom Background Color
                  </span>
                  <CompactSwitch
                    checked={settings.customBackgroundEnabled}
                    label="Custom Background Color"
                    accentColor={accentColor}
                    testId="custom-bg-toggle"
                    onChange={(next) =>
                      onUpdateSettings({ customBackgroundEnabled: next })
                    }
                  />
                </div>

                {settings.customBackgroundEnabled && (
                  <div
                    data-testid="custom-bg-picker-panel"
                    className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-0.5"
                  >
                    <div className="flex items-center gap-2">
                      {CUSTOM_BACKGROUND_SWATCHES.map((swatch) => {
                        const selected =
                          settings.customBackgroundColor.toLowerCase() ===
                          swatch.hex.toLowerCase();
                        return (
                          <button
                            key={swatch.id}
                            type="button"
                            data-testid={`custom-bg-swatch-${swatch.id}`}
                            aria-label={swatch.label}
                            aria-pressed={selected}
                            title={`${swatch.label} (${swatch.hex})`}
                            onClick={() =>
                              onUpdateSettings({
                                customBackgroundColor: swatch.hex,
                              })
                            }
                            className={`h-6 w-6 rounded-full transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 ${
                              selected
                                ? 'scale-105 ring-2 ring-white/85 ring-offset-2 ring-offset-[#0a1019]'
                                : 'ring-1 ring-white/25 hover:ring-white/55'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          />
                        );
                      })}
                    </div>

                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-white/75 transition-colors hover:border-white/25 hover:text-white">
                      <input
                        type="color"
                        data-testid="custom-bg-color-input"
                        aria-label="Pick custom background color"
                        value={settings.customBackgroundColor}
                        onChange={(e) =>
                          onUpdateSettings({
                            customBackgroundColor: e.target.value,
                          })
                        }
                        className="h-3.5 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span className="font-mono uppercase">
                        {settings.customBackgroundColor}
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {/* Ambient Intensity */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <label
                  htmlFor="ambient-intensity-slider"
                  className="text-[13px] font-medium text-white/90"
                >
                  Ambient Intensity
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="ambient-intensity-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={settings.ambientIntensity}
                    onChange={(e) =>
                      onUpdateSettings({
                        ambientIntensity: Number(e.target.value),
                      })
                    }
                    aria-label="Ambient Background Intensity"
                    className="w-28 cursor-pointer sm:w-36"
                    style={{ accentColor }}
                  />
                  <span className="w-9 text-right text-xs tabular-nums text-white/55">
                    {settings.ambientIntensity}%
                  </span>
                </div>
              </div>

              {/* Glass Blur */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <label
                  htmlFor="glass-blur-slider"
                  className="text-[13px] font-medium text-white/90"
                >
                  Glass Blur
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="glass-blur-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={settings.glassBlurIntensity}
                    onChange={(e) =>
                      onUpdateSettings({
                        glassBlurIntensity: Number(e.target.value),
                      })
                    }
                    aria-label="Glass Blur Intensity"
                    className="w-28 cursor-pointer sm:w-36"
                    style={{ accentColor }}
                  />
                  <span className="w-9 text-right text-xs tabular-nums text-white/55">
                    {blurPx}px
                  </span>
                </div>
              </div>

              {/* Ambient Motion Speed */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <span className="text-[13px] font-medium text-white/90">
                  Ambient Motion
                </span>
                <div className="inline-flex items-center rounded-lg border border-white/10 bg-black/25 p-0.5">
                  {SPEED_OPTIONS.map((opt) => {
                    const active = settings.ambientSpeed === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          onUpdateSettings({
                            ambientSpeed: opt.id,
                            ambientMotion: opt.id !== 'static',
                          })
                        }
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'text-[#061214]'
                            : 'text-white/60 hover:text-white'
                        }`}
                        style={
                          active ? { backgroundColor: accentColor } : undefined
                        }
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Artwork-Reactive Accent */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <span className="inline-flex items-center gap-2 text-[13px] font-medium text-white/90">
                  <span>Artwork-Reactive Accent</span>
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: accentColor }}
                  />
                </span>
                <CompactSwitch
                  checked={settings.dynamicAccent}
                  label="Artwork-Reactive Accent"
                  accentColor={accentColor}
                  onChange={(next) => onUpdateSettings({ dynamicAccent: next })}
                />
              </div>

              {/* Default Fallback Artwork */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <label
                  htmlFor="fallback-artwork-select"
                  className="text-[13px] font-medium text-white/90"
                >
                  Fallback Artwork
                </label>
                <select
                  id="fallback-artwork-select"
                  aria-label="Default Fallback Artwork Theme"
                  value={settings.fallbackArtworkTheme}
                  onChange={(e) =>
                    onUpdateSettings({
                      fallbackArtworkTheme: e.target
                        .value as FallbackArtworkTheme,
                    })
                  }
                  className="rounded-lg border border-white/12 bg-[#0d1522] px-2.5 py-1.5 text-xs font-medium text-white/90 transition-colors hover:border-white/25 focus-visible:outline-2 focus-visible:outline-white/70"
                >
                  {FALLBACK_THEME_OPTIONS.map((theme) => (
                    <option
                      key={theme.id}
                      value={theme.id}
                      className="bg-[#0a1019] text-white"
                    >
                      {theme.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* TAB 2: LYRICS */}
          {activeTab === 'lyrics' && (
            <div
              role="tabpanel"
              aria-label="Lyrics"
              data-testid="settings-tabpanel-lyrics"
              className="divide-y divide-white/[0.06]"
            >
              {/* Display Animation Effect */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <label
                  htmlFor="lyrics-effect-select"
                  className="text-[13px] font-medium text-white/90"
                >
                  Display Effect
                </label>
                <select
                  id="lyrics-effect-select"
                  data-testid="settings-lyrics-effect-select"
                  aria-label="Lyrics Display Effect"
                  value={settings.lyricsAnimationStyle}
                  onChange={(e) =>
                    onUpdateSettings({
                      lyricsAnimationStyle: e.target
                        .value as LyricsAnimationStyle,
                    })
                  }
                  className="rounded-lg border border-white/12 bg-[#0d1522] px-2.5 py-1.5 text-xs font-medium text-white/90 transition-colors hover:border-white/25 focus-visible:outline-2 focus-visible:outline-white/70"
                >
                  {LYRICS_ANIMATION_OPTIONS.map((opt) => (
                    <option
                      key={opt.id}
                      value={opt.id}
                      className="bg-[#0a1019] text-white"
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Lyrics Text Color Palette */}
              <div className="px-5 py-3.5">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[13px] font-medium text-white/90">
                    Text Color Palette
                  </span>
                  <div className="flex items-center gap-2">
                    {LYRICS_PALETTE_OPTIONS.map((opt) => {
                      const selected = lyricsPalette.id === opt.id;
                      const swatchBg =
                        opt.id === 'custom'
                          ? lyricsPalette.customColor
                          : opt.id === 'adaptive'
                            ? `linear-gradient(135deg, #ffffff 35%, ${accentColor} 100%)`
                            : opt.swatchBackground;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`settings-lyrics-palette-${opt.id}`}
                          aria-label={opt.label}
                          aria-pressed={selected}
                          title={opt.label}
                          onClick={() => handleSelectLyricsPalette(opt.id)}
                          className={`h-5 w-5 rounded-full transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/75 ${
                            selected
                              ? 'scale-110 ring-2 ring-white/85 ring-offset-2 ring-offset-[#0a1019]'
                              : 'ring-1 ring-white/25 hover:ring-white/55'
                          }`}
                          style={{ background: swatchBg }}
                        />
                      );
                    })}
                  </div>
                </div>

                {lyricsPalette.id === 'custom' && (
                  <div className="mt-3 flex items-center justify-end pt-0.5">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-white/75 transition-colors hover:border-white/25 hover:text-white">
                      <input
                        type="color"
                        aria-label="Pick custom lyrics text color"
                        value={lyricsPalette.customColor}
                        onChange={handleCustomLyricsColor}
                        className="h-3.5 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                      <span className="font-mono uppercase">
                        {lyricsPalette.customColor}
                      </span>
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: AUDIO & SYSTEM */}
          {activeTab === 'audio-system' && (
            <div
              role="tabpanel"
              aria-label="Audio & System"
              data-testid="settings-tabpanel-audio-system"
              className="divide-y divide-white/[0.06]"
            >
              {/* Window Mode */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <span className="text-[13px] font-medium text-white/90">
                  Window Mode
                </span>
                <div className="inline-flex items-center rounded-lg border border-white/10 bg-black/25 p-0.5">
                  {WINDOW_MODE_OPTIONS.map((mode) => {
                    const active = windowMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onSetWindowMode(mode.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'text-[#061214]'
                            : 'text-white/60 hover:text-white'
                        }`}
                        style={
                          active ? { backgroundColor: accentColor } : undefined
                        }
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Always-on-Top Mini & Island */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <span className="text-[13px] font-medium text-white/90">
                  Pin Mini &amp; Island on Top
                </span>
                <CompactSwitch
                  checked={settings.alwaysOnTopMini}
                  label="Always-on-Top for Mini Player & Island"
                  accentColor={accentColor}
                  onChange={(next) =>
                    onUpdateSettings({ alwaysOnTopMini: next })
                  }
                />
              </div>

              {/* Crossfade */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <label
                  htmlFor="crossfade-slider"
                  className="text-[13px] font-medium text-white/90"
                >
                  Crossfade
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="crossfade-slider"
                    type="range"
                    min={0}
                    max={12}
                    step={2}
                    value={settings.crossfadeSeconds}
                    onChange={(e) =>
                      onUpdateSettings({
                        crossfadeSeconds: Number(e.target.value),
                      })
                    }
                    aria-label="Crossfade duration"
                    className="w-28 cursor-pointer sm:w-36"
                    style={{ accentColor }}
                  />
                  <span className="w-8 text-right text-xs tabular-nums text-white/55">
                    {settings.crossfadeSeconds === 0
                      ? 'Off'
                      : `${settings.crossfadeSeconds}s`}
                  </span>
                </div>
              </div>

              {/* 10-Band Equalizer */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <span className="text-[13px] font-medium text-white/90">
                  10-Band Equalizer
                </span>
                <button
                  type="button"
                  onClick={onOpenEqualizer}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1.5 text-xs font-medium text-white/85 transition-colors hover:bg-white/12 hover:text-white"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Open EQ</span>
                </button>
              </div>

              {/* Persist EQ Settings */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <span className="text-[13px] font-medium text-white/90">
                  Remember EQ Settings
                </span>
                <CompactSwitch
                  checked={settings.persistEqSettings}
                  label="Persist 10-Band EQ Settings"
                  accentColor={accentColor}
                  onChange={(next) =>
                    onUpdateSettings({ persistEqSettings: next })
                  }
                />
              </div>

              {/* Hi-Res Audio Output */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <span className="text-[13px] font-medium text-white/90">
                  Hi-Res Audio Output
                </span>
                <CompactSwitch
                  checked={settings.highResAudio}
                  label="Lossless Hi-Res Audio Output"
                  accentColor={accentColor}
                  onChange={(next) => onUpdateSettings({ highResAudio: next })}
                />
              </div>

              {/* Music Library */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <span className="text-[13px] font-medium text-white/90">
                  Library
                  <span className="ml-2 text-xs font-normal text-white/45">
                    {localTrackCount} {localTrackCount === 1 ? 'track' : 'tracks'} ·{' '}
                    {playlistCount} {playlistCount === 1 ? 'playlist' : 'playlists'}
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => void handleChooseFolder()}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#061214] transition-opacity hover:opacity-90 disabled:opacity-50"
                    style={{ backgroundColor: accentColor }}
                  >
                    <FolderOpen className="h-3 w-3" />
                    <span>Folder</span>
                  </button>
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => void handleChooseFiles()}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-white/85 transition-colors hover:bg-white/12 disabled:opacity-50"
                  >
                    <FileAudio className="h-3 w-3" />
                    <span>Files</span>
                  </button>
                  {confirmClear ? (
                    <>
                      <button
                        type="button"
                        disabled={isClearing}
                        onClick={handleConfirmClear}
                        className="rounded-lg bg-rose-500 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-rose-400 disabled:opacity-50"
                      >
                        {isClearing ? 'Clearing…' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="rounded-lg border border-white/12 px-2 py-1.5 text-[11px] text-white/65 hover:bg-white/10"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      aria-label="Clear Cache / Reset Library"
                      title="Clear library metadata cache (files on disk are never deleted)"
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-400/20 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-200 transition-colors hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Reset Preferences */}
              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <span className="text-[13px] font-medium text-white/90">
                  Preferences
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onResetSettingsDefaults();
                    setStatusMessage('Settings restored to defaults.');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-white/75 transition-colors hover:bg-white/12 hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset Defaults</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Minimal Uninterrupted Playback Strip */}
        {currentTrack && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/[0.07] bg-black/25 px-5 py-2.5">
            <button
              type="button"
              onClick={onBackToNowPlaying}
              className="flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-white/70"
            >
              <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/15">
                <AlbumArtwork track={currentTrack} showTypography={false} />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-white">
                  {currentTrack.title}
                </p>
                <p className="truncate text-[11px] text-white/50">
                  {currentTrack.artist}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause current track' : 'Play current track'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#070b10] transition-transform hover:scale-105"
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current" />
              )}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
