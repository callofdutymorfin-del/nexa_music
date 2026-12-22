import { Track } from '../types/player';

const DB_NAME = 'nexa-music-library-db';
const DB_VERSION = 1;
const STORE_TRACK_REFS = 'trackRefs';
const STORE_COVER_OVERRIDES = 'coverOverrides';

interface StoredTrackRefRecord {
  id: string;
  metadata: Track;
  importedAt: number;
}

interface StoredCoverOverrideRecord {
  trackId: string;
  dataUrl: string;
  updatedAt: number;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_TRACK_REFS)) {
          db.createObjectStore(STORE_TRACK_REFS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_COVER_OVERRIDES)) {
          db.createObjectStore(STORE_COVER_OVERRIDES, { keyPath: 'trackId' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function sanitizeTrackForMetadataStorage(track: Track): Track {
  // Never store transient blob: URLs or binary audio Blobs — only lightweight metadata and disk mediaUrl/filePath
  const isBlobUrl = (url?: string | null) =>
    typeof url === 'string' && url.startsWith('blob:');

  return {
    ...track,
    audioUrl: isBlobUrl(track.audioUrl) ? track.mediaUrl : track.audioUrl,
    embeddedCoverUrl: isBlobUrl(track.embeddedCoverUrl)
      ? null
      : (track.embeddedCoverUrl ?? null),
    customCoverUrl: isBlobUrl(track.customCoverUrl)
      ? null
      : (track.customCoverUrl ?? null),
  };
}

/**
 * Persists lightweight track metadata and original disk path/mediaUrl references ONLY.
 * Audio file binaries/Blobs are NEVER copied or stored in IndexedDB.
 */
export async function saveTrackRefsToDb(tracks: Track[]): Promise<void> {
  // Persist tracks that have a durable disk reference (mediaUrl / filePath)
  const persistable = tracks.filter((t) => Boolean(t.mediaUrl || t.filePath));
  if (persistable.length === 0) return;

  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_TRACK_REFS, 'readwrite');
      const store = tx.objectStore(STORE_TRACK_REFS);
      const baseTime = Date.now();

      persistable.forEach((track, index) => {
        const record: StoredTrackRefRecord = {
          id: track.id,
          metadata: sanitizeTrackForMetadataStorage(track),
          importedAt: baseTime + index,
        };
        store.put(record);
      });

      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Hydrates persisted lightweight track references from IndexedDB so tracks stream
 * instantaneously from their original disk paths via `nexa-media://`.
 */
export async function loadTrackRefsFromDb(): Promise<Track[]> {
  const db = await openDatabase();
  if (!db) return [];

  return new Promise<Track[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_TRACK_REFS, 'readonly');
      const req = tx.objectStore(STORE_TRACK_REFS).getAll();

      req.onsuccess = () => {
        const records = (req.result as StoredTrackRefRecord[]) || [];
        records.sort((a, b) => (a.importedAt || 0) - (b.importedAt || 0));

        const hydrated: Track[] = [];
        for (const rec of records) {
          if (!rec?.metadata) continue;
          const mediaUrl = rec.metadata.mediaUrl || rec.metadata.audioUrl;
          if (!mediaUrl) continue;
          hydrated.push({
            ...rec.metadata,
            audioUrl: mediaUrl,
            mediaUrl,
            isLocalImport: true,
            isSynthesizedSample: false,
          });
        }

        db.close();
        resolve(hydrated);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

/**
 * Safe Delete: ONLY removes the track reference from app metadata storage.
 * NEVER touches, modifies, or deletes the user's audio file on disk.
 */
export async function deleteLocalTrackFromDb(trackId: string): Promise<void> {
  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_TRACK_REFS, 'readwrite');
      tx.objectStore(STORE_TRACK_REFS).delete(trackId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Persists a user's manual cover art override or generated poster PNG data URL in IndexedDB.
 */
export async function saveCoverOverrideToDb(
  trackId: string,
  dataUrl: string
): Promise<void> {
  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_COVER_OVERRIDES, 'readwrite');
      const record: StoredCoverOverrideRecord = {
        trackId,
        dataUrl,
        updatedAt: Date.now(),
      };
      tx.objectStore(STORE_COVER_OVERRIDES).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function deleteCoverOverrideFromDb(trackId: string): Promise<void> {
  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_COVER_OVERRIDES, 'readwrite');
      tx.objectStore(STORE_COVER_OVERRIDES).delete(trackId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadAllCoverOverridesFromDb(): Promise<
  Record<string, string>
> {
  const db = await openDatabase();
  if (!db) return {};

  return new Promise<Record<string, string>>((resolve) => {
    try {
      const tx = db.transaction(STORE_COVER_OVERRIDES, 'readonly');
      const req = tx.objectStore(STORE_COVER_OVERRIDES).getAll();
      req.onsuccess = () => {
        const records = (req.result as StoredCoverOverrideRecord[]) || [];
        const map: Record<string, string> = {};
        for (const rec of records) {
          if (rec?.trackId && rec?.dataUrl) {
            map[rec.trackId] = rec.dataUrl;
          }
        }
        db.close();
        resolve(map);
      };
      req.onerror = () => {
        db.close();
        resolve({});
      };
    } catch {
      db.close();
      resolve({});
    }
  });
}

/**
 * Clears all stored lightweight track references and cover overrides from app storage.
 * Original audio files on disk are NEVER modified or deleted.
 */
export async function clearAllLibraryDb(): Promise<void> {
  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(
        [STORE_TRACK_REFS, STORE_COVER_OVERRIDES],
        'readwrite'
      );
      tx.objectStore(STORE_TRACK_REFS).clear();
      tx.objectStore(STORE_COVER_OVERRIDES).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
