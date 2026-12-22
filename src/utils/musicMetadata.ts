import { PROCEDURAL_COVERS, ProceduralCoverPreset } from '../data/tracks';
import { Track } from '../types/player';

export const SUPPORTED_AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.wav',
  '.flac',
  '.ogg',
  '.m4a',
]);

export function isSupportedAudioFile(filename: string): boolean {
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx === -1) return false;
  return SUPPORTED_AUDIO_EXTENSIONS.has(filename.slice(dotIdx).toLowerCase());
}

/**
 * Deterministic 32-bit FNV-1a hash of title + artist so fallback cover art
 * is completely stable across sessions and reloads.
 */
export function hashTrackKey(title: string, artist: string): number {
  const input = `${title.trim().toLowerCase()}|${artist.trim().toLowerCase()}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function pickProceduralCover(
  title: string,
  artist: string
): ProceduralCoverPreset {
  const idx = hashTrackKey(title, artist) % PROCEDURAL_COVERS.length;
  return PROCEDURAL_COVERS[idx];
}

export function buildArtworkLines(title: string): [string, string] {
  const cleaned = title.trim().toUpperCase();
  if (!cleaned) return ['LOCAL', 'AUDIO'];
  const words = cleaned.split(/\s+/);
  if (words.length === 1) {
    return [words[0].slice(0, 14), 'MASTER'];
  }
  const mid = Math.ceil(words.length / 2);
  return [
    words.slice(0, mid).join(' ').slice(0, 14),
    words.slice(mid).join(' ').slice(0, 14),
  ];
}

export interface ParsedAudioMetadata {
  title?: string;
  artist?: string;
  album?: string;
  year?: number;
  genre?: string;
  coverBytes?: Uint8Array;
  coverMime?: string;
}

export function parseFilenameMetadata(
  filename: string,
  relativePath?: string
): { title: string; artist: string; album: string } {
  const baseName = filename.replace(/\.[^/.]+$/, '').trim();
  // Strip leading track numbers like "01. ", "02 - ", "12_"
  const stripped = baseName.replace(/^\d{1,3}\s*[-._)]\s*/, '').trim() || baseName;

  let artist = 'Unknown Artist';
  let title = stripped || 'Untitled Track';

  const dashParts = stripped.split(/\s+[-–—]\s+/);
  if (dashParts.length >= 2) {
    artist = dashParts[0].trim() || artist;
    title = dashParts.slice(1).join(' - ').trim() || title;
  }

  let album = 'Local Library';
  if (relativePath) {
    const segments = relativePath.split(/[\\/]/).filter(Boolean);
    if (segments.length >= 2) {
      album = segments[segments.length - 2].trim() || album;
    }
  }

  return { title, artist, album };
}

function decodeTextBytes(bytes: Uint8Array, encoding: number): string {
  if (bytes.length === 0) return '';
  try {
    if (encoding === 1) {
      // UTF-16 with BOM
      if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
        return new TextDecoder('utf-16be')
          .decode(bytes.subarray(2))
          .replace(/\0+$/g, '')
          .trim();
      }
      if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
        return new TextDecoder('utf-16le')
          .decode(bytes.subarray(2))
          .replace(/\0+$/g, '')
          .trim();
      }
      return new TextDecoder('utf-16le')
        .decode(bytes)
        .replace(/\0+$/g, '')
        .trim();
    }
    if (encoding === 2) {
      return new TextDecoder('utf-16be')
        .decode(bytes)
        .replace(/\0+$/g, '')
        .trim();
    }
    if (encoding === 3) {
      return new TextDecoder('utf-8')
        .decode(bytes)
        .replace(/\0+$/g, '')
        .trim();
    }
    // ISO-8859-1
    return new TextDecoder('iso-8859-1')
      .decode(bytes)
      .replace(/\0+$/g, '')
      .trim();
  } catch {
    return new TextDecoder('utf-8', { fatal: false })
      .decode(bytes)
      .replace(/\0+$/g, '')
      .trim();
  }
}

function readSyncsafeInt(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readUint24BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 16) | (bytes[offset + 1] << 8) | bytes[offset + 2];
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length && offset + i < bytes.length; i++) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

function findNullTerminator(
  bytes: Uint8Array,
  start: number,
  isTwoByte: boolean
): number {
  if (isTwoByte) {
    for (let i = start; i + 1 < bytes.length; i += 2) {
      if (bytes[i] === 0 && bytes[i + 1] === 0) return i;
    }
    return bytes.length;
  }
  for (let i = start; i < bytes.length; i++) {
    if (bytes[i] === 0) return i;
  }
  return bytes.length;
}

function normalizeCoverMime(rawMime: string, data: Uint8Array): string {
  const lower = rawMime.trim().toLowerCase();
  if (lower.startsWith('image/')) return lower;
  if (lower === 'jpg' || lower === 'jpeg') return 'image/jpeg';
  if (lower === 'png') return 'image/png';
  if (data.length >= 4 && data[0] === 0x89 && data[1] === 0x50) return 'image/png';
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8) return 'image/jpeg';
  if (data.length >= 4 && asciiAt(data, 0, 4) === 'RIFF') return 'image/webp';
  return 'image/jpeg';
}

/**
 * Lightweight browser-native ID3v2.2 / v2.3 / v2.4 parser (including APIC/PIC cover frames).
 */
export function parseId3v2(bytes: Uint8Array): ParsedAudioMetadata | null {
  if (bytes.length < 10 || asciiAt(bytes, 0, 3) !== 'ID3') {
    return null;
  }

  const majorVersion = bytes[3];
  const flags = bytes[5];
  const tagSize = readSyncsafeInt(bytes, 6);
  const tagEnd = Math.min(bytes.length, 10 + tagSize);

  let pos = 10;
  // Skip optional extended header in ID3v2.3 / v2.4
  if ((flags & 0x40) !== 0 && pos + 4 <= tagEnd) {
    const extSize =
      majorVersion === 4 ? readSyncsafeInt(bytes, pos) : readUint32BE(bytes, pos);
    pos += majorVersion === 4 ? extSize : 4 + extSize;
  }

  const result: ParsedAudioMetadata = {};

  while (pos < tagEnd) {
    if (bytes[pos] === 0) break;

    let frameId = '';
    let frameSize = 0;
    let headerSize = 0;

    if (majorVersion === 2) {
      if (pos + 6 > tagEnd) break;
      frameId = asciiAt(bytes, pos, 3);
      frameSize = readUint24BE(bytes, pos + 3);
      headerSize = 6;
    } else {
      if (pos + 10 > tagEnd) break;
      frameId = asciiAt(bytes, pos, 4);
      frameSize =
        majorVersion === 4
          ? readSyncsafeInt(bytes, pos + 4)
          : readUint32BE(bytes, pos + 4);
      headerSize = 10;
    }

    if (frameSize <= 0 || pos + headerSize + frameSize > tagEnd) break;
    const frameData = bytes.subarray(
      pos + headerSize,
      pos + headerSize + frameSize
    );
    pos += headerSize + frameSize;

    if (frameId === 'TIT2' || frameId === 'TT2') {
      const val = decodeTextBytes(frameData.subarray(1), frameData[0]);
      if (val) result.title = val;
    } else if (frameId === 'TPE1' || frameId === 'TP1') {
      const val = decodeTextBytes(frameData.subarray(1), frameData[0]);
      if (val) result.artist = val;
    } else if (frameId === 'TALB' || frameId === 'TAL') {
      const val = decodeTextBytes(frameData.subarray(1), frameData[0]);
      if (val) result.album = val;
    } else if (frameId === 'TYER' || frameId === 'TDRC' || frameId === 'TYE') {
      const val = decodeTextBytes(frameData.subarray(1), frameData[0]);
      const match = val.match(/\d{4}/);
      if (match) result.year = Number(match[0]);
    } else if (frameId === 'TCON' || frameId === 'TCO') {
      const val = decodeTextBytes(frameData.subarray(1), frameData[0]).replace(
        /^\(\d+\)\s*/,
        ''
      );
      if (val) result.genre = val;
    } else if (frameId === 'APIC' && !result.coverBytes && frameData.length > 4) {
      const encoding = frameData[0];
      const mimeEnd = findNullTerminator(frameData, 1, false);
      const rawMime = asciiAt(frameData, 1, mimeEnd - 1);
      const descStart = mimeEnd + 2; // skip null + pictureType byte
      if (descStart < frameData.length) {
        const isTwoByte = encoding === 1 || encoding === 2;
        const descEnd = findNullTerminator(frameData, descStart, isTwoByte);
        const imgStart = descEnd + (isTwoByte ? 2 : 1);
        if (imgStart < frameData.length) {
          const imgBytes = frameData.subarray(imgStart);
          if (imgBytes.length > 16) {
            result.coverBytes = new Uint8Array(imgBytes);
            result.coverMime = normalizeCoverMime(rawMime, imgBytes);
          }
        }
      }
    } else if (frameId === 'PIC' && !result.coverBytes && frameData.length > 6) {
      const encoding = frameData[0];
      const rawMime = asciiAt(frameData, 1, 3);
      const descStart = 5;
      const isTwoByte = encoding === 1 || encoding === 2;
      const descEnd = findNullTerminator(frameData, descStart, isTwoByte);
      const imgStart = descEnd + (isTwoByte ? 2 : 1);
      if (imgStart < frameData.length) {
        const imgBytes = frameData.subarray(imgStart);
        if (imgBytes.length > 16) {
          result.coverBytes = new Uint8Array(imgBytes);
          result.coverMime = normalizeCoverMime(rawMime, imgBytes);
        }
      }
    }
  }

  return result;
}

/**
 * Lightweight browser-native FLAC metadata block parser (VORBIS_COMMENT + PICTURE).
 */
export function parseFlacMetadata(bytes: Uint8Array): ParsedAudioMetadata | null {
  if (bytes.length < 8 || asciiAt(bytes, 0, 4) !== 'fLaC') {
    return null;
  }

  const result: ParsedAudioMetadata = {};
  let pos = 4;

  while (pos + 4 <= bytes.length) {
    const headerByte = bytes[pos];
    const isLast = (headerByte & 0x80) !== 0;
    const blockType = headerByte & 0x7f;
    const blockLength = readUint24BE(bytes, pos + 1);
    pos += 4;
    if (pos + blockLength > bytes.length) break;

    const block = bytes.subarray(pos, pos + blockLength);
    pos += blockLength;

    if (blockType === 4 && block.length >= 8) {
      // VORBIS_COMMENT
      let cPos = 0;
      const vendorLen = readUint32LE(block, cPos);
      cPos += 4 + vendorLen;
      if (cPos + 4 <= block.length) {
        const commentCount = readUint32LE(block, cPos);
        cPos += 4;
        for (let i = 0; i < commentCount && cPos + 4 <= block.length; i++) {
          const len = readUint32LE(block, cPos);
          cPos += 4;
          if (cPos + len > block.length) break;
          const entry = new TextDecoder('utf-8').decode(
            block.subarray(cPos, cPos + len)
          );
          cPos += len;
          const eq = entry.indexOf('=');
          if (eq === -1) continue;
          const key = entry.slice(0, eq).trim().toUpperCase();
          const val = entry.slice(eq + 1).trim();
          if (!val) continue;
          if (key === 'TITLE') result.title = val;
          else if (key === 'ARTIST') result.artist = val;
          else if (key === 'ALBUM') result.album = val;
          else if (key === 'GENRE') result.genre = val;
          else if (key === 'DATE' || key === 'YEAR') {
            const m = val.match(/\d{4}/);
            if (m) result.year = Number(m[0]);
          }
        }
      }
    } else if (blockType === 6 && !result.coverBytes && block.length > 32) {
      // PICTURE block
      let pPos = 4; // skip picture type
      const mimeLen = readUint32BE(block, pPos);
      pPos += 4;
      if (pPos + mimeLen + 4 <= block.length) {
        const mime = asciiAt(block, pPos, mimeLen);
        pPos += mimeLen;
        const descLen = readUint32BE(block, pPos);
        pPos += 4 + descLen + 16; // skip width/height/depth/colors
        if (pPos + 4 <= block.length) {
          const picLen = readUint32BE(block, pPos);
          pPos += 4;
          if (picLen > 16 && pPos + picLen <= block.length) {
            const picBytes = block.subarray(pPos, pPos + picLen);
            result.coverBytes = new Uint8Array(picBytes);
            result.coverMime = normalizeCoverMime(mime, picBytes);
          }
        }
      }
    }

    if (isLast) break;
  }

  return result;
}

/**
 * Lightweight browser-native MP4/M4A atom parser for ilst metadata & covr artwork.
 */
export function parseMp4Metadata(bytes: Uint8Array): ParsedAudioMetadata | null {
  if (bytes.length < 12 || asciiAt(bytes, 4, 4) !== 'ftyp') {
    return null;
  }

  const result: ParsedAudioMetadata = {};

  const walkAtoms = (start: number, end: number) => {
    let pos = start;
    while (pos + 8 <= end) {
      const size = readUint32BE(bytes, pos);
      const type = asciiAt(bytes, pos + 4, 4);
      if (size < 8 || pos + size > end) break;
      const bodyStart = pos + 8;
      const atomEnd = pos + size;

      if (type === 'moov' || type === 'udta' || type === 'ilst') {
        walkAtoms(bodyStart, atomEnd);
      } else if (type === 'meta' && bodyStart + 4 <= atomEnd) {
        walkAtoms(bodyStart + 4, atomEnd);
      } else if (
        type === '\u00a9nam' ||
        type === '\u00a9ART' ||
        type === '\u00a9alb' ||
        type === '\u00a9day' ||
        type === '\u00a9gen' ||
        type === 'covr'
      ) {
        // Locate nested 'data' atom inside tag box
        let sub = bodyStart;
        while (sub + 16 <= atomEnd) {
          const subSize = readUint32BE(bytes, sub);
          const subType = asciiAt(bytes, sub + 4, 4);
          if (subSize < 16 || sub + subSize > atomEnd) break;
          if (subType === 'data') {
            const dataTypeFlag = readUint32BE(bytes, sub + 8);
            const payload = bytes.subarray(sub + 16, sub + subSize);
            if (type === 'covr' && !result.coverBytes && payload.length > 16) {
              result.coverBytes = new Uint8Array(payload);
              result.coverMime =
                dataTypeFlag === 14
                  ? 'image/png'
                  : normalizeCoverMime('', payload);
            } else if (type !== 'covr') {
              const text = new TextDecoder('utf-8').decode(payload).trim();
              if (text) {
                if (type === '\u00a9nam') result.title = text;
                else if (type === '\u00a9ART') result.artist = text;
                else if (type === '\u00a9alb') result.album = text;
                else if (type === '\u00a9gen') result.genre = text;
                else if (type === '\u00a9day') {
                  const m = text.match(/\d{4}/);
                  if (m) result.year = Number(m[0]);
                }
              }
            }
          }
          sub += subSize;
        }
      }

      pos = atomEnd;
    }
  };

  walkAtoms(0, bytes.length);
  return result;
}

export function parseBinaryAudioMetadata(
  bytes: Uint8Array
): ParsedAudioMetadata {
  return (
    parseId3v2(bytes) ||
    parseFlacMetadata(bytes) ||
    parseMp4Metadata(bytes) ||
    {}
  );
}

/**
 * Extracts real playback duration from a local audio blob URL using HTML5 Audio.
 */
function probeAudioDuration(audioUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const probe = document.createElement('audio');
    probe.preload = 'metadata';

    let settled = false;
    const finish = (seconds: number) => {
      if (settled) return;
      settled = true;
      probe.src = '';
      probe.load();
      resolve(Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : 180);
    };

    const timer = window.setTimeout(() => finish(180), 4000);
    probe.addEventListener(
      'loadedmetadata',
      () => {
        window.clearTimeout(timer);
        finish(probe.duration);
      },
      { once: true }
    );
    probe.addEventListener(
      'error',
      () => {
        window.clearTimeout(timer);
        finish(180);
      },
      { once: true }
    );

    probe.src = audioUrl;
  });
}

export interface LocalImportSummary {
  tracks: Track[];
  skippedCount: number;
}

export function extractAudioFormat(filename: string): string {
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx === -1) return 'AUDIO';
  return filename.slice(dotIdx + 1).toUpperCase();
}

function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

/**
 * Imports lightweight Electron disk references directly from disk via `nexa-media://`
 * without copying audio files or loading full binaries into memory.
 */
export async function importDiskMediaRefs(
  refs: Array<{
    filePath: string;
    mediaUrl: string;
    name: string;
    relativePath: string;
    mimeType: string;
    size: number;
    lastModified: number;
  }>
): Promise<LocalImportSummary> {
  const supported = refs.filter((ref) => isSupportedAudioFile(ref.name));
  const skippedCount = refs.length - supported.length;
  const tracks: Track[] = [];

  for (const ref of supported) {
    const fallback = parseFilenameMetadata(ref.name, ref.relativePath);
    let parsed: ParsedAudioMetadata = {};

    // Read only a small header slice via HTTP Range to extract ID3v2/FLAC/MP4 tags without copying the file
    try {
      const resp = await fetch(ref.mediaUrl, {
        headers: { Range: 'bytes=0-262143' },
      });
      if (resp.ok || resp.status === 206) {
        const buf = await resp.arrayBuffer();
        parsed = parseBinaryAudioMetadata(new Uint8Array(buf));
      }
    } catch {
      parsed = {};
    }

    const title = parsed.title || fallback.title;
    const artist = parsed.artist || fallback.artist;
    const album = parsed.album || fallback.album;
    const year = parsed.year || new Date(ref.lastModified || Date.now()).getFullYear();
    const genre = parsed.genre || 'Local Audio';

    const procedural = pickProceduralCover(title, artist);
    const duration = await probeAudioDuration(ref.mediaUrl);

    let embeddedCoverUrl: string | null = null;
    if (
      parsed.coverBytes &&
      parsed.coverBytes.length > 0 &&
      parsed.coverBytes.length <= 2 * 1024 * 1024
    ) {
      embeddedCoverUrl = bytesToDataUrl(
        parsed.coverBytes,
        parsed.coverMime || 'image/jpeg'
      );
    }

    const stableId = `disk-${hashTrackKey(ref.filePath, `${ref.size}`).toString(16)}`;
    const audioFormat = extractAudioFormat(ref.name);

    tracks.push({
      id: stableId,
      title,
      artist,
      verified: false,
      album,
      year,
      genre,
      duration,
      artworkVariant: procedural.variant,
      artworkLines: buildArtworkLines(title),
      palette: procedural.palette,
      audioUrl: ref.mediaUrl,
      mediaUrl: ref.mediaUrl,
      filePath: ref.filePath,
      isSynthesizedSample: false,
      isLocalImport: true,
      customCoverUrl: embeddedCoverUrl,
      embeddedCoverUrl,
      audioFormat,
      fileName: ref.name,
    });
  }

  return { tracks, skippedCount };
}

/**
 * Browser preview fallback for multi-file / webkitdirectory selection.
 * Plays directly from session object URLs without storing audio file binaries in IndexedDB.
 */
export async function importLocalAudioFiles(
  fileList: FileList | File[]
): Promise<LocalImportSummary> {
  const files = Array.from(fileList);
  const supported = files.filter((file) => isSupportedAudioFile(file.name));
  const skippedCount = files.length - supported.length;

  const tracks: Track[] = [];

  for (let i = 0; i < supported.length; i++) {
    const file = supported[i];
    const relPath =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const fallback = parseFilenameMetadata(file.name, relPath);

    // Read only header slice (first 2.5 MB covers ID3v2 APIC + FLAC PICTURE + MP4 moov headers)
    let parsed: ParsedAudioMetadata = {};
    try {
      const sliceSize = Math.min(file.size, 2.5 * 1024 * 1024);
      const buffer = await file.slice(0, sliceSize).arrayBuffer();
      parsed = parseBinaryAudioMetadata(new Uint8Array(buffer));
    } catch {
      parsed = {};
    }

    const title = parsed.title || fallback.title;
    const artist = parsed.artist || fallback.artist;
    const album = parsed.album || fallback.album;
    const year = parsed.year || new Date(file.lastModified || Date.now()).getFullYear();
    const genre = parsed.genre || 'Local Audio';

    const procedural = pickProceduralCover(title, artist);
    const audioUrl = URL.createObjectURL(file);
    const duration = await probeAudioDuration(audioUrl);

    let embeddedCoverUrl: string | null = null;
    if (
      parsed.coverBytes &&
      parsed.coverBytes.length > 0 &&
      parsed.coverBytes.length <= 2 * 1024 * 1024
    ) {
      embeddedCoverUrl = bytesToDataUrl(
        parsed.coverBytes,
        parsed.coverMime || 'image/jpeg'
      );
    }

    const stableId = `local-${hashTrackKey(title, `${artist}-${file.name}-${file.size}`).toString(16)}`;
    const audioFormat = extractAudioFormat(file.name);

    tracks.push({
      id: stableId,
      title,
      artist,
      verified: false,
      album,
      year,
      genre,
      duration,
      artworkVariant: procedural.variant,
      artworkLines: buildArtworkLines(title),
      palette: procedural.palette,
      audioUrl,
      isSynthesizedSample: false,
      isLocalImport: true,
      customCoverUrl: embeddedCoverUrl,
      embeddedCoverUrl,
      audioFormat,
      fileName: file.name,
    });
  }

  return { tracks, skippedCount };
}

/**
 * Center-crops and resizes a manually selected cover art image to a crisp 640x640
 * square image data URL for instant display on the player card and ambient backdrop.
 */
export function processTrackCoverFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read cover image.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Could not read cover image.'));
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        try {
          const targetSize = 640;
          const canvas = document.createElement('canvas');
          canvas.width = targetSize;
          canvas.height = targetSize;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          const minDim = Math.min(
            img.naturalWidth || img.width,
            img.naturalHeight || img.height
          );
          const sx = ((img.naturalWidth || img.width) - minDim) / 2;
          const sy = ((img.naturalHeight || img.height) - minDim) / 2;
          ctx.drawImage(
            img,
            sx,
            sy,
            minDim,
            minDim,
            0,
            0,
            targetSize,
            targetSize
          );
          const output = canvas.toDataURL('image/webp', 0.9);
          resolve(output.startsWith('data:image/') ? output : dataUrl);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
