import { getDesktopBridge, MMDDesktopBridge } from '../desktop/windowBridge';
import { Track } from '../types/player';
import type {
  WhisperChunk,
  WhisperWorkerInbound,
  WhisperWorkerOutbound,
} from '../workers/whisperWorker';

export type LyricsSource =
  | 'sidecar'
  | 'embedded'
  | 'lrclib'
  | 'whisper-offline'
  | 'custom'
  | 'none';

export type LyricsPaletteId =
  | 'adaptive'
  | 'nexa-gradient'
  | 'crystal'
  | 'warm-gold'
  | 'ice-violet'
  | 'custom';

export interface LyricsPaletteOption {
  id: LyricsPaletteId;
  label: string;
  description: string;
  swatchBackground: string;
}

export interface LyricsPaletteConfig {
  id: LyricsPaletteId;
  customColor: string;
}

export interface LyricLine {
  id: string;
  time: number; // in seconds (-1 for raw unsynced lines before pacing)
  text: string;
  dir: 'rtl' | 'ltr';
}

export interface ParsedLyrics {
  lines: LyricLine[];
  isSynced: boolean;
  embeddedOffsetSeconds: number;
  dominantDir: 'rtl' | 'ltr';
}

export interface LyricsDocument {
  trackKey: string;
  rawLrc: string;
  lines: LyricLine[];
  isSynced: boolean;
  isEstimatedSync: boolean;
  source: LyricsSource;
  dominantDir: 'rtl' | 'ltr';
  offsetSeconds: number;
  updatedAt: number;
}

export interface CachedLyricsEntry {
  rawLrc: string;
  source: LyricsSource;
  offsetSeconds: number;
  updatedAt: number;
}

export interface LrcLibCandidate {
  id?: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

export interface WhisperProgressUpdate {
  stage: 'decoding' | 'downloading' | 'loading' | 'transcribing';
  percent: number;
  message: string;
}

export const LYRICS_PALETTE_OPTIONS: readonly LyricsPaletteOption[] = [
  {
    id: 'adaptive',
    label: 'Adaptive',
    description: 'Dynamic album glow',
    swatchBackground:
      'radial-gradient(circle at 30% 30%, #ffffff 0%, #30e88d 65%, #0f172a 100%)',
  },
  {
    id: 'nexa-gradient',
    label: 'NEXA',
    description: 'Signature gradient',
    swatchBackground: 'linear-gradient(135deg, #30e88d 0%, #38bdf8 100%)',
  },
  {
    id: 'crystal',
    label: 'Crystal',
    description: 'Pure minimal white',
    swatchBackground: 'linear-gradient(135deg, #ffffff 0%, #cbd5e1 100%)',
  },
  {
    id: 'warm-gold',
    label: 'Warm Gold',
    description: 'Sunset amber',
    swatchBackground: 'linear-gradient(135deg, #fef3c7 0%, #fbbf24 100%)',
  },
  {
    id: 'ice-violet',
    label: 'Ice Violet',
    description: 'Frosted pastel',
    swatchBackground: 'linear-gradient(135deg, #e0f2fe 0%, #c4b5fd 100%)',
  },
  {
    id: 'custom',
    label: 'Custom',
    description: 'Pick any hex color',
    swatchBackground:
      'conic-gradient(from 45deg, #f43f5e, #fbbf24, #30e88d, #38bdf8, #a855f7, #f43f5e)',
  },
] as const;

export const DEFAULT_LYRICS_PALETTE_CONFIG: LyricsPaletteConfig = {
  id: 'adaptive',
  customColor: '#30e88d',
};

const LYRICS_CACHE_STORAGE_KEY = 'nexa-lyrics-cache-v1';
const LYRICS_PALETTE_STORAGE_KEY = 'nexa-lyrics-palette-v1';
const MAX_CACHE_ENTRIES = 160;
const TIMESTAMP_REGEX = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const OFFSET_TAG_REGEX = /^\[offset:\s*([+-]?\d+)\s*\]$/i;
const METADATA_TAG_REGEX = /^\[(ar|ti|al|by|au|length|re|ve):.*\]$/i;
const RTL_CHAR_REGEX = /[\u0590-\u08FF\uFB1D-\uFDFD\uFE70-\uFEFC]/g;
const LTR_CHAR_REGEX = /[A-Za-z\u00C0-\u024F\u0400-\u04FF]/g;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

const VALID_PALETTE_IDS = new Set<LyricsPaletteId>([
  'adaptive',
  'nexa-gradient',
  'crystal',
  'warm-gold',
  'ice-violet',
  'custom',
]);

/* ---------------- Palette Persistence ---------------- */

export function sanitizeLyricsPaletteConfig(
  input: unknown
): LyricsPaletteConfig {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_LYRICS_PALETTE_CONFIG };
  }
  const candidate = input as Partial<LyricsPaletteConfig>;
  const id: LyricsPaletteId =
    typeof candidate.id === 'string' &&
    VALID_PALETTE_IDS.has(candidate.id as LyricsPaletteId)
      ? (candidate.id as LyricsPaletteId)
      : DEFAULT_LYRICS_PALETTE_CONFIG.id;

  const customColor =
    typeof candidate.customColor === 'string' &&
    HEX_COLOR_REGEX.test(candidate.customColor.trim())
      ? candidate.customColor.trim()
      : DEFAULT_LYRICS_PALETTE_CONFIG.customColor;

  return { id, customColor };
}

