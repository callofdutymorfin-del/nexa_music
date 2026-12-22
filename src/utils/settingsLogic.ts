import {
  AmbientAnimationSpeed,
  ArtworkVariant,
  FallbackArtworkTheme,
  LyricsAnimationStyle,
  PlayerSettings,
  Track,
} from '../types/player';

const VALID_ARTWORK_VARIANTS = new Set<ArtworkVariant>([
  'midnight-echoes',
  'solaris-drift',
  'velvet-static',
  'glacier-pulse',
  'kyoto-rain',
  'obsidian-horizon',
  'amber-nocturne',
  'indigo-prism',
]);

const VALID_SPEEDS = new Set<AmbientAnimationSpeed>([
  'static',
  'slow',
  'normal',
]);

const VALID_LYRICS_ANIMATIONS = new Set<LyricsAnimationStyle>([
  'typewriter',
  'word-rise',
  'karaoke-glow',
  'blur-rise',
  'spotlight-pop',
  'soft-fade',
]);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export interface CustomBackgroundSwatch {
  id: string;
  label: string;
  hex: string;
}

export const CUSTOM_BACKGROUND_SWATCHES: readonly CustomBackgroundSwatch[] = [
  { id: 'obsidian', label: 'Obsidian', hex: '#090d16' },
  { id: 'midnight-navy', label: 'Midnight Navy', hex: '#0b1528' },
  { id: 'deep-emerald', label: 'Deep Emerald', hex: '#071a17' },
  { id: 'royal-plum', label: 'Royal Plum', hex: '#180c24' },
  { id: 'charcoal', label: 'Charcoal', hex: '#121214' },
] as const;

export interface LyricsAnimationOption {
  id: LyricsAnimationStyle;
  label: string;
  shortLabel: string;
  description: string;
}

export const LYRICS_ANIMATION_OPTIONS: readonly LyricsAnimationOption[] = [
  {
    id: 'typewriter',
    label: 'Typewriter',
    shortLabel: 'Typewriter',
    description: 'Live vocal-paced writing with blinking cursor',
  },
  {
    id: 'word-rise',
    label: 'Word-by-Word Rise',
    shortLabel: 'Word Rise',
    description: 'Staggered upward word reveal preserving script joins',
  },
  {
    id: 'karaoke-glow',
    label: 'Karaoke Glow',
    shortLabel: 'Karaoke',
    description: 'Progressive luminous color sweep across the line',
  },
  {
    id: 'blur-rise',
    label: 'Blur Rise',
    shortLabel: 'Blur Rise',
    description: 'Cinematic upward glide with blur-to-sharp focus',
  },
  {
    id: 'spotlight-pop',
    label: 'Spotlight Pop',
    shortLabel: 'Spotlight',
    description: 'Subtle elastic zoom-in with soft luminous halo',
  },
  {
    id: 'soft-fade',
    label: 'Soft Fade',
    shortLabel: 'Soft Fade',
    description: 'Quiet minimalist crossfade with zero motion',
  },
] as const;

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  ambientMotion: true,
  ambientIntensity: 75,
  ambientSpeed: 'normal',
  glassBlurIntensity: 70,
  dynamicAccent: true,
  customBackgroundEnabled: false,
  customBackgroundColor: '#090d16',
  lyricsAnimationStyle: 'blur-rise',
  fallbackArtworkTheme: 'auto',
  minimizeToTrayOnClose: false,
  alwaysOnTopMini: true,
  launchOnWindowsStartup: false,
  persistEqSettings: true,
  crossfadeSeconds: 4,
  highResAudio: true,
};

export interface FallbackThemeOption {
  id: FallbackArtworkTheme;
  label: string;
  swatchA: string;
  swatchB: string;
}

