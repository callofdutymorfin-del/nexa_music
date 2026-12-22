import { Playlist, Track } from '../types/player';

export interface AlbumGroup {
  key: string;
  album: string;
  artist: string;
  year: number;
  coverTrack: Track;
  tracks: Track[];
}

export interface ArtistGroup {
  key: string;
  artist: string;
  albumCount: number;
  coverTrack: Track;
  tracks: Track[];
}

export interface TopSearchResult {
  type: 'track' | 'artist' | 'album';
  title: string;
  subtitle: string;
  track: Track;
  albumKey?: string;
  artistKey?: string;
  countLabel?: string;
}

export interface CategorizedSearchResults {
  topResult: TopSearchResult | null;
  tracks: Track[];
  albums: AlbumGroup[];
  artists: ArtistGroup[];
}

export const MAX_PLAYLIST_NAME_LENGTH = 60;
export const MAX_RECENTLY_PLAYED = 40;

export function getTrackFormatBadge(track: Track): string {
  if (track.audioFormat && track.audioFormat.trim()) {
    return track.audioFormat.trim().toUpperCase();
  }
  if (track.fileName) {
    const dot = track.fileName.lastIndexOf('.');
    if (dot !== -1) {
      return track.fileName.slice(dot + 1).toUpperCase();
    }
  }
  if (track.isSynthesizedSample) {
    return 'WAV';
  }
  return 'AUDIO';
}

export function groupTracksByAlbum(tracks: Track[]): AlbumGroup[] {
  const map = new Map<string, AlbumGroup>();

  for (const track of tracks) {
    const albumName = track.album.trim() || 'Unknown Album';
    const key = albumName.toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        key,
        album: albumName,
        artist: track.artist,
        year: track.year,
        coverTrack: track,
        tracks: [track],
      });
    } else {
      existing.tracks.push(track);
      if (existing.artist !== track.artist && existing.artist !== 'Various Artists') {
        existing.artist = 'Various Artists';
      }
      if (track.year > existing.year) {
        existing.year = track.year;
      }
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.album.localeCompare(b.album, undefined, { sensitivity: 'base' })
  );
}

export function groupTracksByArtist(tracks: Track[]): ArtistGroup[] {
  const map = new Map<string, { artist: string; albums: Set<string>; tracks: Track[] }>();

  for (const track of tracks) {
    const artistName = track.artist.trim() || 'Unknown Artist';
    const key = artistName.toLowerCase();
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        artist: artistName,
        albums: new Set([track.album.trim().toLowerCase()]),
        tracks: [track],
      });
    } else {
      existing.tracks.push(track);
      existing.albums.add(track.album.trim().toLowerCase());
    }
  }

  return Array.from(map.entries())
    .map(([key, data]) => ({
      key,
      artist: data.artist,
      albumCount: data.albums.size,
      coverTrack: data.tracks[0],
      tracks: data.tracks,
    }))
    .sort((a, b) =>
      a.artist.localeCompare(b.artist, undefined, { sensitivity: 'base' })
    );
}

export function recordRecentlyPlayed(
  historyIds: string[],
  trackId: string,
  maxEntries = MAX_RECENTLY_PLAYED
): string[] {
  if (!trackId) return historyIds;
  const filtered = historyIds.filter((id) => id !== trackId);
  return [trackId, ...filtered].slice(0, maxEntries);
}

export function resolveRecentlyPlayedTracks(
  historyIds: string[],
  tracks: Track[]
): Track[] {
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const result: Track[] = [];
  for (const id of historyIds) {
    const found = byId.get(id);
    if (found) result.push(found);
  }
  return result;
}

export function sanitizePlaylistName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_PLAYLIST_NAME_LENGTH);
}