export function loadLyricsPaletteConfig(): LyricsPaletteConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_LYRICS_PALETTE_CONFIG };
  }
  try {
    const raw = window.localStorage.getItem(LYRICS_PALETTE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LYRICS_PALETTE_CONFIG };
    return sanitizeLyricsPaletteConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LYRICS_PALETTE_CONFIG };
  }
}

export function saveLyricsPaletteConfig(
  config: LyricsPaletteConfig
): LyricsPaletteConfig {
  const sanitized = sanitizeLyricsPaletteConfig(config);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(
        LYRICS_PALETTE_STORAGE_KEY,
        JSON.stringify(sanitized)
      );
    } catch {
      // Ignore storage errors
    }
  }
  return sanitized;
}

export function hexToRgba(hex: string, alpha: number): string {
  const safeHex = HEX_COLOR_REGEX.test(hex) ? hex : '#30e88d';
  const r = parseInt(safeHex.slice(1, 3), 16);
  const g = parseInt(safeHex.slice(3, 5), 16);
  const b = parseInt(safeHex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/* ---------------- Parsing, Direction & Query Cleaning ---------------- */

/**
 * Detects whether a lyric line is predominantly RTL (Persian, Arabic, Hebrew) or LTR.
 */
export function detectLineDirection(text: string): 'rtl' | 'ltr' {
  const rtlMatches = text.match(RTL_CHAR_REGEX)?.length ?? 0;
  if (rtlMatches === 0) return 'ltr';
  const ltrMatches = text.match(LTR_CHAR_REGEX)?.length ?? 0;
  return rtlMatches >= ltrMatches ? 'rtl' : 'ltr';
}

/**
 * Strips noisy filename/release suffixes, bitrate markers, remix tags,
 * and common website domains (e.g., `musicfile.ir`, `radiojavan.com`, `[320]`, `(Remix)`)
 * so zero-API-key LRCLIB lookup achieves high accuracy on local MP3/FLAC files.
 */
export function cleanTrackQueryText(raw: string): string {
  return raw
    .replace(/\.(mp3|wav|flac|ogg|m4a|aac|opus)$/i, '')
    .replace(/(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:ir|com|net|org|fm|me|io|co|tv|cc)\b/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\(([^)]*(official|audio|video|lyric|hq|hd|visualizer|320|128|kbps|remaster|remix|mix|edit|version|live|acoustic|feat|ft\.)[^)]*)\)/gi, '')
    .replace(/\b(320|128|192|256)\s?kbps\b/gi, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s*[-|–—]\s*$/g, '')
    .replace(/^\s*[-|–—]\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Builds a stable cache key for a track (prefers disk path, falls back to metadata fingerprint).
 */
export function buildTrackLyricsKey(
  track: Pick<Track, 'id' | 'filePath' | 'title' | 'artist' | 'duration'>
): string {
  if (track.filePath && track.filePath.trim()) {
    return `path:${track.filePath.trim().toLowerCase()}`;
  }
  const title = cleanTrackQueryText(track.title || '').toLowerCase();
  const artist = cleanTrackQueryText(track.artist || '').toLowerCase();
  const dur = Math.round(track.duration || 0);
  return `meta:${title}|${artist}|${dur}`;
}

/**
 * Formats seconds into standard `[mm:ss.xx]` LRC timestamp format.
 */
export function formatLrcTimestamp(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const centis = Math.floor((safe - Math.floor(safe)) * 100);
  return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}]`;
}

/**
 * Parses standard `.lrc` text (including multi-timestamp chorus lines, centiseconds/milliseconds,
 * `[offset:ms]` headers, and unsynced plain lyrics fallback) into sorted LyricLine entries.
 */
export function parseLrc(rawText: string): ParsedLyrics {
  const normalized = (rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
  if (!normalized) {
    return {
      lines: [],
      isSynced: false,
      embeddedOffsetSeconds: 0,
      dominantDir: 'ltr',
    };
  }

  let embeddedOffsetSeconds = 0;
  const timedLines: Array<{ time: number; text: string }> = [];
  const plainLines: string[] = [];

  for (const rawLine of normalized.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const offsetMatch = trimmed.match(OFFSET_TAG_REGEX);
    if (offsetMatch) {
      const ms = Number(offsetMatch[1]);
      if (Number.isFinite(ms)) {
        embeddedOffsetSeconds = ms / 1000;
      }
      continue;
    }

    if (METADATA_TAG_REGEX.test(trimmed)) {
      continue;
    }

    const timestamps: number[] = [];
    TIMESTAMP_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = TIMESTAMP_REGEX.exec(trimmed)) !== null) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracRaw = match[3] || '0';
      const frac =
        fracRaw.length === 3
          ? Number(fracRaw) / 1000
          : fracRaw.length === 2
            ? Number(fracRaw) / 100
            : Number(fracRaw) / 10;
      if (
        Number.isFinite(mins) &&
        Number.isFinite(secs) &&
        Number.isFinite(frac)
      ) {
        timestamps.push(mins * 60 + secs + frac);
      }
    }

    const lyricText = trimmed.replace(TIMESTAMP_REGEX, '').trim();
    if (timestamps.length > 0) {
      // Preserve blank timestamped lines (e.g., `[01:12.00] `) so instrumental breaks
      // cleanly clear the floating lyrics until the next vocal timestamp arrives.
      for (const t of timestamps) {
        timedLines.push({ time: Math.max(0, t), text: lyricText });
      }
    } else if (lyricText) {
      plainLines.push(lyricText);
    }
  }

  const hasVocalTimedLine = timedLines.some((item) => item.text.length > 0);
  if (hasVocalTimedLine) {
    timedLines.sort((a, b) => a.time - b.time);
    let rtlCount = 0;
    let vocalCount = 0;
    const lines: LyricLine[] = timedLines.map((item, idx) => {
      const dir = item.text ? detectLineDirection(item.text) : 'ltr';
      if (item.text) {
        vocalCount += 1;
        if (dir === 'rtl') rtlCount += 1;
      }
      return {
        id: `lrc-${idx}-${Math.round(item.time * 100)}`,
        time: item.time,
        text: item.text,
        dir,
      };
    });
    return {
      lines,
      isSynced: true,
      embeddedOffsetSeconds,
      dominantDir: vocalCount > 0 && rtlCount > vocalCount / 2 ? 'rtl' : 'ltr',
    };
  }

  let rtlCount = 0;
  const lines: LyricLine[] = plainLines.map((text, idx) => {
    const dir = detectLineDirection(text);
    if (dir === 'rtl') rtlCount += 1;
    return {
      id: `plain-${idx}`,
      time: -1,
      text,
      dir,
    };
  });

  return {
    lines,
    isSynced: false,
    embeddedOffsetSeconds: 0,
    dominantDir: rtlCount > lines.length / 2 ? 'rtl' : 'ltr',
  };
}

/**
 * Gently paces unsynced plain lyrics evenly across track duration so the frameless
 * fullscreen display still steps cleanly from line to line during playback.
 */
export function buildPacedPlainLyrics(
  lines: readonly LyricLine[],
  durationSeconds?: number
): LyricLine[] {
  if (!lines.length) return [];
  const safeDuration =
    typeof durationSeconds === 'number' &&
    Number.isFinite(durationSeconds) &&
    durationSeconds > 5
      ? durationSeconds
      : Math.max(40, lines.length * 4.5);

  const introMargin = Math.min(12, safeDuration * 0.05);
  const outroMargin = Math.min(14, safeDuration * 0.07);
  const usableSpan = Math.max(5, safeDuration - introMargin - outroMargin);
  const step = usableSpan / lines.length;

  return lines.map((line, idx) => ({
    ...line,
    id: `paced-${idx}-${Math.round((introMargin + idx * step) * 100)}`,
    time: Math.round((introMargin + idx * step) * 100) / 100,
  }));
}

/**
 * Computes clamped 0..1 vocal progress across the active lyric line's duration.
 * Used by real-time Typewriter and Karaoke Glow animations.
 */
export function computeLineProgress(
  effectiveTime: number,
  lineStart: number,
  nextLineStart: number | null,
  fallbackDuration = 4.2
): number {
  const rawDuration =
    nextLineStart !== null && nextLineStart > lineStart
      ? nextLineStart - lineStart
      : fallbackDuration;
  const safeDuration = Math.max(0.6, Math.min(18, rawDuration));
  const elapsed = effectiveTime - lineStart;
  if (elapsed <= 0) return 0;
  if (elapsed >= safeDuration) return 1;
  return elapsed / safeDuration;
}

/**
 * Computes visible character count for single-string Typewriter slicing (`text.slice(0, count)`).
 * Completes typing by ~82% of line duration so listeners can comfortably read the full line.
 * Never splits Persian/Arabic characters into separate spans.
 */
export function computeTypewriterVisibleCount(
  text: string,
  progress: number
): number {
  const total = text.length;
  if (total === 0) return 0;
  const clamped = Math.max(0, Math.min(1, progress));
  const scaled = Math.min(1, clamped / 0.82);
  return Math.max(1, Math.min(total, Math.ceil(scaled * total)));
}

/**
 * Splits a lyric line strictly by whitespace into intact whole words,
 * preserving connected Persian/Arabic cursive letterforms inside every word.
 */
export function splitLyricWords(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

/**
 * Converts raw Whisper ASR timestamp chunks into clean `[mm:ss.xx]` LRC lines.
 */
export function convertWhisperChunksToLrc(
  chunks: ReadonlyArray<{
    text?: string;
    timestamp?: [number | null, number | null] | null;
  }>
): string {
  const outputLines: string[] = [];
  let lastTime = 0;
  let lastText = '';

  for (const chunk of chunks) {
    const cleaned = (chunk.text || '').replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;
    // Skip pure non-verbal Whisper markers like "[Music]" or "(Applause)"
    if (/^[\[(]\s*(music|instrumental|applause|laughter|silence|blank_audio)\s*[\])]$/i.test(cleaned)) {
      continue;
    }

    const rawStart = chunk.timestamp?.[0];
    const startTime =
      typeof rawStart === 'number' && Number.isFinite(rawStart) && rawStart >= 0
        ? rawStart
        : lastTime + 2.5;

    // Avoid back-to-back exact duplicate Whisper hallucinations
    if (cleaned.toLowerCase() === lastText.toLowerCase() && Math.abs(startTime - lastTime) < 1.2) {
      continue;
    }

    lastTime = startTime;
    lastText = cleaned;
    outputLines.push(`${formatLrcTimestamp(startTime)} ${cleaned}`);
  }

  return outputLines.join('\n');
}

/**
 * Builds a ready-to-render LyricsDocument from raw LRC or plain text.
 * Plain unsynced lyrics are automatically paced cleanly across track duration.
 */
export function buildLyricsDocument(
  trackKey: string,
  rawLrc: string,
  source: LyricsSource,
  options?: {
    offsetSeconds?: number;
    durationSeconds?: number;
    updatedAt?: number;
  }
): LyricsDocument {
  const parsed = parseLrc(rawLrc);
  const effectiveOffset = clampSyncOffset(
    typeof options?.offsetSeconds === 'number'
      ? options.offsetSeconds
      : parsed.embeddedOffsetSeconds
  );

  const isEstimatedSync = !parsed.isSynced && parsed.lines.length > 0;
  const lines = isEstimatedSync
    ? buildPacedPlainLyrics(parsed.lines, options?.durationSeconds)
    : parsed.lines;

  return {
    trackKey,
    rawLrc,
    lines,
    isSynced: parsed.isSynced || isEstimatedSync,
    isEstimatedSync,
    source,
    dominantDir: parsed.dominantDir,
    offsetSeconds: effectiveOffset,
    updatedAt: options?.updatedAt ?? Date.now(),
  };
}

/**
 * Finds the active lyric line index for the current playback time + user sync offset.
 * Positive offset shifts lyrics earlier; negative offset delays lyrics.
 */
export function findActiveLyricIndex(
  lines: readonly LyricLine[],
  currentTime: number,
  offsetSeconds = 0
): number {
  if (!lines.length || !Number.isFinite(currentTime)) return -1;
  if (lines[0].time < 0) return -1;

  const effectiveTime = currentTime + offsetSeconds;
  if (effectiveTime < lines[0].time) return -1;

  let lo = 0;
  let hi = lines.length - 1;
  let best = 0;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= effectiveTime + 0.04) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

/**
 * Clamps a user sync offset cleanly to [-10, +10] seconds.
 */
export function clampSyncOffset(offsetSeconds: number): number {
  if (!Number.isFinite(offsetSeconds)) return 0;
  const clamped = Math.max(-10, Math.min(10, offsetSeconds));
  return Math.round(clamped * 100) / 100;
}

/**
 * Scores LRCLIB search candidates to pick the best exact verbatim match.
 */
export function selectBestLrcLibCandidate(
  candidates: readonly LrcLibCandidate[],
  targetTitle: string,
  targetArtist: string,
  targetDurationSeconds?: number
): LrcLibCandidate | null {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;

  const normTitle = cleanTrackQueryText(targetTitle).toLowerCase();
  const normArtist = cleanTrackQueryText(targetArtist).toLowerCase();
  const hasRealArtist = normArtist.length > 0 && normArtist !== 'unknown artist';

  let bestCandidate: LrcLibCandidate | null = null;
  let bestScore = -Infinity;

  for (const item of candidates) {
    const hasSynced = Boolean(item.syncedLyrics && item.syncedLyrics.trim());
    const hasPlain = Boolean(item.plainLyrics && item.plainLyrics.trim());
    if (!hasSynced && !hasPlain) continue;

    let score = hasSynced ? 100 : 25;

    const itemTitle = (item.trackName || '').trim().toLowerCase();
    const itemArtist = (item.artistName || '').trim().toLowerCase();

    if (normTitle && itemTitle === normTitle) {
      score += 45;
    } else if (
      normTitle &&
      (itemTitle.includes(normTitle) || normTitle.includes(itemTitle))
    ) {
      score += 22;
    }

    if (hasRealArtist) {
      if (itemArtist === normArtist) {
        score += 40;
      } else if (
        itemArtist.includes(normArtist) ||
        normArtist.includes(itemArtist)
      ) {
        score += 20;
      }
    }

    if (
      typeof targetDurationSeconds === 'number' &&
      targetDurationSeconds > 0 &&
      typeof item.duration === 'number' &&
      item.duration > 0
    ) {
      const diff = Math.abs(item.duration - targetDurationSeconds);
      if (diff <= 2) score += 35;
      else if (diff <= 5) score += 20;
      else if (diff <= 12) score += 6;
      else score -= Math.min(30, diff * 0.5);
    }

    if (score > bestScore) {
      bestScore = score;
      bestCandidate = item;
    }
  }

  return bestCandidate;
}

/* ---------------- Local Cache Persistence (Tier 1A) ---------------- */

function readLyricsCacheMap(): Record<string, CachedLyricsEntry> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(LYRICS_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CachedLyricsEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLyricsCacheMap(map: Record<string, CachedLyricsEntry>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const entries = Object.entries(map);
    if (entries.length > MAX_CACHE_ENTRIES) {
      entries.sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
      map = Object.fromEntries(entries.slice(0, MAX_CACHE_ENTRIES));
    }
    window.localStorage.setItem(LYRICS_CACHE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function getCachedLyrics(
  trackKey: string,
  durationSeconds?: number
): LyricsDocument | null {
  const map = readLyricsCacheMap();
  const entry = map[trackKey];
  if (!entry || typeof entry.rawLrc !== 'string' || !entry.rawLrc.trim()) {
    return null;
  }
  const source: LyricsSource =
    entry.source === 'sidecar' ||
    entry.source === 'embedded' ||
    entry.source === 'lrclib' ||
    entry.source === 'whisper-offline' ||
    entry.source === 'custom'
      ? entry.source
      : 'custom';

  const doc = buildLyricsDocument(trackKey, entry.rawLrc, source, {
    offsetSeconds: entry.offsetSeconds,
    durationSeconds,
    updatedAt: entry.updatedAt || Date.now(),
  });
  return doc.lines.length > 0 ? doc : null;
}

export function saveLyricsToCache(
  trackKey: string,
  rawLrc: string,
  source: LyricsSource,
  offsetSeconds?: number,
  durationSeconds?: number
): LyricsDocument {
  const doc = buildLyricsDocument(trackKey, rawLrc, source, {
    offsetSeconds,
    durationSeconds,
  });

  const map = readLyricsCacheMap();
  map[trackKey] = {
    rawLrc,
    source,
    offsetSeconds: doc.offsetSeconds,
    updatedAt: doc.updatedAt,
  };
  writeLyricsCacheMap(map);

  return doc;
}

export function updateCachedLyricsOffset(
  trackKey: string,
  offsetSeconds: number
): void {
  const map = readLyricsCacheMap();
  const existing = map[trackKey];
  if (!existing) return;
  existing.offsetSeconds = clampSyncOffset(offsetSeconds);
  existing.updatedAt = Date.now();
  writeLyricsCacheMap(map);
}

/* ---------------- Tier 2: Free Zero-API-Key LRCLIB Lookup ---------------- */

async function fetchWithTimeout(
  url: string,
  fetchImpl: typeof fetch,
  parentSignal?: AbortSignal,
  timeoutMs = 5000
): Promise<Response> {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
    if (parentSignal) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}

export async function fetchLyricsFromLrcLib(
  track: Pick<Track, 'title' | 'artist' | 'album' | 'duration'>,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<{ lrcText: string; isSynced: boolean } | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const cleanTitle = cleanTrackQueryText(track.title || '');
  const cleanArtist = cleanTrackQueryText(track.artist || '');
  const cleanAlbum = cleanTrackQueryText(track.album || '');
  const hasRealArtist =
    cleanArtist.length > 0 && cleanArtist.toLowerCase() !== 'unknown artist';
  const hasRealAlbum =
    cleanAlbum.length > 0 &&
    cleanAlbum.toLowerCase() !== 'local library' &&
    cleanAlbum.toLowerCase() !== 'unknown album';

  if (!cleanTitle) return null;

  // 2A. Exact /api/get lookup first when artist is known
  if (hasRealArtist) {
    try {
      const params = new URLSearchParams({
        track_name: cleanTitle,
        artist_name: cleanArtist,
      });
      if (hasRealAlbum) params.set('album_name', cleanAlbum);
      if (track.duration && track.duration > 0) {
        params.set('duration', String(Math.round(track.duration)));
      }
      const res = await fetchWithTimeout(
        `https://lrclib.net/api/get?${params.toString()}`,
        fetchImpl,
        signal,
        5000
      );
      if (res.ok) {
        const data = (await res.json()) as LrcLibCandidate;
        if (data.syncedLyrics && data.syncedLyrics.trim()) {
          return { lrcText: data.syncedLyrics.trim(), isSynced: true };
        }
        if (data.plainLyrics && data.plainLyrics.trim()) {
          return { lrcText: data.plainLyrics.trim(), isSynced: false };
        }
      }
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }

  // 2B. Fallback to /api/search for fuzzy/remixed/Persian titles
  try {
    const query = hasRealArtist ? `${cleanArtist} ${cleanTitle}` : cleanTitle;
    const params = new URLSearchParams({ q: query });
    const res = await fetchWithTimeout(
      `https://lrclib.net/api/search?${params.toString()}`,
      fetchImpl,
      signal,
      5000
    );
    if (res.ok) {
      const items = (await res.json()) as LrcLibCandidate[];
      const best = selectBestLrcLibCandidate(
        items,
        cleanTitle,
        cleanArtist,
        track.duration
      );
      if (best?.syncedLyrics && best.syncedLyrics.trim()) {
        return { lrcText: best.syncedLyrics.trim(), isSynced: true };
      }
      if (best?.plainLyrics && best.plainLyrics.trim()) {
        return { lrcText: best.plainLyrics.trim(), isSynced: false };
      }
    }
  } catch (err) {
    if (signal?.aborted) throw err;
  }

  return null;
}

