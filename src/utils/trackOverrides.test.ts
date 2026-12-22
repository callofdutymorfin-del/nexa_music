import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ACCENT_PALETTE } from '../data/tracks.ts';
import { Track } from '../types/player.ts';
import {
  applyTrackMetadataOverride,
  getTrackOverrideKey,
  hasTrackOverride,
  removeTrackOverride,
  sanitizeYear,
  upsertTrackOverride,
} from './trackOverrides.ts';

const baseTrack: Track = {
  id: 'local-42',
  title: 'Shabgard',
  artist: 'Shadmehr Aghili',
  album: 'Shabgard Single',
  year: 2022,
  genre: 'Pop',
  duration: 214,
  verified: false,
  artworkLines: ['SHABGARD', 'SINGLE'],
  palette: DEFAULT_ACCENT_PALETTE,
  isLocalImport: true,
  filePath: 'C:\\Users\\Music\\Shadmehr Aghili - Shabgard.mp3',
  customCoverUrl: null,
  artworkVariant: 'midnight-echoes',
};

describe('track metadata overrides (non-destructive localStorage persistence)', () => {
  it('builds stable keys preferring normalized filePath and falling back to id', () => {
    assert.equal(
      getTrackOverrideKey(baseTrack),
      'path:c:/users/music/shadmehr aghili - shabgard.mp3'
    );
    assert.equal(
      getTrackOverrideKey({ id: 'track-99', filePath: undefined }),
      'id:track-99'
    );
  });

  it('upserts, applies, and resets Title, Artist, Album, and optional Year cleanly', () => {
    let map = upsertTrackOverride({}, baseTrack, {
      title: 'شبگرد',
      artist: 'شادمهر عقیلی',
      album: 'تک‌آهنگ‌ها',
      year: 2024,
    });
    assert.equal(hasTrackOverride(map, baseTrack), true);

    const updated = applyTrackMetadataOverride(baseTrack, map);
    assert.equal(updated.title, 'شبگرد');
    assert.equal(updated.artist, 'شادمهر عقیلی');
    assert.equal(updated.album, 'تک‌آهنگ‌ها');
    assert.equal(updated.year, 2024);
    assert.equal(updated.filePath, baseTrack.filePath);

    map = removeTrackOverride(map, baseTrack);
    assert.equal(hasTrackOverride(map, baseTrack), false);
    const restored = applyTrackMetadataOverride(baseTrack, map);
    assert.equal(restored.title, 'Shabgard');
    assert.equal(restored.year, 2022);
  });

  it('validates optional year bounds safely', () => {
    assert.equal(sanitizeYear(''), undefined);
    assert.equal(sanitizeYear(null), undefined);
    assert.equal(sanitizeYear('2025'), 2025);
    assert.equal(sanitizeYear(1800), undefined);
    assert.equal(sanitizeYear(2500), undefined);
  });
});
