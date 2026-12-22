import { ChangeEvent, FormEvent, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Disc3,
  FileAudio,
  FolderOpen,
  ListMusic,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { DiskMediaFileRef, getDesktopBridge } from '../desktop/windowBridge';
import { LibraryTab, Playlist, Track } from '../types/player';
import {
  formatTotalDuration,
  groupTracksByAlbum,
  groupTracksByArtist,
  resolveRecentlyPlayedTracks,
} from '../utils/libraryLogic';
import { AlbumArtwork } from './AlbumArtwork';
import { TrackRow } from './TrackRow';

interface LibraryViewProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  likedIds: string[];
  playlists: Playlist[];
  recentlyPlayedIds: string[];
  accentColor: string;
  isImporting: boolean;
  lastImportMessage: string | null;
  activeTab: LibraryTab;
  selectedAlbumKey: string | null;
  selectedArtistKey: string | null;
  selectedPlaylistId: string | null;
  getFrequencyLevels?: () => [number, number, number, number];
  onTabChange: (tab: LibraryTab) => void;
  onSelectAlbum: (key: string | null) => void;
  onSelectArtist: (key: string | null) => void;
  onSelectPlaylist: (id: string | null) => void;
  onSelectTrack: (trackId: string) => void;
  onPlayTrackList: (trackIds: string[]) => void;
  onTogglePlay: () => void;
  onToggleLike: (trackId: string) => void;
  onImportFiles: (files: FileList | File[]) => Promise<void>;
  onImportDiskRefs: (refs: DiskMediaFileRef[]) => Promise<void>;
  onGeneratePoster: (trackId: string) => void;
  onCreatePlaylist: (name: string) => Playlist | null;
  onRenamePlaylist: (playlistId: string, name: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => void;
  onCreatePlaylistWithTrack: (name: string, trackId: string) => void;
  onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  onEditTrack?: (track: Track) => void;
  onDeleteLocalTrack: (trackId: string) => void;
  onBackToNowPlaying: () => void;
}

const LIBRARY_TABS: Array<{ id: LibraryTab; label: string }> = [
  { id: 'all', label: 'All Songs' },
  { id: 'albums', label: 'Albums' },
  { id: 'artists', label: 'Artists' },
  { id: 'playlists', label: 'Playlists' },
  { id: 'recent', label: 'Recently Played' },
];

export function LibraryView({
  tracks,
  currentTrack,
  isPlaying,
  likedIds,
  playlists,
  recentlyPlayedIds,
  accentColor,
  isImporting,
  lastImportMessage,
  activeTab,
  selectedAlbumKey,
  selectedArtistKey,
  selectedPlaylistId,
  getFrequencyLevels,
  onTabChange,
  onSelectAlbum,
  onSelectArtist,
  onSelectPlaylist,
  onSelectTrack,
  onPlayTrackList,
  onTogglePlay,
  onToggleLike,
  onImportFiles,
  onImportDiskRefs,
  onGeneratePoster,
  onCreatePlaylist,
  onRenamePlaylist,
  onDeletePlaylist,
  onToggleTrackInPlaylist,
  onCreatePlaylistWithTrack,
  onRemoveTrackFromPlaylist,
  onEditTrack,
  onDeleteLocalTrack,
  onBackToNowPlaying,
}: LibraryViewProps) {
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);

  // Playlist creation & rename UI state
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [showNewPlaylistForm, setShowNewPlaylistForm] = useState(false);
  const [renamingPlaylistId, setRenamingPlaylistId] = useState<string | null>(
    null
  );
  const [renameDraft, setRenameDraft] = useState('');

  const localTracksCount = useMemo(
    () => tracks.filter((t) => t.isLocalImport).length,
    [tracks]
  );
  const albumGroups = useMemo(() => groupTracksByAlbum(tracks), [tracks]);
  const artistGroups = useMemo(() => groupTracksByArtist(tracks), [tracks]);
  const recentTracks = useMemo(
    () => resolveRecentlyPlayedTracks(recentlyPlayedIds, tracks),
    [recentlyPlayedIds, tracks]
  );

  const trackById = useMemo(
    () => new Map(tracks.map((t) => [t.id, t])),
    [tracks]
  );

  const selectedAlbum = useMemo(
    () => albumGroups.find((a) => a.key === selectedAlbumKey) ?? null,
    [albumGroups, selectedAlbumKey]
  );

  const selectedArtist = useMemo(
    () => artistGroups.find((a) => a.key === selectedArtistKey) ?? null,
    [artistGroups, selectedArtistKey]
  );

  const selectedPlaylist = useMemo(
    () => playlists.find((p) => p.id === selectedPlaylistId) ?? null,
    [playlists, selectedPlaylistId]
  );

  const selectedPlaylistTracks = useMemo(() => {
    if (!selectedPlaylist) return [];
    return selectedPlaylist.trackIds
      .map((id) => trackById.get(id))
      .filter((t): t is Track => Boolean(t));
  }, [selectedPlaylist, trackById]);

  const handleNativeImportChange = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const input = event.currentTarget;
    const files = input.files ? Array.from(input.files) : [];
    try {
      if (files.length > 0) {
        await onImportFiles(files);
      }
    } finally {
      input.value = '';
    }
  };

  const handleChooseFolder = async () => {
    const nativeRefs = await getDesktopBridge().pickMusicFolderNative();
    if (nativeRefs === null) {
      folderInputRef.current?.click();
      return;
    }
    if (nativeRefs.length > 0) {
      await onImportDiskRefs(nativeRefs);
    }
  };

  const handleChooseFiles = async () => {
    const nativeRefs = await getDesktopBridge().pickMusicFilesNative();
    if (nativeRefs === null) {
      filesInputRef.current?.click();
      return;
    }
    if (nativeRefs.length > 0) {
      await onImportDiskRefs(nativeRefs);
    }
  };

  const handleCreatePlaylistSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    const created = onCreatePlaylist(trimmed);
    if (created) {
      setNewPlaylistName('');
      setShowNewPlaylistForm(false);
    }
  };

  const startRename = (playlist: Playlist) => {
    setRenamingPlaylistId(playlist.id);
    setRenameDraft(playlist.name);
  };

  const commitRename = (e: FormEvent, playlistId: string) => {
    e.preventDefault();
    const trimmed = renameDraft.trim();
    if (trimmed) {
      onRenamePlaylist(playlistId, trimmed);
    }
    setRenamingPlaylistId(null);
    setRenameDraft('');
  };

  return (
    <section
      aria-label="Your Library"
      className="mmd-glass relative z-10 flex max-h-[calc(100vh-5.5rem)] w-full max-w-[1040px] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0a1019]/62 shadow-[0_34px_95px_rgba(0,0,0,0.68)]"
    >
      {/* Hidden native folder & multi-file inputs */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        onChange={handleNativeImportChange}
        aria-label="Import local music folder"
        className="sr-only"
      />
      <input
        ref={filesInputRef}
        type="file"
        multiple
        accept=".mp3,.wav,.flac,.ogg,.m4a,audio/mpeg,audio/wav,audio/flac,audio/ogg,audio/mp4"
        onChange={handleNativeImportChange}
        aria-label="Add local audio files"
        className="sr-only"
      />

      {/* Top Header + Direct Import Folder / Add Files Actions */}
      <div className="shrink-0 border-b border-white/10 px-6 pt-6 pb-5 sm:px-8 sm:pt-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Your Library
            </h1>
            <p className="mt-1 text-xs text-white/55 sm:text-sm">
              {tracks.length} {tracks.length === 1 ? 'song' : 'songs'} ·{' '}
              {localTracksCount} imported · {playlists.length}{' '}
              {playlists.length === 1 ? 'playlist' : 'playlists'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isImporting}
              onClick={() => void handleChooseFolder()}
              className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[#061214] transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-white/70 disabled:opacity-60 whitespace-nowrap"
              style={{ backgroundColor: accentColor }}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>{isImporting ? 'Importing...' : 'Import Folder'}</span>
            </button>

            <button
              type="button"
              disabled={isImporting}
              onClick={() => void handleChooseFiles()}
              className="inline-flex items-center gap-2 rounded-full border border-white/16 bg-white/[0.08] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/[0.15] focus-visible:outline-2 focus-visible:outline-white/70 disabled:opacity-60 whitespace-nowrap"
            >
              <FileAudio className="h-3.5 w-3.5" />
              <span>Add Files</span>
            </button>

            <button
              type="button"
              onClick={onBackToNowPlaying}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-black/25 px-3.5 py-2 text-xs font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Player</span>
            </button>
          </div>
        </div>

        {/* Glassmorphic Top Tabs */}
        <div
          role="tablist"
          aria-label="Library categories"
          className="mt-5 flex items-center gap-1.5 overflow-x-auto pb-0.5"
        >
          {LIBRARY_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  onTabChange(tab.id);
                  if (tab.id !== 'albums') onSelectAlbum(null);
                  if (tab.id !== 'artists') onSelectArtist(null);
                  if (tab.id !== 'playlists') onSelectPlaylist(null);
                }}
                className={`relative rounded-xl px-4 py-2 text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-white/70 whitespace-nowrap sm:text-[13px] ${
                  isActive
                    ? 'bg-white/[0.13] text-white ring-1 ring-white/15'
                    : 'text-white/60 hover:bg-white/[0.06] hover:text-white/90'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute right-3 bottom-0 left-3 h-[2px] rounded-full"
                    style={{ backgroundColor: accentColor }}
                    aria-hidden="true"
                  />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>

        {lastImportMessage && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3.5 py-2 text-xs text-white/80">
            <Check
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: accentColor }}
            />
            <span>{lastImportMessage}</span>
          </div>
        )}
      </div>

      {/* Scrollable Tab Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 sm:px-8">
        {/* === ALL SONGS TAB === */}
        {activeTab === 'all' && (
          <div className="space-y-4">
            {tracks.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-white/12 bg-white/[0.04] px-6 py-14 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/12 bg-black/35">
                  <Music2 className="h-6 w-6" style={{ color: accentColor }} />
                </div>
                <p className="mt-4 text-base font-semibold text-white">
                  Your music library is empty
                </p>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-white/55">
                  Select a folder or add MP3, FLAC, WAV, OGG, or M4A tracks. Audio streams directly from your disk — nothing is copied or modified.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleChooseFolder()}
                    className="inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-[#061214]"
                    style={{ backgroundColor: accentColor }}
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Import Folder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleChooseFiles()}
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                  >
                    <FileAudio className="h-3.5 w-3.5" />
                    <span>Add Files</span>
                  </button>
                </div>
              </div>
            ) : (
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
                    onEditTrack={onEditTrack}
                    onDeleteLocalTrack={onDeleteLocalTrack}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* === ALBUMS TAB === */}
        {activeTab === 'albums' &&
          (selectedAlbum ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => onSelectAlbum(null)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white/80 transition-colors hover:bg-white/12 hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>All Albums</span>
                </button>
              </div>

              <div className="flex flex-col gap-5 rounded-2xl border border-white/10 bg-black/25 p-5 sm:flex-row sm:items-center">
                <div className="h-28 w-28 shrink-0 overflow-hidden rounded-2xl shadow-lg ring-1 ring-white/15">
                  <AlbumArtwork
                    track={selectedAlbum.coverTrack}
                    showTypography={false}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold tracking-[0.16em] text-white/50 uppercase">
                    Album · {selectedAlbum.year}
                  </p>
                  <h2 className="mt-1 truncate text-2xl font-bold text-white">
                    {selectedAlbum.album}
                  </h2>
                  <p className="mt-1 text-sm text-white/65">
                    {selectedAlbum.artist} · {selectedAlbum.tracks.length}{' '}
                    {selectedAlbum.tracks.length === 1 ? 'track' : 'tracks'} ·{' '}
                    {formatTotalDuration(selectedAlbum.tracks)}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onPlayTrackList(selectedAlbum.tracks.map((t) => t.id))
                    }
                    className="mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-[#061214] transition-transform hover:scale-[1.03]"
                    style={{ backgroundColor: accentColor }}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Play Album</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                {selectedAlbum.tracks.map((track, idx) => (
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
                    onEditTrack={onEditTrack}
                    onDeleteLocalTrack={onDeleteLocalTrack}
                  />
                ))}
              </div>
            </div>
          ) : albumGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/20 px-6 py-14 text-center">
              <Disc3 className="h-9 w-9 text-white/30" />
              <p className="mt-3 text-base font-semibold text-white">
                No albums yet
              </p>
              <p className="mt-1 max-w-sm text-xs text-white/55">
                Import a music folder or audio files and your albums will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {albumGroups.map((album) => (
                <button
                  key={album.key}
                  type="button"
                  onClick={() => onSelectAlbum(album.key)}
                  className="group flex flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-left transition-all hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-white/70"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-xl ring-1 ring-white/12">
                    <AlbumArtwork track={album.coverTrack} showTypography={false} />
                    <div className="absolute right-2.5 bottom-2.5 flex h-10 w-10 translate-y-1 items-center justify-center rounded-full bg-white text-[#070b10] opacity-0 shadow-lg transition-all group-hover:translate-y-0 group-hover:opacity-100">
                      <Play className="h-4 w-4 translate-x-[1px] fill-current" />
                    </div>
                  </div>
                  <p className="mt-3 truncate text-sm font-semibold text-white">
                    {album.album}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-white/55">
                    {album.artist} · {album.tracks.length}{' '}
                    {album.tracks.length === 1 ? 'track' : 'tracks'}
                  </p>
                </button>
              ))}
            </div>
          ))}

        {/* === ARTISTS TAB === */}
        {activeTab === 'artists' &&
          (selectedArtist ? (
            <div className="space-y-5">
              <button
                type="button"
                onClick={() => onSelectArtist(null)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white/80 transition-colors hover:bg-white/12 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>All Artists</span>
              </button>

              <div className="flex flex-col gap-5 rounded-2xl border border-white/10 bg-black/25 p-5 sm:flex-row sm:items-center">
                <div className="h-28 w-28 shrink-0 overflow-hidden rounded-full shadow-lg ring-2 ring-white/15">
                  <AlbumArtwork
                    track={selectedArtist.coverTrack}
                    showTypography={false}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold tracking-[0.16em] text-white/50 uppercase">
                    Artist
                  </p>
                  <h2 className="mt-1 truncate text-2xl font-bold text-white">
                    {selectedArtist.artist}
                  </h2>
                  <p className="mt-1 text-sm text-white/65">
                    {selectedArtist.tracks.length}{' '}
                    {selectedArtist.tracks.length === 1 ? 'song' : 'songs'} ·{' '}
                    {selectedArtist.albumCount}{' '}
                    {selectedArtist.albumCount === 1 ? 'album' : 'albums'}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onPlayTrackList(selectedArtist.tracks.map((t) => t.id))
                    }
                    className="mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-[#061214] transition-transform hover:scale-[1.03]"
                    style={{ backgroundColor: accentColor }}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Play Artist</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                {selectedArtist.tracks.map((track, idx) => (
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
                    onEditTrack={onEditTrack}
                    onDeleteLocalTrack={onDeleteLocalTrack}
                  />
                ))}
              </div>
            </div>
          ) : artistGroups.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/20 px-6 py-14 text-center">
              <User className="h-9 w-9 text-white/30" />
              <p className="mt-3 text-base font-semibold text-white">
                No artists yet
              </p>
              <p className="mt-1 max-w-sm text-xs text-white/55">
                Artists will be organized here as soon as you select a music folder or add local files.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {artistGroups.map((artist) => (
                <button
                  key={artist.key}
                  type="button"
                  onClick={() => onSelectArtist(artist.key)}
                  className="group flex flex-col items-center rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-center transition-all hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-white/70"
                >
                  <div className="relative h-28 w-28 overflow-hidden rounded-full ring-2 ring-white/12 sm:h-32 sm:w-32">
                    <AlbumArtwork
                      track={artist.coverTrack}
                      showTypography={false}
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
                      <User className="h-6 w-6 text-white" />
                    </div>
                  </div>
                  <p className="mt-3.5 w-full truncate text-sm font-semibold text-white">
                    {artist.artist}
                  </p>
                  <p className="mt-0.5 text-xs text-white/55">
                    {artist.tracks.length}{' '}
                    {artist.tracks.length === 1 ? 'song' : 'songs'}
                  </p>
                </button>
              ))}
            </div>
          ))}

        {/* === PLAYLISTS TAB === */}
        {activeTab === 'playlists' &&
          (selectedPlaylist ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onSelectPlaylist(null);
                    setRenamingPlaylistId(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white/80 transition-colors hover:bg-white/12 hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>All Playlists</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startRename(selectedPlaylist)}
                    aria-label={`Rename playlist ${selectedPlaylist.name}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-white/80 transition-colors hover:bg-white/12 hover:text-white"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Rename</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeletePlaylist(selectedPlaylist.id);
                      onSelectPlaylist(null);
                    }}
                    aria-label={`Delete playlist ${selectedPlaylist.name}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/20 bg-rose-500/10 px-3.5 py-1.5 text-xs font-medium text-rose-200 transition-colors hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-5 rounded-2xl border border-white/10 bg-black/25 p-5 sm:flex-row sm:items-center">
                <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/[0.06] ring-1 ring-white/15">
                  {selectedPlaylistTracks[0] ? (
                    <AlbumArtwork
                      track={selectedPlaylistTracks[0]}
                      showTypography={false}
                    />
                  ) : (
                    <ListMusic className="h-10 w-10 text-white/40" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold tracking-[0.16em] text-white/50 uppercase">
                    Playlist
                  </p>
                  {renamingPlaylistId === selectedPlaylist.id ? (
                    <form
                      onSubmit={(e) => commitRename(e, selectedPlaylist.id)}
                      className="mt-1.5 flex max-w-md items-center gap-2"
                    >
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        aria-label="Rename playlist input"
                        autoFocus
                        maxLength={60}
                        className="min-w-0 flex-1 rounded-xl border border-white/20 bg-black/50 px-3 py-1.5 text-base font-semibold text-white focus:border-white/40 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-xl px-3.5 py-1.5 text-xs font-semibold text-[#061214]"
                        style={{ backgroundColor: accentColor }}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingPlaylistId(null)}
                        aria-label="Cancel rename"
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 text-white/65 hover:bg-white/10"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </form>
                  ) : (
                    <h2 className="mt-1 truncate text-2xl font-bold text-white">
                      {selectedPlaylist.name}
                    </h2>
                  )}
                  <p className="mt-1 text-sm text-white/60">
                    {selectedPlaylistTracks.length}{' '}
                    {selectedPlaylistTracks.length === 1 ? 'track' : 'tracks'}
                    {selectedPlaylistTracks.length > 0 &&
                      ` · ${formatTotalDuration(selectedPlaylistTracks)}`}
                  </p>
                  {selectedPlaylistTracks.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onPlayTrackList(selectedPlaylistTracks.map((t) => t.id))
                      }
                      className="mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-[#061214] transition-transform hover:scale-[1.03]"
                      style={{ backgroundColor: accentColor }}
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Play Playlist</span>
                    </button>
                  )}
                </div>
              </div>

              {selectedPlaylistTracks.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/20 px-6 py-12 text-center">
                  <ListMusic className="h-8 w-8 text-white/35" />
                  <p className="mt-3 text-sm font-semibold text-white">
                    This playlist is empty
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-white/55">
                    Click the three-dots menu on any song in All Songs, Search, or Now Playing to add it here.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPlaylist(null);
                      onTabChange('all');
                    }}
                    className="mt-4 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#070b10]"
                  >
                    Browse All Songs
                  </button>
                </div>
              ) : (
                <div className="space-y-1">
                  {selectedPlaylistTracks.map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      index={idx}
                      isCurrent={track.id === currentTrack?.id}
                      isPlaying={isPlaying}
                      isLiked={likedIds.includes(track.id)}
                      accentColor={accentColor}
                      playlists={playlists}
                      activePlaylistId={selectedPlaylist.id}
                      getFrequencyLevels={getFrequencyLevels}
                      onSelect={onSelectTrack}
                      onToggleLike={onToggleLike}
                      onToggleTrackInPlaylist={onToggleTrackInPlaylist}
                      onCreatePlaylistWithTrack={onCreatePlaylistWithTrack}
                      onGeneratePoster={onGeneratePoster}
                      onEditTrack={onEditTrack}
                      onRemoveFromActivePlaylist={(trackId) =>
                        onRemoveTrackFromPlaylist(selectedPlaylist.id, trackId)
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Create New Playlist Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-medium text-white/55">
                  Organize your local library tracks into custom collections.
                </p>
                {!showNewPlaylistForm && (
                  <button
                    type="button"
                    onClick={() => setShowNewPlaylistForm(true)}
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-[#061214] transition-transform hover:scale-[1.02]"
                    style={{ backgroundColor: accentColor }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>New Playlist</span>
                  </button>
                )}
              </div>

              {showNewPlaylistForm && (
                <form
                  onSubmit={handleCreatePlaylistSubmit}
                  className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-white/14 bg-black/30 p-3.5"
                >
                  <input
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="Enter playlist name (e.g. Late Night Focus)..."
                    aria-label="Create playlist name"
                    autoFocus
                    maxLength={60}
                    className="min-w-[200px] flex-1 rounded-xl border border-white/15 bg-black/40 px-3.5 py-2 text-sm text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!newPlaylistName.trim()}
                    className="rounded-xl px-4 py-2 text-xs font-semibold text-[#061214] disabled:opacity-40"
                    style={{ backgroundColor: accentColor }}
                  >
                    Create
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewPlaylistForm(false);
                      setNewPlaylistName('');
                    }}
                    className="rounded-xl border border-white/12 px-3 py-2 text-xs font-medium text-white/70 hover:bg-white/10"
                  >
                    Cancel
                  </button>
                </form>
              )}

              {playlists.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/20 px-6 py-12 text-center">
                  <Disc3 className="h-9 w-9 text-white/35" />
                  <p className="mt-3 text-base font-semibold text-white">
                    No playlists created yet
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-white/55">
                    Create a playlist to group your favorite tracks and keep them synced across reloads.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowNewPlaylistForm(true)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#070b10]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create Your First Playlist</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {playlists.map((pl) => {
                    const firstTrack = pl.trackIds
                      .map((id) => trackById.get(id))
                      .find((t): t is Track => Boolean(t));
                    const isRenaming = renamingPlaylistId === pl.id;

                    return (
                      <div
                        key={pl.id}
                        className="group flex flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 transition-all hover:border-white/20 hover:bg-white/[0.07]"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectPlaylist(pl.id)}
                          aria-label={`Open playlist ${pl.name}`}
                          className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-black/35 ring-1 ring-white/10 focus-visible:outline-2 focus-visible:outline-white/70"
                        >
                          {firstTrack ? (
                            <AlbumArtwork
                              track={firstTrack}
                              showTypography={false}
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <ListMusic className="h-8 w-8 text-white/30" />
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                          <span className="absolute bottom-2.5 left-3 text-[11px] font-medium text-white/80">
                            {pl.trackIds.length}{' '}
                            {pl.trackIds.length === 1 ? 'track' : 'tracks'}
                          </span>
                        </button>

                        <div className="mt-3 flex items-center justify-between gap-2">
                          {isRenaming ? (
                            <form
                              onSubmit={(e) => commitRename(e, pl.id)}
                              className="flex min-w-0 flex-1 items-center gap-1.5"
                            >
                              <input
                                type="text"
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                aria-label={`New name for ${pl.name}`}
                                autoFocus
                                maxLength={60}
                                className="min-w-0 flex-1 rounded-lg border border-white/20 bg-black/50 px-2.5 py-1 text-xs text-white focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[#061214]"
                                style={{ backgroundColor: accentColor }}
                              >
                                Save
                              </button>
                            </form>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onSelectPlaylist(pl.id)}
                                className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-white hover:underline"
                              >
                                {pl.name}
                              </button>
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => startRename(pl)}
                                  aria-label={`Rename ${pl.name}`}
                                  className="flex h-7 w-7 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/10 hover:text-white"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeletePlaylist(pl.id)}
                                  aria-label={`Delete ${pl.name}`}
                                  className="flex h-7 w-7 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-rose-500/20 hover:text-rose-200"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

        {/* === RECENTLY PLAYED TAB === */}
        {activeTab === 'recent' &&
          (recentTracks.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/20 px-6 py-12 text-center">
              <Clock className="h-8 w-8 text-white/35" />
              <p className="mt-3 text-base font-semibold text-white">
                No listening history yet
              </p>
              <p className="mt-1 max-w-sm text-xs text-white/55">
                Tracks you play will appear here in chronological order and persist across reloads.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {recentTracks.map((track, idx) => (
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
                  onEditTrack={onEditTrack}
                  onDeleteLocalTrack={onDeleteLocalTrack}
                />
              ))}
            </div>
          ))}
      </div>

      {/* Subtle Uninterrupted Playback Strip at Bottom of Library */}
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