export const FALLBACK_THEME_OPTIONS: FallbackThemeOption[] = [
  { id: 'auto', label: 'Auto (Track Hash)', swatchA: '#30e88d', swatchB: '#7c3aed' },
  { id: 'midnight-echoes', label: 'Midnight Emerald', swatchA: '#30e88d', swatchB: '#2dd4bf' },
  { id: 'solaris-drift', label: 'Solaris Amber', swatchA: '#ff964f', swatchB: '#f43f5e' },
  { id: 'velvet-static', label: 'Velvet Violet', swatchA: '#d977ff', swatchB: '#7c3aed' },
  { id: 'glacier-pulse', label: 'Glacier Cyan', swatchA: '#38bdf8', swatchB: '#6366f1' },
  { id: 'kyoto-rain', label: 'Kyoto Crimson', swatchA: '#fb7185', swatchB: '#2dd4bf' },
  { id: 'obsidian-horizon', label: 'Obsidian Lavender', swatchA: '#a78bfa', swatchB: '#38bdf8' },
  { id: 'amber-nocturne', label: 'Amber Dusk', swatchA: '#f59e0b', swatchB: '#14b8a6' },
  { id: 'indigo-prism', label: 'Indigo Prism', swatchA: '#60a5fa', swatchB: '#c084fc' },
];

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function sanitizePlayerSettings(raw: unknown): PlayerSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PLAYER_SETTINGS };
  }
  const obj = raw as Partial<PlayerSettings>;

  const ambientSpeed: AmbientAnimationSpeed =
    obj.ambientSpeed && VALID_SPEEDS.has(obj.ambientSpeed)
      ? obj.ambientSpeed
      : obj.ambientMotion === false
        ? 'static'
        : DEFAULT_PLAYER_SETTINGS.ambientSpeed;

  const fallbackArtworkTheme: FallbackArtworkTheme =
    obj.fallbackArtworkTheme === 'auto' ||
    (typeof obj.fallbackArtworkTheme === 'string' &&
      VALID_ARTWORK_VARIANTS.has(obj.fallbackArtworkTheme as ArtworkVariant))
      ? obj.fallbackArtworkTheme
      : DEFAULT_PLAYER_SETTINGS.fallbackArtworkTheme;

  const ambientMotion =
    typeof obj.ambientMotion === 'boolean'
      ? obj.ambientMotion && ambientSpeed !== 'static'
      : ambientSpeed !== 'static';

  return {
    ambientMotion,
    ambientIntensity: Math.round(
      clampNum(
        typeof obj.ambientIntensity === 'number'
          ? obj.ambientIntensity
          : DEFAULT_PLAYER_SETTINGS.ambientIntensity,
        0,
        100
      )
    ),
    ambientSpeed,
    glassBlurIntensity: Math.round(
      clampNum(
        typeof obj.glassBlurIntensity === 'number'
          ? obj.glassBlurIntensity
          : DEFAULT_PLAYER_SETTINGS.glassBlurIntensity,
        0,
        100
      )
    ),
    dynamicAccent:
      typeof obj.dynamicAccent === 'boolean'
        ? obj.dynamicAccent
        : DEFAULT_PLAYER_SETTINGS.dynamicAccent,
    customBackgroundEnabled:
      typeof obj.customBackgroundEnabled === 'boolean'
        ? obj.customBackgroundEnabled
        : DEFAULT_PLAYER_SETTINGS.customBackgroundEnabled,
    customBackgroundColor:
      typeof obj.customBackgroundColor === 'string' &&
      HEX_COLOR_RE.test(obj.customBackgroundColor.trim())
        ? obj.customBackgroundColor.trim().toLowerCase()
        : DEFAULT_PLAYER_SETTINGS.customBackgroundColor,
    lyricsAnimationStyle:
      typeof obj.lyricsAnimationStyle === 'string' &&
      VALID_LYRICS_ANIMATIONS.has(obj.lyricsAnimationStyle as LyricsAnimationStyle)
        ? (obj.lyricsAnimationStyle as LyricsAnimationStyle)
        : DEFAULT_PLAYER_SETTINGS.lyricsAnimationStyle,
    fallbackArtworkTheme,
    minimizeToTrayOnClose: false,
    alwaysOnTopMini:
      typeof obj.alwaysOnTopMini === 'boolean'
        ? obj.alwaysOnTopMini
        : DEFAULT_PLAYER_SETTINGS.alwaysOnTopMini,
    launchOnWindowsStartup: false,
    persistEqSettings:
      typeof obj.persistEqSettings === 'boolean'
        ? obj.persistEqSettings
        : DEFAULT_PLAYER_SETTINGS.persistEqSettings,
    crossfadeSeconds: Math.round(
      clampNum(
        typeof obj.crossfadeSeconds === 'number'
          ? obj.crossfadeSeconds
          : DEFAULT_PLAYER_SETTINGS.crossfadeSeconds,
        0,
        12
      )
    ),
    highResAudio:
      typeof obj.highResAudio === 'boolean'
        ? obj.highResAudio
        : DEFAULT_PLAYER_SETTINGS.highResAudio,
  };
}

/**
 * Maps 0..100 glass blur intensity slider to a crisp CSS blur radius (6px..44px).
 */
export function computeGlassBlurPx(intensity: number): number {
  const clamped = clampNum(intensity, 0, 100);
  return Math.round(6 + (clamped / 100) * 38);
}

/**
 * Maps ambient animation speed setting to 4 organic drift loop durations in seconds (14s–22s normal, null when static).
 */
export function computeAmbientDurations(
  speed: AmbientAnimationSpeed
): { a: number; b: number; c: number; d: number } | null {
  if (speed === 'static') return null;
  if (speed === 'slow') return { a: 28, b: 34, c: 40, d: 44 };
  return { a: 14, b: 17, c: 20, d: 22 };
}

/**
 * Toggles Live Ambient Background cleanly while keeping ambientSpeed in sync.
 */
export function toggleLiveAmbientSetting(
  settings: PlayerSettings
): PlayerSettings {
  const currentlyLive = settings.ambientMotion && settings.ambientSpeed !== 'static';
  if (currentlyLive) {
    return {
      ...settings,
      ambientMotion: false,
    };
  }
  return {
    ...settings,
    ambientMotion: true,
    ambientSpeed: settings.ambientSpeed === 'static' ? 'normal' : settings.ambientSpeed,
  };
}

/**
 * Clamps a floating draggable window (Mini Player or Mini Island) within safe viewport bounds.
 */
export function clampFloatingPosition(
  x: number,
  y: number,
  cardWidth: number,
  cardHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 12
): { x: number; y: number } {
  const maxX = Math.max(margin, viewportWidth - cardWidth - margin);
  const maxY = Math.max(margin, viewportHeight - cardHeight - margin);
  return {
    x: Math.round(clampNum(x, margin, maxX)),
    y: Math.round(clampNum(y, margin, maxY)),
  };
}

/**
 * Resolves the effective procedural artwork variant for a track when user sets a preferred
 * default fallback artwork theme (embedded/custom cover art always takes precedence).
 */
export function resolveFallbackArtworkVariant(
  track: Track,
  theme: FallbackArtworkTheme
): ArtworkVariant {
  if (theme === 'auto') return track.artworkVariant;
  if (track.isLocalImport && !track.customCoverUrl) {
    return theme;
  }
  return track.artworkVariant;
}
