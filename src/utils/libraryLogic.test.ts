import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ACCENT_PALETTE, PROCEDURAL_COVERS, SAMPLE_TRACKS } from '../data/tracks.ts';
import { Track } from '../types/player.ts';
import {
  addTrackToPlaylist,
  createPlaylist,
  deletePlaylist,
  formatTotalDuration,
  getTrackFormatBadge,
  groupTracksByAlbum,
  groupTracksByArtist,
  mergeUniqueTracks,
  recordRecentlyPlayed,
  removeTrackFromPlaylist,
  renamePlaylist,
  resolveRecentlyPlayedTracks,
  searchCatalog,
  toggleTrackInPlaylist,
} from './libraryLogic.ts';

const TEST_TRACKS: Track[] = [
  {
    id: 'local-1',
    title: 'Midnight Echoes',
    artist: 'Luna Ray',
    album: 'Nocturne Glass',
    year: 2026,
    genre: 'Electronic',
    duration: 227,
    verified: false,
    artworkVariant: PROCEDURAL_COVERS[0].variant,
    artworkLines: ['MIDNIGHT', 'ECHOES'],
    palette: DEFAULT_ACCENT_PALETTE,
    isLocalImport: true,
    audioFormat: 'WAV',
    fileName: 'Midnight Echoes.wav',
  },
  {
    id: 'local-2',
    title: 'Solaris Drift',
    artist: 'Kaelen Voss',
    album: 'Heliosphere',
    year: 2025,
    genre: 'Ambient',
    duration: 258,
    verified: false,
    artworkVariant: PROCEDURAL_COVERS[1].variant,
    artworkLines: ['SOLARIS', 'DRIFT'],
    palette: PROCEDURAL_COVERS[1].palette,
    isLocalImport: true,
    audioFormat: 'FLAC',
    fileName: 'Solaris Drift.flac',
  },
  {
    id: 'local-3',
    title: 'Kyoto Rain',
    artist: 'Hana Mori',
    album: 'Neon Quiet',
    year: 2026,
    genre: 'Lo-Fi',
    duration: 236,
    verified: false,
    artworkVariant: PROCEDURAL_COVERS[4].variant,
    artworkLines: ['KYOTO', 'RAIN'],
    palette: PROCEDURAL_COVERS[4].palette,
    isLocalImport: true,
    audioFormat: 'MP3',
    fileName: 'Kyoto Rain.mp3',
  },
];

describe('library grouping, playlists, recently played, and search', () => {
  it('starts cleanly with zero built-in sample tracks', () => {
    assert.equal(SAMPLE_TRACKS.length, 0);
  });

  it('derives clean uppercase format badges for local audio tracks', () => {
    assert.equal(getTrackFormatBadge(TEST_TRACKS[0]), 'WAV');
    assert.equal(
      getTrackFormatBadge({
        ...TEST_TRACKS[0],
        audioFormat: 'flac',
      }),
      'FLAC'
    );
    assert.equal(
      getTrackFormatBadge({
        ...TEST_TRACKS[0],
        audioFormat: undefined,
        fileName: '03 - Track.mp3',
      }),
      'MP3'
    );
  });

  it('groups tracks cleanly by album and by artist', () => {
    const extraTrack: Track = {
      ...TEST_TRACKS[0],
      id: 'extra-midnight',
      title: 'Midnight Echoes (Reprise)',
    };
    const combined = [...TEST_TRACKS, extraTrack];

    const albums = groupTracksByAlbum(combined);
    const nocturnal = albums.find((a) => a.album === TEST_TRACKS[0].album);
    assert.ok(nocturnal);
    assert.equal(nocturnal.tracks.length, 2);

    const artists = groupTracksByArtist(combined);
    const luna = artists.find((a) => a.artist === TEST_TRACKS[0].artist);
    assert.ok(luna);
    assert.equal(luna.tracks.length, 2);
    assert.equal(luna.albumCount, 1);
  });

  it('maintains deduplicated chronological recently played history with cap', () => {
    let history: string[] = [];
    history = recordRecentlyPlayed(history, 'a', 3);
    history = recordRecentlyPlayed(history, 'b', 3);
    history = recordRecentlyPlayed(history, 'c', 3);
    history = recordRecentlyPlayed(history, 'a', 3);
    assert.deepEqual(history, ['a', 'c', 'b']);

    history = recordRecentlyPlayed(history, 'd', 3);
    assert.deepEqual(history, ['d', 'a', 'c']);

    const resolved = resolveRecentlyPlayedTracks(
      [TEST_TRACKS[2].id, 'missing-id', TEST_TRACKS[0].id],
      TEST_TRACKS
    );
    assert.deepEqual(
      resolved.map((t) => t.id),
      [TEST_TRACKS[2].id, TEST_TRACKS[0].id]
    );
  });

  it('supports full playlist CRUD and track toggling without duplicates', () => {
    assert.equal(createPlaylist([], '   '), null);

    const createdRes = createPlaylist([], '  Late Night Focus  ', 1000);
    assert.ok(createdRes);
    assert.equal(createdRes.created.name, 'Late Night Focus');
    let lists = createdRes.playlists;
    const pid = createdRes.created.id;

    lists = renamePlaylist(lists, pid, 'Midnight Coding', 2000);
    assert.equal(lists[0].name, 'Midnight Coding');

    lists = addTrackToPlaylist(lists, pid, TEST_TRACKS[0].id, 3000);
    lists = addTrackToPlaylist(lists, pid, TEST_TRACKS[0].id, 3100);
    assert.deepEqual(lists[0].trackIds, [TEST_TRACKS[0].id]);

    lists = toggleTrackInPlaylist(lists, pid, TEST_TRACKS[1].id, 3200);
    assert.deepEqual(lists[0].trackIds, [
      TEST_TRACKS[0].id,
      TEST_TRACKS[1].id,
    ]);

    lists = removeTrackFromPlaylist(lists, pid, TEST_TRACKS[0].id, 3300);
    assert.deepEqual(lists[0].trackIds, [TEST_TRACKS[1].id]);

    lists = deletePlaylist(lists, pid);
    assert.equal(lists.length, 0);
  });

  it('categorizes search results with Top Result and matching tracks/albums/artists', () => {
    const res = searchCatalog(TEST_TRACKS, 'Solaris');
    assert.ok(res.topResult);
    assert.equal(res.topResult.title, 'Solaris Drift');
    assert.equal(res.tracks.length, 1);
    assert.equal(res.tracks[0].title, 'Solaris Drift');

    const artistSearch = searchCatalog(TEST_TRACKS, 'Luna Ray');
    assert.ok(artistSearch.topResult);
    assert.equal(artistSearch.topResult.type, 'artist');
    assert.equal(artistSearch.topResult.title, 'Luna Ray');
    assert.equal(artistSearch.artists.length, 1);

    const empty = searchCatalog(TEST_TRACKS, 'nonexistent-xyz');
    assert.equal(empty.topResult, null);
    assert.equal(empty.tracks.length, 0);
  });

  it('merges unique tracks cleanly and formats total duration', () => {
    const merged = mergeUniqueTracks(TEST_TRACKS, [
      TEST_TRACKS[0],
      { ...TEST_TRACKS[0], id: 'local-new-1' },
    ]);
    assert.equal(merged.length, TEST_TRACKS.length + 1);
    assert.equal(formatTotalDuration([TEST_TRACKS[0]]), '3 min 47 sec');
  });
});
