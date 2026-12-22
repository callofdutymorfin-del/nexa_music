import { FormEvent, useEffect, useRef, useState } from 'react';
import { Pencil, RotateCcw, X } from 'lucide-react';
import { Track } from '../types/player';
import { TrackMetadataPatch } from '../utils/trackOverrides';

interface TrackMetadataModalProps {
  track: Track | null;
  hasOverride: boolean;
  accentColor: string;
  onSave: (track: Track, patch: TrackMetadataPatch) => void;
  onReset: (track: Track) => void;
  onClose: () => void;
}

export function TrackMetadataModal({
  track,
  hasOverride,
  accentColor,
  onSave,
  onReset,
  onClose,
}: TrackMetadataModalProps) {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [year, setYear] = useState('');
  const [error, setError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!track) return;
    setTitle(track.title);
    setArtist(track.artist);
    setAlbum(track.album);
    setYear(track.year ? String(track.year) : '');
    setError(null);
    const timer = window.setTimeout(() => titleInputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [track]);

  useEffect(() => {
    if (!track) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [track, onClose]);

  if (!track) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanArtist = artist.trim();
    const cleanAlbum = album.trim();

    if (!cleanTitle) {
      setError('Track title cannot be empty.');
      return;
    }

    let parsedYear: number | null = null;
    if (year.trim()) {
      const n = Number(year.trim());
      if (!Number.isInteger(n) || n < 1900 || n > 2100) {
        setError('Year must be between 1900 and 2100 (or leave blank).');
        return;
      }
      parsedYear = n;
    }

    onSave(track, {
      title: cleanTitle,
      artist: cleanArtist || 'Unknown Artist',
      album: cleanAlbum || 'Single',
      year: parsedYear,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/62 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Edit Track Metadata"
      data-testid="track-metadata-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mmd-glass relative w-full max-w-md rounded-3xl border border-white/15 bg-[#0b111d]/92 p-6 shadow-[0_32px_90px_rgba(0,0,0,0.82)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06]"
              style={{ color: accentColor }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Edit Track Info
              </h2>
              <p className="text-[11px] text-white/45">
                Saved locally · original audio file stays untouched
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close metadata editor"
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label
              htmlFor="meta-track-title"
              className="mb-1 block text-[11px] font-medium tracking-wider text-white/55 uppercase"
            >
              Track Title
            </label>
            <input
              ref={titleInputRef}
              id="meta-track-title"
              data-testid="metadata-input-title"
              type="text"
              dir="auto"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Track title"
              maxLength={140}
              className="w-full rounded-xl border border-white/14 bg-white/[0.06] px-3.5 py-2.5 text-sm text-white placeholder-white/30 transition-colors focus:border-white/35 focus:bg-white/[0.09] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="meta-track-artist"
              className="mb-1 block text-[11px] font-medium tracking-wider text-white/55 uppercase"
            >
              Artist
            </label>
            <input
              id="meta-track-artist"
              data-testid="metadata-input-artist"
              type="text"
              dir="auto"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Artist name"
              maxLength={140}
              className="w-full rounded-xl border border-white/14 bg-white/[0.06] px-3.5 py-2.5 text-sm text-white placeholder-white/30 transition-colors focus:border-white/35 focus:bg-white/[0.09] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label
                htmlFor="meta-track-album"
                className="mb-1 block text-[11px] font-medium tracking-wider text-white/55 uppercase"
              >
                Album
              </label>
              <input
                id="meta-track-album"
                data-testid="metadata-input-album"
                type="text"
                dir="auto"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                placeholder="Album name"
                maxLength={140}
                className="w-full rounded-xl border border-white/14 bg-white/[0.06] px-3.5 py-2.5 text-sm text-white placeholder-white/30 transition-colors focus:border-white/35 focus:bg-white/[0.09] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="meta-track-year"
                className="mb-1 block text-[11px] font-medium tracking-wider text-white/55 uppercase"
              >
                Year
              </label>
              <input
                id="meta-track-year"
                data-testid="metadata-input-year"
                type="text"
                inputMode="numeric"
                value={year}
                onChange={(e) => {
                  setYear(e.target.value.replace(/[^\d]/g, '').slice(0, 4));
                  if (error) setError(null);
                }}
                placeholder="Optional"
                className="w-full rounded-xl border border-white/14 bg-white/[0.06] px-3 py-2.5 text-sm tabular-nums text-white placeholder-white/30 transition-colors focus:border-white/35 focus:bg-white/[0.09] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-300" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            {hasOverride ? (
              <button
                type="button"
                data-testid="metadata-reset-btn"
                onClick={() => {
                  onReset(track);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="metadata-save-btn"
                className="rounded-xl px-4 py-2 text-xs font-semibold text-[#05080f] transition-transform hover:brightness-110 active:scale-[0.98]"
                style={{ backgroundColor: accentColor }}
              >
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