/* ---------------- Tier 3: 100% Offline On-Device Whisper AI ---------------- */

let sharedWhisperWorker: Worker | null = null;

function getOrCreateWhisperWorker(): Worker {
  if (!sharedWhisperWorker) {
    sharedWhisperWorker = new Worker(
      new URL('../workers/whisperWorker.ts', import.meta.url),
      { type: 'module' }
    );
  }
  return sharedWhisperWorker;
}

function resetWhisperWorker(): void {
  if (sharedWhisperWorker) {
    try {
      sharedWhisperWorker.terminate();
    } catch {
      // Ignore termination errors
    }
    sharedWhisperWorker = null;
  }
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function readTrackAudioBuffer(
  track: Track,
  bridge: MMDDesktopBridge
): Promise<ArrayBuffer> {
  const sourceUrl = track.mediaUrl || track.audioUrl;

  if (sourceUrl) {
    try {
      const response = await fetch(sourceUrl);
      if (response.ok) {
        const buf = await response.arrayBuffer();
        if (buf.byteLength > 0) return buf;
      }
    } catch {
      // Fall through to Electron native file reader if available
    }
  }

  if (bridge.isElectron && track.filePath) {
    const res = await bridge.readAudioBase64(track.filePath);
    if (res.ok && res.base64) {
      return base64ToArrayBuffer(res.base64);
    }
    throw new Error(
      res.error || 'Could not read local audio file for offline transcription.'
    );
  }

  throw new Error('Audio stream is unavailable for offline transcription.');
}

/**
 * Decodes any browser-supported audio ArrayBuffer and resamples it to 16 kHz mono Float32Array
 * required by Whisper ONNX models.
 */
async function decodeAudioTo16kMono(arrayBuffer: ArrayBuffer): Promise<Float32Array> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is unavailable in this environment.');
  }

  const audioCtx = new AudioCtx();
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    const targetRate = 16000;
    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offlineCtx = new OfflineAudioContext(1, frameCount, targetRate);

    // Downmix channels cleanly into mono buffer before resampling
    const monoBuffer = offlineCtx.createBuffer(
      1,
      decoded.length,
      decoded.sampleRate
    );
    const monoData = monoBuffer.getChannelData(0);
    const numChannels = decoded.numberOfChannels;
    for (let ch = 0; ch < numChannels; ch += 1) {
      const channelData = decoded.getChannelData(ch);
      const weight = 1 / numChannels;
      for (let i = 0; i < channelData.length; i += 1) {
        monoData[i] += channelData[i] * weight;
      }
    }

    const source = offlineCtx.createBufferSource();
    source.buffer = monoBuffer;
    source.connect(offlineCtx.destination);
    source.start(0);

    const rendered = await offlineCtx.startRendering();
    // Copy to a detached Float32Array so it can be cleanly transferred to the Worker
    return new Float32Array(rendered.getChannelData(0));
  } finally {
    void audioCtx.close().catch(() => {});
  }
}

