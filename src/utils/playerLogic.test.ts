import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ACCENT_PALETTE, SAMPLE_TRACKS } from '../data/tracks';
import type { Track } from '../types/player';
import {
  advancePlayback,
  clamp,
  filterTracks,
  formatTime,
  getNextRepeatMode,
  getNextTrackIndex,
  resolvePreviousAction,
  toggleLikedTrackId,
  toPercentage,
} from './playerLogic';

test('formatTime formats standard durations, zero, and edge cases', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(-12), '0:00');
  assert.equal(formatTime(Number.NaN), '0:00');
  assert.equal(formatTime(5), '0:05');
  assert.equal(formatTime(92), '1:32');
  assert.equal(formatTime(227), '3:47');
  assert.equal(formatTime(3661), '1:01:01');
});

test('getNextRepeatMode cycles off -> all -> one -> off', () => {
  assert.equal(getNextRepeatMode('off'), 'all');
  assert.equal(getNextRepeatMode('all'), 'one');
  assert.equal(getNextRepeatMode('one'), 'off');
});

test('getNextTrackIndex advances sequentially and never picks same track in shuffle', () => {
  assert.equal(getNextTrackIndex(0, 5, false), 1);
  assert.equal(getNextTrackIndex(4, 5, false), 0);

  for (let current = 0; current < 5; current++) {
    for (const sample of [0, 0.25, 0.5, 0.75, 0.99]) {
      const next = getNextTrackIndex(current, 5, true, () => sample);
      assert.notEqual(next, current);
      assert.ok(next >= 0 && next < 5);
    }
  }
});

test('resolvePreviousAction restarts track when elapsed > 3s, else goes to previous track', () => {
  assert.deepEqual(resolvePreviousAction(2, 14, 5), { nextIndex: 2, nextTime: 0 });
  assert.deepEqual(resolvePreviousAction(2, 3, 5), { nextIndex: 1, nextTime: 0 });
  assert.deepEqual(resolvePreviousAction(0, 1.5, 5), { nextIndex: 4, nextTime: 0 });
});

test('advancePlayback handles normal tick, repeat-one, repeat-all, and end-of-queue stop', () => {
  const midTick = advancePlayback({
    currentIndex: 0,
    currentTime: 10,
    duration: 200,
    deltaSeconds: 0.25,
    trackCount: 5,
    repeatMode: 'off',
    shuffle: false,
  });
  assert.deepEqual(midTick, {
    nextIndex: 0,
    nextTime: 10.25,
    shouldContinuePlaying: true,
  });

  const repeatOne = advancePlayback({
    currentIndex: 1,
    currentTime: 199.8,
    duration: 200,
    deltaSeconds: 0.25,
    trackCount: 5,
    repeatMode: 'one',
    shuffle: false,
  });
  assert.deepEqual(repeatOne, {
    nextIndex: 1,
    nextTime: 0,
    shouldContinuePlaying: true,
  });

  const stopAtLast = advancePlayback({
    currentIndex: 4,
    currentTime: 199.8,
    duration: 200,
    deltaSeconds: 0.25,
    trackCount: 5,
    repeatMode: 'off',
    shuffle: false,
  });
  assert.deepEqual(stopAtLast, {
    nextIndex: 4,
    nextTime: 200,
    shouldContinuePlaying: false,
  });

  const wrapRepeatAll = advancePlayback({
    currentIndex: 4,
    currentTime: 199.8,
    duration: 200,
    deltaSeconds: 0.25,
    trackCount: 5,
    repeatMode: 'all',
    shuffle: false,
  });
  assert.deepEqual(wrapRepeatAll, {
    nextIndex: 0,
    nextTime: 0,
    shouldContinuePlaying: true,
  });
});

test('toggleLikedTrackId adds and removes cleanly without mutation', () => {
  const initial = ['midnight-echoes'];
  const added = toggleLikedTrackId(initial, 'solaris-drift');
  assert.deepEqual(initial, ['midnight-echoes']);
  assert.deepEqual(added, ['midnight-echoes', 'solaris-drift']);

  const removed = toggleLikedTrackId(added, 'midnight-echoes');
  assert.deepEqual(removed, ['solaris-drift']);
});

test('filterTracks supports search queries and liked-only filtering', () => {
  assert.equal(SAMPLE_TRACKS.length, 0);

  const fixtureTracks: Track[] = [
    {
      id: 'kyoto-rain',
      title: 'Kyoto Rain',
      artist: 'Aiko Sora',
      album: 'Neon Mist',
      duration: 214,
      year: 2024,
      genre: 'Ambient',
      verified: false,
      artworkVariant: 'kyoto-rain',
      artworkLines: ['KYOTO', 'RAIN'],
      palette: DEFAULT_ACCENT_PALETTE,
      isLocalImport: true,
    },
    {
      id: 'midnight-echoes',
      title: 'Midnight Echoes',
      artist: 'Luna Vale',
      album: 'Afterglow',
      duration: 245,
      year: 2025,
      genre: 'Electronic',
      verified: false,
      artworkVariant: 'midnight-echoes',
      artworkLines: ['MIDNIGHT', 'ECHOES'],
      palette: DEFAULT_ACCENT_PALETTE,
      isLocalImport: true,
    },
    {
      id: 'glacier-pulse',
      title: 'Glacier Pulse',
      artist: 'Nordic Drift',
      album: 'Subzero',
      duration: 198,
      year: 2024,
      genre: 'Synth',
      verified: false,
      artworkVariant: 'glacier-pulse',
      artworkLines: ['GLACIER', 'PULSE'],
      palette: DEFAULT_ACCENT_PALETTE,
      isLocalImport: true,
    },
  ];

  const byTitle = filterTracks(fixtureTracks, 'kyoto', false, []);
  assert.equal(byTitle.length, 1);
  assert.equal(byTitle[0].id, 'kyoto-rain');

  const byArtist = filterTracks(fixtureTracks, 'luna', false, []);
  assert.equal(byArtist.length, 1);
  assert.equal(byArtist[0].id, 'midnight-echoes');

  const likedOnly = filterTracks(fixtureTracks, '', true, [
    'midnight-echoes',
    'glacier-pulse',
  ]);
  assert.equal(likedOnly.length, 2);
});

test('clamp and toPercentage handle bounds safely', () => {
  assert.equal(clamp(120, 0, 100), 100);
  assert.equal(clamp(-5, 0, 100), 0);
  assert.equal(toPercentage(50, 200), 25);
  assert.equal(toPercentage(10, 0), 0);
});
