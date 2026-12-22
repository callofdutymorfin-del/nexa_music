import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PROCEDURAL_COVERS } from '../data/tracks.ts';
import {
  hashTrackKey,
  isSupportedAudioFile,
  parseBinaryAudioMetadata,
  parseFilenameMetadata,
  parseFlacMetadata,
  parseId3v2,
  pickProceduralCover,
} from './musicMetadata.ts';

function encodeSyncsafe(value: number): [number, number, number, number] {
  return [
    (value >>> 21) & 0x7f,
    (value >>> 14) & 0x7f,
    (value >>> 7) & 0x7f,
    value & 0x7f,
  ];
}

function uint32BE(value: number): [number, number, number, number] {
  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ];
}

function uint32LE(value: number): [number, number, number, number] {
  return [
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 24) & 0xff,
  ];
}

function asciiBytes(str: string): number[] {
  return Array.from(str).map((ch) => ch.charCodeAt(0));
}

function buildId3v23TextFrame(id: string, value: string): number[] {
  const payload = [3, ...Array.from(new TextEncoder().encode(value))];
  return [...asciiBytes(id), ...uint32BE(payload.length), 0, 0, ...payload];
}

function buildId3v23ApicFrame(mime: string, imageBytes: number[]): number[] {
  const payload = [
    0, // ISO-8859-1
    ...asciiBytes(mime),
    0, // mime terminator
    3, // Front cover
    0, // empty description terminator
    ...imageBytes,
  ];
  return [...asciiBytes('APIC'), ...uint32BE(payload.length), 0, 0, ...payload];
}

describe('local music metadata & deterministic cover selection', () => {
  it('filters supported audio extensions case-insensitively', () => {
    assert.equal(isSupportedAudioFile('track.mp3'), true);
    assert.equal(isSupportedAudioFile('TRACK.FLAC'), true);
    assert.equal(isSupportedAudioFile('session.wav'), true);
    assert.equal(isSupportedAudioFile('ambient.ogg'), true);
    assert.equal(isSupportedAudioFile('master.m4a'), true);
    assert.equal(isSupportedAudioFile('cover.jpg'), false);
    assert.equal(isSupportedAudioFile('README'), false);
  });

  it('deterministically picks one of 8 procedural fallback covers from title+artist', () => {
    assert.equal(PROCEDURAL_COVERS.length, 8);
    const first = pickProceduralCover('Midnight Rain', 'Lumen');
    const second = pickProceduralCover('  midnight rain ', 'LUMEN');
    assert.equal(first.variant, second.variant);
    assert.equal(
      hashTrackKey('Midnight Rain', 'Lumen'),
      hashTrackKey('midnight rain', 'lumen')
    );

    const seen = new Set<string>();
    for (let i = 0; i < 64; i++) {
      seen.add(pickProceduralCover(`Track ${i}`, `Artist ${i * 3}`).variant);
    }
    assert.equal(seen.size, 8);
  });

  it('extracts fallback artist, title, and folder album from Windows paths', () => {
    const parsed = parseFilenameMetadata(
      '04 - Tycho - Awake.flac',
      'Music\\Ambient Classics\\04 - Tycho - Awake.flac'
    );
    assert.equal(parsed.artist, 'Tycho');
    assert.equal(parsed.title, 'Awake');
    assert.equal(parsed.album, 'Ambient Classics');
  });

  it('parses ID3v2.3 tags including TIT2, TPE1, TALB, TYER, and embedded APIC cover art', () => {
    const fakePng = [
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ];
    const frames = [
      ...buildId3v23TextFrame('TIT2', 'Neon Drift'),
      ...buildId3v23TextFrame('TPE1', 'Kaelen Vance'),
      ...buildId3v23TextFrame('TALB', 'Afterglow'),
      ...buildId3v23TextFrame('TYER', '2026'),
      ...buildId3v23ApicFrame('image/png', fakePng),
    ];
    const header = [
      ...asciiBytes('ID3'),
      3,
      0,
      0,
      ...encodeSyncsafe(frames.length),
    ];
    const buffer = new Uint8Array([...header, ...frames]);

    const meta = parseId3v2(buffer);
    assert.ok(meta);
    assert.equal(meta.title, 'Neon Drift');
    assert.equal(meta.artist, 'Kaelen Vance');
    assert.equal(meta.album, 'Afterglow');
    assert.equal(meta.year, 2026);
    assert.equal(meta.coverMime, 'image/png');
    assert.deepEqual(Array.from(meta.coverBytes ?? []), fakePng);
  });

  it('parses FLAC VORBIS_COMMENT metadata blocks via binary dispatcher', () => {
    const comments = [
      'TITLE=Glass Meridian',
      'ARTIST=Auralis',
      'ALBUM=Nocturne',
      'DATE=2025-11-01',
    ];
    const vendor = asciiBytes('mmd-test');
    const body: number[] = [
      ...uint32LE(vendor.length),
      ...vendor,
      ...uint32LE(comments.length),
    ];
    for (const c of comments) {
      const encoded = Array.from(new TextEncoder().encode(c));
      body.push(...uint32LE(encoded.length), ...encoded);
    }

    const blockHeader = [
      0x80 | 4, // last block + VORBIS_COMMENT
      (body.length >>> 16) & 0xff,
      (body.length >>> 8) & 0xff,
      body.length & 0xff,
    ];
    const flacBytes = new Uint8Array([
      ...asciiBytes('fLaC'),
      ...blockHeader,
      ...body,
    ]);

    const direct = parseFlacMetadata(flacBytes);
    const dispatched = parseBinaryAudioMetadata(flacBytes);
    assert.ok(direct);
    assert.equal(direct.title, 'Glass Meridian');
    assert.equal(direct.artist, 'Auralis');
    assert.equal(direct.album, 'Nocturne');
    assert.equal(direct.year, 2025);
    assert.equal(dispatched.title, 'Glass Meridian');
  });
});
