import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Heart,
  ListMusic,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  Wand2,
} from 'lucide-react';
import { Playlist, Track } from '../types/player';
import { getTrackFormatBadge } from '../utils/libraryLogic';
import { formatTime } from '../utils/playerLogic';
import { AlbumArtwork } from './AlbumArtwork';
import { EqualizerIcon } from './EqualizerIcon';

interface TrackRowProps {
  track: Track;
  index?: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  accentColor: string;
  playlists: Playlist[];
  activePlaylistId?: string | null;
  getFrequencyLevels?: () => [number, number, number, number];
  onSelect: (trackId: string) => void;
  onToggleLike: (trackId: string) => void;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => void;
  onCreatePlaylistWithTrack?: (name: string, trackId: string) => void;
  onRemoveFromActivePlaylist?: (trackId: string) => void;
  onGeneratePoster?: (trackId: string) => void;
  onEditTrack?: (track: Track) => void;
  onDeleteLocalTrack?: (trackId: string) => void;
}

export function TrackRow({
  track,
  index,
  isCurrent,
  isPlaying,
  isLiked,
  accentColor,
  playlists,
  activePlaylistId,
  getFrequencyLevels,
  onSelect,
  onToggleLike,
  onToggleTrackInPlaylist,
  onCreatePlaylistWithTrack,
  onRemoveFromActivePlaylist,
  onGeneratePoster,
  onEditTrack,
  onDeleteLocalTrack,
}: TrackRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setCreatingNew(false);
        setNewPlaylistName('');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setCreatingNew(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const formatBadge = getTrackFormatBadge(track);
  const canGeneratePoster = !track.embeddedCoverUrl && Boolean(onGeneratePoster);
  const hasGeneratedPoster = typeof track.posterThemeIndex === 'number';

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed || !onCreatePlaylistWithTrack) return;
    onCreatePlaylistWithTrack(trimmed, track.id);
    setNewPlaylistName('');
    setCreatingNew(false);
    setMenuOpen(false);
  };

  return (
    <div
      className={`group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors sm:gap-3.5 sm:px-4 ${
        isCurrent
          ? 'bg-white/[0.11] ring-1 ring-white/15'
          : 'hover:bg-white/[0.06]'
      }`}
    >
      {/* Optional track number on desktop */}
      {typeof index === 'number' && (
        <span className="hidden w-5 shrink-0 text-right text-xs font-medium tabular-nums text-white/35 md:inline-block">
          {index + 1}
        </span>
      )}

      {/* Main clickable track play button */}
      <button
        type="button"
        onClick={() => onSelect(track.id)}
        aria-label={`Play ${track.title} by ${track.artist}`}
        className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 sm:gap-3.5"
      >
        <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl ring-1 ring-white/15 sm:h-12 sm:w-12">
          <AlbumArtwork track={track} showTypography={false} />
          <div
            className={`absolute inset-0 flex items-center justify-center bg-black/50 transition-opacity ${
              isCurrent
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {isCurrent && isPlaying ? (
              <Pause className="h-4 w-4 fill-white text-white" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px] fill-white text-white" />
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className="truncate text-sm font-semibold sm:text-[15px]"
              style={{ color: isCurrent ? accentColor : '#ffffff' }}
            >
              {track.title}
            </span>
            {isCurrent && (
              <EqualizerIcon
                isPlaying={isPlaying}
                accentColor={accentColor}
                getFrequencyLevels={getFrequencyLevels}
              />
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-white/55 sm:text-[13px]">
            <span>{track.artist}</span>
            <span className="mx-1.5 text-white/30">·</span>
            <span className="text-white/45">{track.album}</span>
          </p>
        </div>
      </button>

      {/* Format badge */}
      <span
        className="hidden shrink-0 rounded-md border border-white/12 bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white/65 uppercase sm:inline-flex"
        title={`Audio format: ${formatBadge}`}
      >
        {formatBadge}
      </span>

      {/* Duration */}
      <span className="hidden w-11 shrink-0 text-right text-xs font-medium tabular-nums text-white/50 sm:inline-block">
        {formatTime(track.duration)}
      </span>

      {/* Ultra-minimal 14px metadata edit button (low opacity, highlights on hover) */}
      {onEditTrack && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEditTrack(track);
          }}
          data-testid={`edit-row-metadata-${track.id}`}
          aria-label={`Edit info for ${track.title}`}
          title="Edit track info"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/30 opacity-30 transition-all duration-200 group-hover:opacity-75 hover:bg-white/10 hover:text-white hover:!opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-white/70"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}

      {/* Heart / Like button */}
      <button
        type="button"
        onClick={() => onToggleLike(track.id)}
        aria-label={
          isLiked
            ? `Remove ${track.title} from Liked Songs`
            : `Add ${track.title} to Liked Songs`
        }
        aria-pressed={isLiked}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white/70"
      >
        <Heart
          className="h-4 w-4 transition-colors"
          style={{
            color: isLiked ? accentColor : 'rgba(255,255,255,0.5)',
            fill: isLiked ? accentColor : 'transparent',
          }}
        />
      </button>

      {/* More Options (...) menu */}
      <div className="relative shrink-0" ref={menuRef}>
        <button
          type="button"
          onClick={() => {
            setMenuOpen((prev) => !prev);
            setCreatingNew(false);
          }}
          aria-label={`More options for ${track.title}`}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-white/70 ${
            menuOpen
              ? 'bg-white/15 text-white'
              : 'text-white/50 hover:bg-white/10 hover:text-white'
          }`}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>

        {menuOpen && (
          <div
            role="menu"
            aria-label={`Actions for ${track.title}`}
            className="absolute top-10 right-0 z-50 w-60 rounded-2xl border border-white/15 bg-[#0b101b]/96 p-2 shadow-[0_24px_60px_rgba(0,0,0,0.8)] backdrop-blur-2xl"
          >
            <div className="border-b border-white/10 px-2.5 py-1.5">
              <p className="truncate text-[11px] font-semibold tracking-wider text-white/45 uppercase">
                Add to Playlist
              </p>
            </div>

            <div className="mt-1 max-h-40 space-y-0.5 overflow-y-auto">
              {playlists.length === 0 ? (
                <p className="px-2.5 py-2 text-xs text-white/45">
                  No playlists yet
                </p>
              ) : (
                playlists.map((pl) => {
                  const inPlaylist = pl.trackIds.includes(track.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onToggleTrackInPlaylist(pl.id, track.id);
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <ListMusic className="h-3.5 w-3.5 shrink-0 text-white/50" />
                        <span className="truncate">{pl.name}</span>
                      </span>
                      {inPlaylist && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: accentColor }}
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Quick create playlist inline */}
            {onCreatePlaylistWithTrack && (
              <div className="mt-1 border-t border-white/10 pt-1">
                {creatingNew ? (
                  <form onSubmit={handleQuickCreate} className="flex gap-1.5 p-1">
                    <input
                      type="text"
                      value={newPlaylistName}
                      onChange={(e) => setNewPlaylistName(e.target.value)}
                      placeholder="Playlist name..."
                      aria-label="New playlist name"
                      autoFocus
                      maxLength={60}
                      className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/45 px-2.5 py-1.5 text-xs text-white placeholder:text-white/35 focus:border-white/35 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!newPlaylistName.trim()}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#061214] disabled:opacity-40"
                      style={{ backgroundColor: accentColor }}
                    >
                      Add
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setCreatingNew(true)}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <Plus className="h-3.5 w-3.5 text-white/60" />
                    <span>New Playlist</span>
                  </button>
                )}
              </div>
            )}

            {/* Built-in Poster Generator for tracks without embedded artwork */}
            {canGeneratePoster && (
              <div className="mt-1 border-t border-white/10 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onGeneratePoster?.(track.id);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <Wand2 className="h-3.5 w-3.5" style={{ color: accentColor }} />
                  <span>
                    {hasGeneratedPoster ? 'Regenerate Poster' : 'Generate Poster'}
                  </span>
                </button>
              </div>
            )}

            {/* Remove from active playlist */}
            {activePlaylistId && onRemoveFromActivePlaylist && (
              <div className="mt-1 border-t border-white/10 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onRemoveFromActivePlaylist(track.id);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-rose-300/90 transition-colors hover:bg-rose-500/15 hover:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove from Playlist</span>
                </button>
              </div>
            )}

            {/* Safe delete: removes track reference from app library only (never deletes file on disk) */}
            {onDeleteLocalTrack && !activePlaylistId && (
              <div className="mt-1 border-t border-white/10 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  title="Removes from NEXA MUSIC only — files on disk are never deleted"
                  onClick={() => {
                    onDeleteLocalTrack(track.id);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-rose-300/90 transition-colors hover:bg-rose-500/15 hover:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove from Library</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