/**
 * Runs 100% local, zero-API-key Whisper AI transcription inside a dedicated Web Worker.
 * Downloads quantized `onnx-community/whisper-small` on demand (and caches it persistently
 * in browser/Electron Cache Storage for fully offline future use).
 */
export async function transcribeTrackOfflineWithWhisper(
  track: Track,
  options?: {
    bridge?: MMDDesktopBridge;
    signal?: AbortSignal;
    onProgress?: (update: WhisperProgressUpdate) => void;
  }
): Promise<{ doc: LyricsDocument } | { error: string }> {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return {
      error: 'Offline Whisper AI requires Web Worker support.',
    };
  }

  const bridge = options?.bridge ?? getDesktopBridge();
  const trackKey = buildTrackLyricsKey(track);

  try {
    if (options?.signal?.aborted) {
      return { error: 'Offline transcription cancelled.' };
    }

    options?.onProgress?.({
      stage: 'decoding',
      percent: 4,
      message: 'Decoding audio for offline Whisper AI…',
    });

    const rawBuffer = await readTrackAudioBuffer(track, bridge);
    if (options?.signal?.aborted) {
      return { error: 'Offline transcription cancelled.' };
    }

    const pcm16k = await decodeAudioTo16kMono(rawBuffer);
    if (options?.signal?.aborted) {
      return { error: 'Offline transcription cancelled.' };
    }

    const worker = getOrCreateWhisperWorker();
    const jobId = `whisper-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const chunks = await new Promise<WhisperChunk[]>((resolve, reject) => {
      const cleanup = () => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onWorkerError);
        if (options?.signal) {
          options.signal.removeEventListener('abort', onAbort);
        }
      };

      const onAbort = () => {
        cleanup();
        resetWhisperWorker();
        reject(new Error('Offline transcription cancelled.'));
      };

      const onMessage = (event: MessageEvent<WhisperWorkerOutbound>) => {
        const data = event.data;
        if (!data || data.jobId !== jobId) return;

        if (data.type === 'progress') {
          options?.onProgress?.({
            stage: data.stage,
            percent: data.percent,
            message: data.message,
          });
        } else if (data.type === 'complete') {
          cleanup();
          resolve(data.chunks);
        } else if (data.type === 'error') {
          cleanup();
          reject(new Error(data.message));
        }
      };

      const onWorkerError = (event: ErrorEvent) => {
        cleanup();
        resetWhisperWorker();
        reject(
          new Error(
            event.message || 'Offline Whisper worker encountered an error.'
          )
        );
      };

      if (options?.signal) {
        if (options.signal.aborted) {
          onAbort();
          return;
        }
        options.signal.addEventListener('abort', onAbort, { once: true });
      }

      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onWorkerError);

      const message: WhisperWorkerInbound = {
        type: 'transcribe',
        jobId,
        audio: pcm16k,
      };
      worker.postMessage(message, [pcm16k.buffer]);
    });

    const lrcText = convertWhisperChunksToLrc(chunks);
    if (!lrcText.trim()) {
      return {
        error:
          'No vocal lyrics detected in this audio. Try loading a .lrc file or pasting lyrics.',
      };
    }

    const doc = saveLyricsToCache(
      trackKey,
      lrcText,
      'whisper-offline',
      0,
      track.duration
    );
    return { doc };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Offline Whisper AI transcription could not complete.';
    return { error: message };
  }
}

/* ---------------- Master Zero-API-Key Offline-First Orchestrator ---------------- */

export interface ResolveLyricsResult {
  doc: LyricsDocument | null;
  statusMessage?: string;
}

/**
 * Resolves lyrics automatically with ZERO external API keys:
 *  - Tier 1 (100% Offline): Local persistent cache -> Electron sidecar `.lrc` -> Embedded ID3/Vorbis lyrics
 *  - Tier 2 (Free Online, Silent Fail if Offline): LRCLIB exact `/api/get` then `/api/search` (prefers synced, paces plain lyrics)
 *  - Tier 3 (On-Demand Offline AI): Triggered explicitly by user via `transcribeTrackOfflineWithWhisper`
 */
export async function resolveLyricsForTrack(
  track: Track,
  options?: {
    skipCache?: boolean;
    bridge?: MMDDesktopBridge;
    fetchImpl?: typeof fetch;
    signal?: AbortSignal;
    onTierProgress?: (label: string) => void;
  }
): Promise<ResolveLyricsResult> {
  const bridge = options?.bridge ?? getDesktopBridge();
  const fetchImpl = options?.fetchImpl ?? fetch;
  const trackKey = buildTrackLyricsKey(track);

  // Tier 1A: Local cache (instant, 100% offline)
  if (!options?.skipCache) {
    const cached = getCachedLyrics(trackKey, track.duration);
    if (cached && cached.lines.length > 0) {
      return { doc: cached };
    }
  }

  // Tier 1B: Sidecar `.lrc` & embedded ID3/Vorbis tags on disk (Electron, 100% offline)
  if (bridge.isElectron && track.filePath) {
    options?.onTierProgress?.('Checking local .lrc & embedded lyrics…');
    const localResult = await bridge.readLocalLyrics(track.filePath);
    if (options?.signal?.aborted) return { doc: null };
    if (localResult.found && localResult.lrcText) {
      const source: LyricsSource =
        localResult.source === 'embedded' ? 'embedded' : 'sidecar';
      const doc = saveLyricsToCache(
        trackKey,
        localResult.lrcText,
        source,
        undefined,
        track.duration
      );
      if (doc.lines.length > 0) {
        return { doc };
      }
    }
  }

  // Tier 2: Free zero-API-key LRCLIB lookup (fails silently if offline)
  options?.onTierProgress?.('Searching lyrics…');

  let onlineResult: { lrcText: string; isSynced: boolean } | null = null;

  if (bridge.isElectron) {
    const ipcRes = await bridge.fetchOnlineLyrics({
      title: cleanTrackQueryText(track.title || ''),
      artist: cleanTrackQueryText(track.artist || ''),
      album: cleanTrackQueryText(track.album || ''),
      duration: track.duration,
    });
    if (options?.signal?.aborted) return { doc: null };
    if (ipcRes?.found) {
      if (ipcRes.syncedLyrics && ipcRes.syncedLyrics.trim()) {
        onlineResult = {
          lrcText: ipcRes.syncedLyrics.trim(),
          isSynced: true,
        };
      } else if (ipcRes.plainLyrics && ipcRes.plainLyrics.trim()) {
        onlineResult = {
          lrcText: ipcRes.plainLyrics.trim(),
          isSynced: false,
        };
      }
    }
  } else {
    onlineResult = await fetchLyricsFromLrcLib(track, fetchImpl, options?.signal);
    if (options?.signal?.aborted) return { doc: null };
  }

  if (onlineResult && onlineResult.lrcText.trim()) {
    const doc = saveLyricsToCache(
      trackKey,
      onlineResult.lrcText,
      'lrclib',
      undefined,
      track.duration
    );
    if (doc.lines.length > 0) {
      return { doc };
    }
  }

  return {
    doc: null,
    statusMessage: 'No lyrics found yet',
  };
}