export function createPlaylist(
  playlists: Playlist[],
  rawName: string,
  now = Date.now()
): { playlists: Playlist[]; created: Playlist } | null {
  const name = sanitizePlaylistName(rawName);
  if (!name) return null;

  const id = `pl-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const created: Playlist = {
    id,
    name,
    trackIds: [],
    createdAt: now,
    updatedAt: now,
  };

  return {
    playlists: [created, ...playlists],
    created,
  };
}

export function renamePlaylist(
  playlists: Playlist[],
  playlistId: string,
  rawName: string,
  now = Date.now()
): Playlist[] {
  const name = sanitizePlaylistName(rawName);
  if (!name) return playlists;
  return playlists.map((pl) =>
    pl.id === playlistId ? { ...pl, name, updatedAt: now } : pl
  );
}

export function deletePlaylist(
  playlists: Playlist[],
  playlistId: string
): Playlist[] {
  return playlists.filter((pl) => pl.id !== playlistId);
}

export function addTrackToPlaylist(
  playlists: Playlist[],
  playlistId: string,
  trackId: string,
  now = Date.now()
): Playlist[] {
  return playlists.map((pl) => {
    if (pl.id !== playlistId) return pl;
    if (pl.trackIds.includes(trackId)) return pl;
    return {
      ...pl,
      trackIds: [...pl.trackIds, trackId],
      updatedAt: now,
    };
  });
}

export function removeTrackFromPlaylist(
  playlists: Playlist[],
  playlistId: string,
  trackId: string,
  now = Date.now()
): Playlist[] {
  return playlists.map((pl) => {
    if (pl.id !== playlistId) return pl;
    if (!pl.trackIds.includes(trackId)) return pl;
    return {
      ...pl,
      trackIds: pl.trackIds.filter((id) => id !== trackId),
      updatedAt: now,
    };
  });
}

export function toggleTrackInPlaylist(
  playlists: Playlist[],
  playlistId: string,
  trackId: string,
  now = Date.now()
): Playlist[] {
  const target = playlists.find((p) => p.id === playlistId);
  if (!target) return playlists;
  return target.trackIds.includes(trackId)
    ? removeTrackFromPlaylist(playlists, playlistId, trackId, now)
    : addTrackToPlaylist(playlists, playlistId, trackId, now);
}

export function searchCatalog(
  tracks: Track[],
  query: string
): CategorizedSearchResults {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return {
      topResult: null,
      tracks,
      albums: [],
      artists: [],
    };
  }

  const scoredTracks: Array<{ track: Track; score: number }> = [];
  for (const track of tracks) {
    const title = track.title.toLowerCase();
    const artist = track.artist.toLowerCase();
    const album = track.album.toLowerCase();
    const genre = track.genre.toLowerCase();

    let score = 0;
    if (title === normalized) score += 120;
    else if (title.startsWith(normalized)) score += 90;
    else if (title.includes(normalized)) score += 65;

    if (artist === normalized) score += 110;
    else if (artist.startsWith(normalized)) score += 80;
    else if (artist.includes(normalized)) score += 55;

    if (album === normalized) score += 95;
    else if (album.startsWith(normalized)) score += 70;
    else if (album.includes(normalized)) score += 45;

    if (genre.includes(normalized)) score += 20;

    if (score > 0) {
      scoredTracks.push({ track, score });
    }
  }

  scoredTracks.sort((a, b) => b.score - a.score);
  const matchingTracks = scoredTracks.map((entry) => entry.track);

  const matchingAlbums = groupTracksByAlbum(tracks).filter(
    (g) =>
      g.album.toLowerCase().includes(normalized) ||
      g.artist.toLowerCase().includes(normalized)
  );

  const matchingArtists = groupTracksByArtist(tracks).filter((g) =>
    g.artist.toLowerCase().includes(normalized)
  );

  let topResult: TopSearchResult | null = null;
  if (scoredTracks.length > 0) {
    const bestTrack = scoredTracks[0].track;
    const bestArtist = matchingArtists.find(
      (a) =>
        a.artist.toLowerCase() === normalized ||
        (a.artist.toLowerCase().startsWith(normalized) &&
          !bestTrack.title.toLowerCase().startsWith(normalized))
    );
    const bestAlbum = matchingAlbums.find(
      (al) =>
        al.album.toLowerCase() === normalized ||
        (al.album.toLowerCase().startsWith(normalized) &&
          !bestTrack.title.toLowerCase().startsWith(normalized))
    );

    if (bestArtist) {
      topResult = {
        type: 'artist',
        title: bestArtist.artist,
        subtitle: `Artist · ${bestArtist.tracks.length} ${
          bestArtist.tracks.length === 1 ? 'song' : 'songs'
        }`,
        track: bestArtist.coverTrack,
        artistKey: bestArtist.key,
        countLabel: `${bestArtist.albumCount} ${
          bestArtist.albumCount === 1 ? 'album' : 'albums'
        }`,
      };
    } else if (bestAlbum) {
      topResult = {
        type: 'album',
        title: bestAlbum.album,
        subtitle: `Album · ${bestAlbum.artist}`,
        track: bestAlbum.coverTrack,
        albumKey: bestAlbum.key,
        countLabel: `${bestAlbum.tracks.length} ${
          bestAlbum.tracks.length === 1 ? 'track' : 'tracks'
        }`,
      };
    } else {
      topResult = {
        type: 'track',
        title: bestTrack.title,
        subtitle: `${bestTrack.artist} · ${bestTrack.album}`,
        track: bestTrack,
      };
    }
  }

  return {
    topResult,
    tracks: matchingTracks,
    albums: matchingAlbums,
    artists: matchingArtists,
  };
}

export function mergeUniqueTracks(existing: Track[], incoming: Track[]): Track[] {
  const seen = new Set(existing.map((t) => t.id));
  const merged = [...existing];
  for (const track of incoming) {
    if (!seen.has(track.id)) {
      seen.add(track.id);
      merged.push(track);
    }
  }
  return merged;
}

export function formatTotalDuration(tracks: Track[]): string {
  const totalSec = tracks.reduce((sum, t) => sum + Math.max(0, t.duration), 0);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = Math.floor(totalSec % 60);
  if (hours > 0) {
    return `${hours} hr ${mins} min`;
  }
  if (mins > 0) {
    return `${mins} min ${secs} sec`;
  }
  return `${secs} sec`;
}
