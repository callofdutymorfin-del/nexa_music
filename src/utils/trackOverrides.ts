import { Track } from '../types/player';

export const TRACK_OVERRIDES_STORAGE_KEY = 'nexa-track-metadata-overrides-v1';

export interface TrackMetadataOverride {
  title?: string;
  artist?: string;
  album?: string;
  year?: number;
  updatedAt: number;
}

export type TrackMetadataOverrideMap = Record<string, TrackMetadataOverride>;

export interface TrackMetadataPatch {
  title: string;
  artist: string;
  album: string;
  year?: number | null;
}

/**
 * Generates a stable localStorage override key for a track.
 * Prefers the normalized disk filePath when available so overrides persist
 * across app restarts and re-imports; falls back to track.id.
 */
export function getTrackOverrideKey(track: Pick<Track, 'id' | 'filePath'>): string {
  const normalizedPath = track.filePath?.trim().replace(/\\/g, '/').toLowerCase();
  if (normalizedPath) {
    return `path:${normalizedPath}`;
  }
  return `id:${track.id}`;
}

export function sanitizeYear(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(parsed)) return undefined;
  const rounded = Math.round(parsed);
  if (rounded < 1900 || rounded > 2100) return undefined;
  return rounded;
}

export function sanitizeOverrideEntry(raw: unknown): TrackMetadataOverride | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 140) : undefined;
  const artist = typeof obj.artist === 'string' && obj.artist.trim() ? obj.artist.trim().slice(0, 140) : undefined;
  const album = typeof obj.album === 'string' && obj.album.trim() ? obj.album.trim().slice(0, 140) : undefined;
  const year = sanitizeYear(obj.year);
  if (!title && !artist && !album && year === undefined) return null;
  return {
    ...(title ? { title } : {}),
    ...(artist ? { artist } : {}),
    ...(album ? { album } : {}),
    ...(year !== undefined ? { year } : {}),
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now(),
  };
}

export function loadTrackOverrides(): TrackMetadataOverrideMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(TRACK_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: TrackMetadataOverrideMap = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      const entry = sanitizeOverrideEntry(val);
      if (entry) {
        clean[key] = entry;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function persistTrackOverrides(overrides: TrackMetadataOverrideMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TRACK_OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // Ignore quota errors
  }
}

export function upsertTrackOverride(
  overrides: TrackMetadataOverrideMap,
  track: Pick<Track, 'id' | 'filePath'>,
  patch: TrackMetadataPatch
): TrackMetadataOverrideMap {
  const key = getTrackOverrideKey(track);
  const entry = sanitizeOverrideEntry({
    title: patch.title,
    artist: patch.artist,
    album: patch.album,
    year: patch.year,
    updatedAt: Date.now(),
  });
  if (!entry) {
    return removeTrackOverride(overrides, track);
  }
  return {
    ...overrides,
    [key]: entry,
  };
}

export function removeTrackOverride(
  overrides: TrackMetadataOverrideMap,
  track: Pick<Track, 'id' | 'filePath'>
): TrackMetadataOverrideMap {
  const key = getTrackOverrideKey(track);
  if (!(key in overrides)) return overrides;
  const next = { ...overrides };
  delete next[key];
  return next;
}

export function hasTrackOverride(
  overrides: TrackMetadataOverrideMap,
  track: Pick<Track, 'id' | 'filePath'>
): boolean {
  return getTrackOverrideKey(track) in overrides;
}

export function applyTrackMetadataOverride(
  track: Track,
  overrides: TrackMetadataOverrideMap
): Track {
  const override = overrides[getTrackOverrideKey(track)];
  if (!override) return track;

  const nextTitle = override.title ?? track.title;
  const nextArtist = override.artist ?? track.artist;
  const nextAlbum = override.album ?? track.album;
  const nextYear = override.year ?? track.year;

  if (
    nextTitle === track.title &&
    nextArtist === track.artist &&
    nextAlbum === track.album &&
    nextYear === track.year
  ) {
    return track;
  }

  return {
    ...track,
    title: nextTitle,
    artist: nextArtist,
    album: nextAlbum,
    year: nextYear,
  };
}
