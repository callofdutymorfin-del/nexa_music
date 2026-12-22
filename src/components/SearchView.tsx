import { useMemo } from 'react';
import {
  ArrowLeft,
  Disc3,
  Pause,
  Play,
  Search,
  User,
  X,
} from 'lucide-react';
import { Playlist, Track } from '../types/player';
import { searchCatalog } from '../utils/libraryLogic';
import { AlbumArtwork } from './AlbumArtwork';
import { TrackRow } from './TrackRow';

interface SearchViewProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: string[];
  playlists: Playlist[];
  searchQuery: string;
  accentColor: string;
  getFrequencyLevels?: () => [number, number, number, number];
  onSearchChange: (value: string) => void;
  onSelectTrack: (trackId: string) => void;
  onTogglePlay: () => void;
  onToggleLike: (trackId: string) => void;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => void;
  onCreatePlaylistWithTrack: (name: string, trackId: string) => void;
  onGeneratePoster?: (trackId: string) => void;
  onEditTrack?: (track: Track) => void;
  onDeleteLocalTrack?: (trackId: string) => void;
  onOpenAlbumInLibrary: (albumKey: string) => void;
  onOpenArtistInLibrary: (artistKey: string) => void;
  onBackToNowPlaying: () => void;
}

export function SearchView({
  tracks,
  currentTrack,
  isPlaying,
  likedIds,
  playlists,
  searchQuery,
  accentColor,
  getFrequencyLevels,
  onSearchChange,
  onSelectTrack,
  onTogglePlay,
  onToggleLike,
  onToggleTrackInPlaylist,
  onCreatePlaylistWithTrack,
  onGeneratePoster,
  onEditTrack,
  onDeleteLocalTrack,
  onOpenAlbumInLibrary,
  onOpenArtistInLibrary,
  onBackToNowPlaying,
}: SearchViewProps) {
  const results = useMemo(
    () => searchCatalog(tracks, searchQuery),
    [tracks, searchQuery]
  );

  const hasQuery = searchQuery.trim().length > 0;
  const hasMatches =
    results.tracks.length > 0 ||
    results.albums.length > 0 ||
    results.artists.length > 0;

  return (
    <section
      aria-label="Search Music"
      className="mmd-glass relative z-10 flex max-h-[calc(100vh-5.5rem)] w-full max-w-[1040px] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0a1019]/62 shadow-[0_34px_95px_rgba(0,0,0,0.68)]"
    >
      {/* Header & Instant Search Bar */}
      <div className="shrink-0 border-b border-white/10 px-6 pt-6 pb-5 sm:px-8 sm:pt-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Search
            </h1>
            <p className="mt-1 text-xs text-white/55 sm:text-sm">
              Instant filter across your local music library by title, artist, or album
            </p>
          </div>

          <button
            type="button"
            onClick={onBackToNowPlaying}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-black/25 px-3.5 py-2 text-xs font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Player</span>
          </button>
        </div>

        <div className="relative mt-4">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-white/50"
            aria-hidden="true"
          />
          <input
            type="text"
            role="searchbox"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search NEXA MUSIC by title, artist, or album..."
            aria-label="Search NEXA MUSIC tracks, artists, and albums"
            autoFocus
            className="w-full rounded-2xl border border-white/15 bg-black/35 py-3 pr-11 pl-11 text-sm text-white placeholder:text-white/40 focus:border-white/30 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-3 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-white/55 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Results Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 sm:px-8">
        {!hasQuery ? (
          tracks.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/20 px-6 py-14 text-center">
              <Search className="h-8 w-8 text-white/30" />
              <p className="mt-3 text-base font-semibold text-white">
                No tracks in your library yet
              </p>
              <p className="mt-1 max-w-sm text-xs text-white/55">
                Import a music folder or add audio files first, then search instantly across titles, artists, and albums.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold tracking-[0.16em] text-white/50 uppercase">
                  All Library Tracks ({tracks.length})
                </h2>
              </div>
              <div className="space-y-1">
                {tracks.map((track, idx) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    index={idx}
                    isCurrent={track.id === currentTrack?.id}
                    isPlaying={isPlaying}
                    isLiked={likedIds.includes(track.id)}
                    accentColor={accentColor}
                    playlists={playlists}
                    getFrequencyLevels={getFrequencyLevels}
                    onSelect={onSelectTrack}
                    onToggleLike={onToggleLike}
                    onToggleTrackInPlaylist={onToggleTrackInPlaylist}
                    onCreatePlaylistWithTrack={onCreatePlaylistWithTrack}
                    onGeneratePoster={onGeneratePoster}
                    onDeleteLocalTrack={onDeleteLocalTrack}
                  />
                ))}
              </div>
            </div>
          )
        ) : !hasMatches ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/20 px-6 py-14 text-center">
            <Search className="h-8 w-8 text-white/30" />
            <p className="mt-3 text-base font-semibold text-white">
              No results found for &ldquo;{searchQuery.trim()}&rdquo;
            </p>
            <p className="mt-1 max-w-sm text-xs text-white/55">
              Check your spelling or try searching by a different track title, artist, or album name.
            </p>
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="mt-4 rounded-full bg-white px-5 py-2 text-xs font-semibold text-[#070b10]"
            >
              Clear Search
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Top Result + Matching Songs split */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {results.topResult && (
                <div className="lg:col-span-5">
                  <h2 className="mb-3 text-xs font-semibold tracking-[0.16em] text-white/50 uppercase">
                    Top Result
                  </h2>
                  <div className="group relative flex flex-col justify-between rounded-2xl border border-white/14 bg-white/[0.06] p-5 transition-colors hover:bg-white/[0.09]">
                    <div className="flex items-start justify-between gap-4">
                      <div
                        className={`h-24 w-24 shrink-0 overflow-hidden shadow-lg ring-1 ring-white/15 ${
                          results.topResult.type === 'artist'
                            ? 'rounded-full'
                            : 'rounded-2xl'
                        }`}
                      >
                        <AlbumArtwork
                          track={results.topResult.track}
                          showTypography={false}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectTrack(results.topResult!.track.id)}
                        aria-label={`Play top result ${results.topResult.title}`}
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[#061214] shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-white/70"
                        style={{ backgroundColor: accentColor }}
                      >
                        {results.topResult.track.id === currentTrack?.id &&
                        isPlaying ? (
                          <Pause className="h-5 w-5 fill-current" />
                        ) : (
                          <Play className="h-5 w-5 translate-x-[1px] fill-current" />
                        )}
                      </button>
                    </div>

                    <div className="mt-5">
                      <h3 className="truncate text-xl font-bold text-white">
                        {results.topResult.title}
                      </h3>
                      <p className="mt-1 truncate text-xs text-white/65">
                        {results.topResult.subtitle}
                      </p>
                      <div className="mt-3 flex items-center gap-2">
                        <span className="rounded-md border border-white/15 bg-black/35 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-white/75 uppercase">
                          {results.topResult.type}
                        </span>
                        {results.topResult.type === 'album' &&
                          results.topResult.albumKey && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenAlbumInLibrary(
                                  results.topResult!.albumKey!
                                )
                              }
                              className="text-xs font-medium text-white/70 underline-offset-4 hover:text-white hover:underline"
                            >
                              View Album
                            </button>
                          )}
                        {results.topResult.type === 'artist' &&
                          results.topResult.artistKey && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenArtistInLibrary(
                                  results.topResult!.artistKey!
                                )
                              }
                              className="text-xs font-medium text-white/70 underline-offset-4 hover:text-white hover:underline"
                            >
                              View Artist
                            </button>
                          )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Matching Tracks */}
              <div className="lg:col-span-7">
                <h2 className="mb-3 text-xs font-semibold tracking-[0.16em] text-white/50 uppercase">
                  Matching Songs ({results.tracks.length})
                </h2>
                <div className="space-y-1">
                  {results.tracks.map((track) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      isCurrent={track.id === currentTrack?.id}
                      isPlaying={isPlaying}
                      isLiked={likedIds.includes(track.id)}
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
              </div>
            </div>

            {/* Matching Albums & Artists */}
            {(results.albums.length > 0 || results.artists.length > 0) && (
              <div className="grid grid-cols-1 gap-5 border-t border-white/10 pt-5 md:grid-cols-2">
                {results.albums.length > 0 && (
                  <div>
                    <h2 className="mb-3 flex items-center gap-1.5 text-xs font-semibold tracking-[0.16em] text-white/50 uppercase">
                      <Disc3 className="h-3.5 w-3.5" />
                      <span>Albums ({results.albums.length})</span>
                    </h2>
                    <div className="grid grid-cols-2 gap-2.5">
                      {results.albums.slice(0, 4).map((album) => (
                        <button
                          key={album.key}
                          type="button"
                          onClick={() => onOpenAlbumInLibrary(album.key)}
                          className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-left transition-colors hover:bg-white/[0.09]"
                        >
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/10">
                            <AlbumArtwork
                              track={album.coverTrack}
                              showTypography={false}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-white">
                              {album.album}
                            </p>
                            <p className="truncate text-[11px] text-white/50">
                              {album.artist}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {results.artists.length > 0 && (
                  <div>
                    <h2 className="mb-3 flex items-center gap-1.5 text-xs font-semibold tracking-[0.16em] text-white/50 uppercase">
                      <User className="h-3.5 w-3.5" />
                      <span>Artists ({results.artists.length})</span>
                    </h2>
                    <div className="grid grid-cols-2 gap-2.5">
                      {results.artists.slice(0, 4).map((artist) => (
                        <button
                          key={artist.key}
                          type="button"
                          onClick={() => onOpenArtistInLibrary(artist.key)}
                          className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-left transition-colors hover:bg-white/[0.09]"
                        >
                          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full ring-1 ring-white/15">
                            <AlbumArtwork
                              track={artist.coverTrack}
                              showTypography={false}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-white">
                              {artist.artist}
                            </p>
                            <p className="truncate text-[11px] text-white/50">
                              {artist.tracks.length}{' '}
                              {artist.tracks.length === 1 ? 'song' : 'songs'}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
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
