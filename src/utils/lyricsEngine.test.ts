import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLyricsDocument,
  buildPacedPlainLyrics,
  buildTrackLyricsKey,
  clampSyncOffset,
  cleanTrackQueryText,
  computeLineProgress,
  computeTypewriterVisibleCount,
  convertWhisperChunksToLrc,
  DEFAULT_LYRICS_PALETTE_CONFIG,
  detectLineDirection,
  findActiveLyricIndex,
  formatLrcTimestamp,
  LYRICS_PALETTE_OPTIONS,
  parseLrc,
  sanitizeLyricsPaletteConfig,
  selectBestLrcLibCandidate,
  splitLyricWords,
} from './lyricsEngine.ts';

describe('Zero-API-Key Offline-First Synced Lyrics Engine', () => {
  it('parses standard, multi-timestamp, and Persian/English bilingual LRC cleanly', () => {
    const sampleLrc = [
      '[ti:Shabgard]',
      '[ar:Test Artist]',
      '[offset:500]',
      '[00:05.20] سلام به شب‌های روشن تهران',
      '[00:10.50][00:42.00] Midnight echoes in the glass',
      '[00:18.000] وقتی بارون می‌باره روی شیشه',
    ].join('\n');

    const parsed = parseLrc(sampleLrc);
    assert.equal(parsed.isSynced, true);
    assert.equal(parsed.embeddedOffsetSeconds, 0.5);
    assert.equal(parsed.lines.length, 4);
    assert.equal(parsed.lines[0].time, 5.2);
    assert.equal(parsed.lines[0].dir, 'rtl');
    assert.equal(parsed.lines[1].time, 10.5);
    assert.equal(parsed.lines[1].dir, 'ltr');
    assert.equal(parsed.lines[2].time, 18);
    assert.equal(parsed.lines[2].dir, 'rtl');
    // Second timestamp of chorus sorted chronologically to end
    assert.equal(parsed.lines[3].time, 42);
    assert.equal(parsed.lines[3].text, 'Midnight echoes in the glass');
  });

  it('paces plain unsynced lyrics smoothly across track duration', () => {
    const parsed = parseLrc('Line one\nخط دوم فارسی\nLine three\nLine four');
    assert.equal(parsed.isSynced, false);
    assert.equal(parsed.lines.length, 4);
    assert.equal(parsed.lines[0].time, -1);

    const paced = buildPacedPlainLyrics(parsed.lines, 100);
    assert.equal(paced.length, 4);
    assert.ok(paced[0].time >= 0);
    assert.ok(paced[1].time > paced[0].time);
    assert.ok(paced[2].time > paced[1].time);
    assert.ok(paced[3].time < 100);
    assert.equal(paced[1].dir, 'rtl');

    const doc = buildLyricsDocument('test-key', 'Line one\nخط دوم فارسی', 'lrclib', {
      durationSeconds: 120,
    });
    assert.equal(doc.isSynced, true);
    assert.equal(doc.isEstimatedSync, true);
    assert.equal(findActiveLyricIndex(doc.lines, 15, 0), 0);
    assert.equal(findActiveLyricIndex(doc.lines, 75, 0), 1);
  });

  it('detects RTL direction for Persian/Arabic lines and LTR for English lines', () => {
    assert.equal(detectLineDirection('امشب ستاره‌ها بیدارن'), 'rtl');
    assert.equal(detectLineDirection('Running through the neon rain'), 'ltr');
    assert.equal(detectLineDirection('تهران City شب'), 'rtl');
  });

  it('synchronizes active lyric index accurately with positive and negative sync offsets', () => {
    const parsed = parseLrc(
      '[00:10.00] First line\n[00:15.00] Second line\n[00:22.50] Third line'
    );

    assert.equal(findActiveLyricIndex(parsed.lines, 4.0, 0), -1);
    assert.equal(findActiveLyricIndex(parsed.lines, 10.2, 0), 0);
    assert.equal(findActiveLyricIndex(parsed.lines, 14.8, 0), 0);
    // +0.5s offset advances 14.8 -> 15.3 so Second line becomes active early
    assert.equal(findActiveLyricIndex(parsed.lines, 14.8, 0.5), 1);
    // -0.5s offset delays 15.2 -> 14.7 so First line stays active longer
    assert.equal(findActiveLyricIndex(parsed.lines, 15.2, -0.5), 0);
    assert.equal(findActiveLyricIndex(parsed.lines, 30.0, 0), 2);
  });

  it('strips noisy filename tags, remix labels, and website domains cleanly', () => {
    assert.equal(
      cleanTrackQueryText(
        'Shadmehr_Aghili - Taghdir (Official Audio) [320kbps] musicfile.ir.mp3'
      ),
      'Shadmehr Aghili - Taghdir'
    );
    assert.equal(
      cleanTrackQueryText('Moein - Hamsafar (Remix) [RadioJavan.com].flac'),
      'Moein - Hamsafar'
    );
    assert.equal(clampSyncOffset(25), 10);
    assert.equal(clampSyncOffset(-14), -10);
    assert.equal(clampSyncOffset(0.25), 0.25);
    assert.equal(formatLrcTimestamp(75.42), '[01:15.42]');
  });

  it('converts offline Whisper ASR timestamp chunks into clean LRC text', () => {
    const lrc = convertWhisperChunksToLrc([
      { text: ' [Music] ', timestamp: [0, 3.0] },
      { text: '  امشب تو کوچه‌های شهر  ', timestamp: [4.25, 8.1] },
      { text: 'امشب تو کوچه‌های شهر', timestamp: [4.5, 8.2] }, // duplicate within 1.2s
      { text: 'Under the midnight sky', timestamp: [12.5, 16.0] },
    ]);

    const parsed = parseLrc(lrc);
    assert.equal(parsed.isSynced, true);
    assert.equal(parsed.lines.length, 2);
    assert.equal(parsed.lines[0].time, 4.25);
    assert.equal(parsed.lines[0].text, 'امشب تو کوچه‌های شهر');
    assert.equal(parsed.lines[0].dir, 'rtl');
    assert.equal(parsed.lines[1].time, 12.5);
    assert.equal(parsed.lines[1].text, 'Under the midnight sky');
  });

  it('validates and sanitizes all 6 selectable lyrics color palettes', () => {
    assert.equal(LYRICS_PALETTE_OPTIONS.length, 6);
    assert.deepEqual(
      sanitizeLyricsPaletteConfig(null),
      DEFAULT_LYRICS_PALETTE_CONFIG
    );
    assert.deepEqual(
      sanitizeLyricsPaletteConfig({ id: 'warm-gold', customColor: '#ff55aa' }),
      { id: 'warm-gold', customColor: '#ff55aa' }
    );
    assert.deepEqual(
      sanitizeLyricsPaletteConfig({ id: 'invalid-id', customColor: 'not-a-hex' }),
      DEFAULT_LYRICS_PALETTE_CONFIG
    );
  });

  it('prefers synced LRCLIB candidates matching title, artist, and duration', () => {
    const best = selectBestLrcLibCandidate(
      [
        {
          trackName: 'Midnight Echoes',
          artistName: 'Luna Ray',
          duration: 240,
          plainLyrics: 'Unsynced text',
          syncedLyrics: null,
        },
        {
          trackName: 'Midnight Echoes',
          artistName: 'Luna Ray',
          duration: 228,
          syncedLyrics: '[00:05.00] Exact synced line',
        },
        {
          trackName: 'Midnight Echoes (Live)',
          artistName: 'Other Band',
          duration: 310,
          syncedLyrics: '[00:02.00] Wrong cover',
        },
      ],
      'Midnight Echoes',
      'Luna Ray',
      227
    );

    assert.ok(best);
    assert.equal(best.syncedLyrics, '[00:05.00] Exact synced line');
  });

  it('generates stable track cache keys favoring filePath when present', () => {
    const keyA = buildTrackLyricsKey({
      id: '1',
      filePath: 'D:\\Music\\Persian\\Track.mp3',
      title: 'Track',
      artist: 'Artist',
      duration: 200,
    });
    assert.equal(keyA, 'path:d:\\music\\persian\\track.mp3');

    const keyB = buildTrackLyricsKey({
      id: '2',
      title: 'Track (Official Audio)',
      artist: 'Artist',
      duration: 200.4,
    });
    assert.equal(keyB, 'meta:track|artist|200');
  });

  it('preserves blank instrumental timestamp markers and computes vocal animation progress safely', () => {
    const lrc = [
      '[00:05.00] سلام به شب‌های روشن',
      '[00:10.00] ',
      '[00:16.00] Back to the chorus',
    ].join('\n');

    const parsed = parseLrc(lrc);
    assert.equal(parsed.isSynced, true);
    assert.equal(parsed.lines.length, 3);
    // Before first vocal line -> strictly -1 (hidden)
    assert.equal(findActiveLyricIndex(parsed.lines, 2.5, 0), -1);
    // During vocal line 0 -> index 0
    assert.equal(findActiveLyricIndex(parsed.lines, 6.0, 0), 0);
    // During blank instrumental marker -> index 1 with empty text (hidden)
    const breakIdx = findActiveLyricIndex(parsed.lines, 12.0, 0);
    assert.equal(breakIdx, 1);
    assert.equal(parsed.lines[breakIdx].text, '');
    // After break -> index 2
    assert.equal(findActiveLyricIndex(parsed.lines, 16.5, 0), 2);

    // Vocal progress & Persian cursive-safe typewriter / word-rise helpers
    assert.equal(computeLineProgress(5.0, 5.0, 10.0), 0);
    assert.equal(computeLineProgress(7.5, 5.0, 10.0), 0.5);
    assert.equal(computeLineProgress(11.0, 5.0, 10.0), 1);

    const persianLine = 'سلام به شب‌های روشن';
    const halfChars = computeTypewriterVisibleCount(persianLine, 0.41);
    assert.ok(halfChars > 0 && halfChars < persianLine.length);
    assert.equal(computeTypewriterVisibleCount(persianLine, 0.9), persianLine.length);

    const words = splitLyricWords(persianLine);
    assert.deepEqual(words, ['سلام', 'به', 'شب‌های', 'روشن']);
  });
});
