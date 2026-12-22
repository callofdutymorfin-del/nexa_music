import { useMemo } from 'react';
import { ArrowLeft, Heart, Pause, Play } from 'lucide-react';
import { Playlist, Track } from '../types/player';
import { formatTotalDuration } from '../utils/libraryLogic';
import { AlbumArtwork } from './AlbumArtwork';
import { TrackRow } from './TrackRow';

interface LikedSongsViewProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: string[];
  playlists: Playlist[];
  accentColor: string;
  getFrequencyLevels?: () => [number, number, number, number];
  onSelectTrack: (trackId: string) => void;
  onPlayAllLiked: (likedTrackIds: string[]) => void;
  onTogglePlay: () => void;
  onToggleLike: (trackId: string) => void;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => void;
  onCreatePlaylistWithTrack: (name: string, trackId: string) => void;
  onGeneratePoster?: (trackId: string) => void;
  onEditTrack?: (track: Track) => void;
  onDeleteLocalTrack?: (trackId: string) => void;
  onBackToNowPlaying: () => void;
}

export function LikedSongsView({
  tracks,
  currentTrack,
  isPlaying,
  likedIds,
  playlists,
  accentColor,
  getFrequencyLevels,
  onSelectTrack,
  onPlayAllLiked,
  onTogglePlay,
  onToggleLike,
  onToggleTrackInPlaylist,
  onCreatePlaylistWithTrack,
  onGeneratePoster,
  onEditTrack,
  onDeleteLocalTrack,
  onBackToNowPlaying,
}: LikedSongsViewProps) {
  const likedTracks = useMemo(
    () => tracks.filter((t) => likedIds.includes(t.id)),
    [tracks, likedIds]
  );

  return (
    <section
      aria-label="Liked Songs"
      className="mmd-glass relative z-10 flex max-h-[calc(100vh-5.5rem)] w-full max-w-[1040px] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0a1019]/62 shadow-[0_34px_95px_rgba(0,0,0,0.68)]"
    >
      {/* Header Banner */}
      <div className="shrink-0 border-b border-white/10 px-6 pt-6 pb-5 sm:px-8 sm:pt-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-white/15 shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${accentColor}38, rgba(15, 23, 42, 0.7))`,
              }}
            >
              <Heart
                className="h-7 w-7"
                style={{ color: accentColor, fill: accentColor }}
              />
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-[0.16em] text-white/50 uppercase">
                Favorites Collection
              </p>
              <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Liked Songs
              </h1>
              <p className="mt-0.5 text-xs text-white/55 sm:text-sm">
                {likedTracks.length}{' '}
                {likedTracks.length === 1 ? 'song' : 'songs'}
                {likedTracks.length > 0 &&
                  ` · ${formatTotalDuration(likedTracks)}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {likedTracks.length > 0 && (
              <button
                type="button"
                onClick={() => onPlayAllLiked(likedTracks.map((t) => t.id))}
                className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-[#061214] shadow-md transition-transform hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-white/70 whitespace-nowrap"
                style={{ backgroundColor: accentColor }}
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Play All</span>
              </button>
            )}

            <button
              type="button"
              onClick={onBackToNowPlaying}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-black/25 px-3.5 py-2.5 text-xs font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Player</span>
            </button>
          </div>
        </div>
      </div>

      {/* Liked Track List */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 sm:px-8">
        {likedTracks.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/20 px-6 py-14 text-center">
            <Heart className="h-9 w-9 text-white/30" />
            <p className="mt-3 text-base font-semibold text-white">
              No liked songs yet
            </p>
            <p className="mt-1.5 max-w-sm text-xs text-white/55">
              Tap the heart icon on the Now Playing card or any track row to save favorites here. Changes sync instantly across sessions.
            </p>
            <button
              type="button"
              onClick={onBackToNowPlaying}
              className="mt-5 rounded-full bg-white px-5 py-2 text-xs font-semibold text-[#070b10]"
            >
              Return to Player
            </button>
          </div>
        ) : (
          <div className="space-y-1">
            {likedTracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                isCurrent={track.id === currentTrack?.id}
                isPlaying={isPlaying}
                isLiked={true}
                accentColor={accentColor}
                playlists={playlists}
                getFrequencyLevels={getFrequencyLevels}
                onSelect={onSelectTrack}
                onToggleLike={onToggleLike}
                onToggleTrackInPlaylist={onToggleTrackInPlaylist}
                onCreatePlaylistWithTrack={onCreatePlaylistWithTrack}
                onGeneratePoster={onGeneratePoster}
                onEditTrack={onEditTrack}
                onDeleteLocalTrack={onDeleteLocalTrack}
              />
            ))}
          </div>
        )}
      </div>

      {/* Subtle Uninterrupted Playback Strip */}
      {currentTrack && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 bg-black/30 px-6 py-3 sm:px-8">
          <button
            type="button"
            onClick={onBackToNowPlaying}
            className="flex min-w-0 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-white/70"
          >
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/15">
              <AlbumArtwork track={currentTrack} showTypography={false} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {currentTrack.title}
              </p>
              <p className="truncate text-[11px] text-white/55">
                {currentTrack.artist} · {isPlaying ? 'Playing' : 'Paused'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause current track' : 'Play current track'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#070b10] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-white/70"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px] fill-current" />
            )}
          </button>
        </div>
      )}
    </section>
  );
}
