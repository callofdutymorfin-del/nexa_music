import {
  FolderPlus,
  Minus,
  PictureInPicture2,
  Settings,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { WindowMode } from '../types/player';

interface TopRightControlsProps {
  accentColor: string;
  windowMode: WindowMode;
  isSettingsActive: boolean;
  importOpen: boolean;
  minimizeToTrayOnClose: boolean;
  onOpenSettings: () => void;
  onOpenImport: () => void;
  onToggleMiniPlayer: () => void;
  onToggleMiniIsland: () => void;
  onEnterFullscreen: () => void;
  onMinimizeWindow?: () => void;
  onMaximizeWindow?: () => void;
  onCloseAction: () => void;
}

export function TopRightControls({
  accentColor,
  windowMode,
  isSettingsActive,
  importOpen,
  minimizeToTrayOnClose,
  onOpenSettings,
  onOpenImport,
  onToggleMiniPlayer,
  onToggleMiniIsland,
  onEnterFullscreen,
  onMinimizeWindow,
  onMaximizeWindow,
  onCloseAction,
}: TopRightControlsProps) {
  const isMini = windowMode === 'mini';
  const isIsland = windowMode === 'island';

  return (
    <div className="electron-no-drag fixed top-4 right-4 z-40 flex items-center gap-1 sm:top-5 sm:right-6">
      {/* Import Music, Settings, Mini-player & Floating Mini Island minimal icon buttons */}
      <button
        type="button"
        onClick={onOpenImport}
        aria-label="Import Music"
        aria-expanded={importOpen}
        title="Import Local Music"
        className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 ${
          importOpen
            ? 'bg-white/15 text-white'
            : 'text-white/65 hover:bg-white/10 hover:text-white'
        }`}
      >
        <FolderPlus className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </button>

      <button
        type="button"
        onClick={onOpenSettings}
        aria-label="NEXA MUSIC Settings"
        aria-pressed={isSettingsActive}
        title="NEXA MUSIC Settings"
        className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 ${
          isSettingsActive
            ? 'bg-white/15 text-white'
            : 'text-white/65 hover:bg-white/10 hover:text-white'
        }`}
        style={{ color: isSettingsActive ? accentColor : undefined }}
      >
        <Settings className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </button>

      <button
        type="button"
        onClick={onToggleMiniPlayer}
        aria-label={isMini ? 'Exit Mini-player' : 'Open Mini-player'}
        aria-pressed={isMini}
        title={isMini ? 'Return to Full App' : 'Compact Mini Player'}
        className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 ${
          isMini
            ? 'bg-white/15 text-white'
            : 'text-white/65 hover:bg-white/10 hover:text-white'
        }`}
        style={{ color: isMini ? accentColor : undefined }}
      >
        <PictureInPicture2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
      </button>

      <button
        type="button"
        onClick={onToggleMiniIsland}
        aria-label={isIsland ? 'Exit Mini Island' : 'Open Mini Island'}
        aria-pressed={isIsland}
        title={isIsland ? 'Return to Full App' : 'Floating Mini Island'}
        className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 ${
          isIsland
            ? 'bg-white/15 text-white'
            : 'text-white/65 hover:bg-white/10 hover:text-white'
        }`}
        style={{ color: isIsland ? accentColor : undefined }}
      >
        <Sparkles className="h-[17px] w-[17px]" strokeWidth={1.75} />
      </button>

      {/* Subtle hairline divider before window-style controls */}
      <span
        className="mx-1.5 hidden h-4 w-px bg-white/15 sm:inline-block"
        aria-hidden="true"
      />

      {/* Subtle window-style minimize / maximize / close controls */}
      <div className="hidden items-center gap-1 sm:flex">
        <button
          type="button"
          onClick={onMinimizeWindow ?? onToggleMiniPlayer}
          aria-label="Minimize to compact player"
          title="Compact Mini Player"
          className="flex h-8 w-8 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
        >
          <Minus className="h-3.5 w-3.5" strokeWidth={1.9} />
        </button>
        <button
          type="button"
          onClick={onMaximizeWindow ?? onEnterFullscreen}
          aria-label="Maximize to Fullscreen"
          title="Fullscreen Now Playing"
          className="flex h-8 w-8 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
        >
          <Square className="h-3 w-3" strokeWidth={1.9} />
        </button>
        <button
          type="button"
          onClick={onCloseAction}
          aria-label={
            minimizeToTrayOnClose
              ? 'Minimize to Mini Island tray'
              : 'Hide player to ambient canvas'
          }
          title={
            minimizeToTrayOnClose
              ? 'Minimize to Mini Island tray'
              : 'Hide player'
          }
          className="flex h-8 w-8 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
        >
          <X className="h-4 w-4" strokeWidth={1.9} />
        </button>
      </div>
    </div>
  );
}
