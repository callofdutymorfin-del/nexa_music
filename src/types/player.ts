export type RepeatMode = 'off' | 'all' | 'one';

export type NavSection = 'home' | 'search' | 'library' | 'liked' | 'settings';

export type WindowMode = 'full' | 'mini' | 'island' | 'fullscreen';

export type AmbientAnimationSpeed = 'static' | 'slow' | 'normal';

export type LyricsAnimationStyle =
  | 'typewriter'
  | 'word-rise'
  | 'karaoke-glow'
  | 'blur-rise'
  | 'spotlight-pop'
  | 'soft-fade';

export type ArtworkVariant =
  | 'midnight-echoes'
  | 'solaris-drift'
  | 'velvet-static'
  | 'glacier-pulse'
  | 'kyoto-rain'
  | 'obsidian-horizon'
  | 'amber-nocturne'
  | 'indigo-prism';

export type FallbackArtworkTheme = 'auto' | ArtworkVariant;

export interface TrackPalette {
  /** Primary vibrant accent color for active controls, progress end, and highlights */
  accent: string;
  /** Secondary highlight color blended into progress bar and ambient gradients */
  secondary: string;
  /** Warm or contrasting third ambient color for drifting backdrop depth */
  tertiary: string;
  /** Deep canvas base tone */
  base: string;
  /** Soft translucent tint for the glass card edge glow */
  glowRgba: string;
  /** Accent glow shadow for thumbs and indicators */
  accentGlowRgba: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  verified: boolean;
  album: string;
  year: number;
  genre: string;
  duration: number; // in seconds
  initialTime?: number;
  artworkVariant: ArtworkVariant;
  artworkLines: [string, string];
  palette: TrackPalette;
  /** Real audio source URL (nexa-media:// stream URL in Electron, or session object URL in browser preview) */
  audioUrl?: string;
  /** Original disk path in Electron desktop mode (never copied, never deleted by app) */
  filePath?: string;
  /** Custom nexa-media:// streaming URL bound to filePath in Electron */
  mediaUrl?: string;
  /** True for built-in ambient synth tracks whose seamless audio loop maps onto the track duration */
  isSynthesizedSample?: boolean;
  /** True when imported from the user's local files/folders */
  isLocalImport?: boolean;
  /** Embedded cover art (from ID3/FLAC/MP4) or user-replaced / generated poster data URL */
  customCoverUrl?: string | null;
  /** Original embedded cover URL preserved so user can reset manual cover overrides */
  embeddedCoverUrl?: string | null;
  /** Active theme index used by the built-in Canvas poster generator */
  posterThemeIndex?: number;
  /** Uppercase audio format badge (e.g., MP3, FLAC, WAV, OGG, M4A) */
  audioFormat?: string;
  /** Original local file name for imported tracks */
  fileName?: string;
}

export type LibraryTab = 'all' | 'albums' | 'artists' | 'playlists' | 'recent';

export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export type TenBandGains = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface EqPreset {
  id: string;
  name: string;
  bands: TenBandGains; // -12 to +12 dB across 32Hz..16kHz
}

export interface AudioOutputDeviceInfo {
  deviceId: string;
  label: string;
  isDefault: boolean;
}

export interface PlayerSettings {
  ambientMotion: boolean;
  ambientIntensity: number; // 0..100, default 75
  ambientSpeed: AmbientAnimationSpeed; // 'static' | 'slow' | 'normal'
  glassBlurIntensity: number; // 0..100, default 65
  dynamicAccent: boolean;
  customBackgroundEnabled: boolean;
  customBackgroundColor: string;
  lyricsAnimationStyle: LyricsAnimationStyle;
  fallbackArtworkTheme: FallbackArtworkTheme;
  minimizeToTrayOnClose: boolean;
  alwaysOnTopMini: boolean;
  launchOnWindowsStartup: boolean;
  persistEqSettings: boolean;
  crossfadeSeconds: number;
  highResAudio: boolean;
}
