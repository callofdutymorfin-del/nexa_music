import { RepeatMode, Track } from '../types/player';

export const PREVIOUS_RESTART_THRESHOLD_SECONDS = 3;

/**
 * Formats seconds into M:SS (or H:MM:SS for tracks >= 1 hour).
 */
export function formatTime(rawSeconds: number): string {
  if (!Number.isFinite(rawSeconds) || rawSeconds <= 0) {
    return '0:00';
  }
  const totalSeconds = Math.floor(rawSeconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const paddedSeconds = seconds.toString().padStart(2, '0');

  if (hours > 0) {
    const paddedMinutes = minutes.toString().padStart(2, '0');
    return `${hours}:${paddedMinutes}:${paddedSeconds}`;
  }
  return `${minutes}:${paddedSeconds}`;
}

/**
 * Clamps a numeric value between min and max.
 */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Cycles repeat mode: off -> all -> one -> off.
 */
export function getNextRepeatMode(current: RepeatMode): RepeatMode {
  if (current === 'off') return 'all';
  if (current === 'all') return 'one';
  return 'off';
}

/**
 * Picks the next track index given shuffle mode.
 * Accepts an optional rng function (0..1) for deterministic testing.
 */
export function getNextTrackIndex(
  currentIndex: number,
  trackCount: number,
  shuffle: boolean,
  rng: () => number = Math.random
): number {
  if (trackCount <= 1) return 0;
  if (shuffle) {
    const candidateCount = trackCount - 1;
    const offset = Math.floor(clamp(rng(), 0, 0.999999) * candidateCount);
    return offset >= currentIndex ? offset + 1 : offset;
  }
  return (currentIndex + 1) % trackCount;
}

/**
 * Determines what happens when the Previous button is clicked.
 * If currentTime > threshold, restarts the current track at 0.
 * Otherwise moves to the previous track (wrapping around).
 */
export function resolvePreviousAction(
  currentIndex: number,
  currentTime: number,
  trackCount: number
): { nextIndex: number; nextTime: number } {
  if (trackCount <= 0) {
    return { nextIndex: 0, nextTime: 0 };
  }
  if (currentTime > PREVIOUS_RESTART_THRESHOLD_SECONDS) {
    return { nextIndex: currentIndex, nextTime: 0 };
  }
  const prevIndex = (currentIndex - 1 + trackCount) % trackCount;
  return { nextIndex: prevIndex, nextTime: 0 };
}

export interface PlaybackAdvanceResult {
  nextIndex: number;
  nextTime: number;
  shouldContinuePlaying: boolean;
}

/**
 * Advances playback by deltaSeconds and handles end-of-track transitions
 * cleanly according to repeatMode and shuffle.
 */
export function advancePlayback(params: {
  currentIndex: number;
  currentTime: number;
  duration: number;
  deltaSeconds: number;
  trackCount: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  rng?: () => number;
}): PlaybackAdvanceResult {
  const {
    currentIndex,
    currentTime,
    duration,
    deltaSeconds,
    trackCount,
    repeatMode,
    shuffle,
    rng,
  } = params;

  const updatedTime = currentTime + deltaSeconds;
  if (updatedTime < duration) {
    return {
      nextIndex: currentIndex,
      nextTime: updatedTime,
      shouldContinuePlaying: true,
    };
  }

  if (repeatMode === 'one') {
    return {
      nextIndex: currentIndex,
      nextTime: 0,
      shouldContinuePlaying: true,
    };
  }

  const isLastTrack = currentIndex === trackCount - 1;
  if (repeatMode === 'off' && !shuffle && isLastTrack) {
    return {
      nextIndex: currentIndex,
      nextTime: duration,
      shouldContinuePlaying: false,
    };
  }

  const nextIndex = getNextTrackIndex(currentIndex, trackCount, shuffle, rng);
  return {
    nextIndex,
    nextTime: 0,
    shouldContinuePlaying: true,
  };
}

/**
 * Toggles an ID inside a liked track ID array without mutating input.
 */
export function toggleLikedTrackId(likedIds: readonly string[], trackId: string): string[] {
  if (likedIds.includes(trackId)) {
    return likedIds.filter((id) => id !== trackId);
  }
  return [...likedIds, trackId];
}

/**
 * Filters tracks by search query (title, artist, album, genre) and optional liked-only filter.
 */
export function filterTracks(
  tracks: readonly Track[],
  query: string,
  likedOnly: boolean,
  likedIds: readonly string[]
): Track[] {
  const normalizedQuery = query.trim().toLowerCase();
  return tracks.filter((track) => {
    if (likedOnly && !likedIds.includes(track.id)) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      track.title.toLowerCase().includes(normalizedQuery) ||
      track.artist.toLowerCase().includes(normalizedQuery) ||
      track.album.toLowerCase().includes(normalizedQuery) ||
      track.genre.toLowerCase().includes(normalizedQuery)
    );
  });
}

/**
 * Computes percentage (0..100) safely for progress and volume bars.
 */
export function toPercentage(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) {
    return 0;
  }
  return clamp((value / max) * 100, 0, 100);
}
