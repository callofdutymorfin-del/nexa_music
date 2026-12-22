import { PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderOpen,
  GripHorizontal,
  Heart,
  Maximize2,
  Music2,
  Pause,
  Pin,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getDesktopBridge } from '../desktop/windowBridge';
import { Track } from '../types/player';
import { formatTime, toPercentage } from '../utils/playerLogic';
import { clampFloatingPosition } from '../utils/settingsLogic';
import { AlbumArtwork } from './AlbumArtwork';

interface MiniPlayerCardProps {
  track: Track | null;
  accentColor: string;
  secondaryColor: string;
  isPlaying: boolean;
  currentTime: number;
  isLiked: boolean;
  volume: number;
  isMuted: boolean;
  alwaysOnTop: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleLike: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleAlwaysOnTop: () => void;
  onSwitchToIsland: () => void;
  onExpand: () => void;
  onOpenImport: () => void;
}

export function MiniPlayerCard({
  track,
  accentColor,
  secondaryColor,
  isPlaying,
  currentTime,
  isLiked,
  volume,
  isMuted,
  alwaysOnTop,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleLike,
  onVolumeChange,
  onToggleMute,
  onToggleAlwaysOnTop,
  onSwitchToIsland,
  onExpand,
  onOpenImport,
}: MiniPlayerCardProps) {
  const desktopBridge = useMemo(() => getDesktopBridge(), []);
  const cardRef = useRef<HTMLElement | null>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);
  const isPointerInsideRef = useRef(false);
  const dragOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    lastScreenX: number;
    lastScreenY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const progressPercent = track ? toPercentage(currentTime, track.duration) : 0;
  const effectiveVolume = isMuted ? 0 : volume;
  const volumePercent = toPercentage(effectiveVolume, 100);

  // Ensure transparent areas around the Mini Player card remain click-through on mount & unmount
  useEffect(() => {
    if (!desktopBridge.isElectron) return;
    void desktopBridge.setIgnoreMouseEvents(true);
    return () => {
      void desktopBridge.setIgnoreMouseEvents(false);
    };
  }, [desktopBridge]);

  // Keep dragged card inside viewport on resize in browser preview
  useEffect(() => {
    if (desktopBridge.isElectron) return;
    const onResize = () => {
      setPosition((prev) => {
        if (!prev || !cardRef.current) return prev;
        const rect = cardRef.current.getBoundingClientRect();
        return clampFloatingPosition(
          prev.x,
          prev.y,
          rect.width,
          rect.height,
          window.innerWidth,
          window.innerHeight
        );
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [desktopBridge.isElectron]);

  useEffect(() => {
    if (!isDragging) return;
    const onPointerMove = (e: PointerEvent) => {
      const origin = dragOriginRef.current;
      const el = cardRef.current;
      if (!origin || !el) return;

      if (desktopBridge.isElectron) {
        const dx = e.screenX - origin.lastScreenX;
        const dy = e.screenY - origin.lastScreenY;
        if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
          origin.lastScreenX = e.screenX;
          origin.lastScreenY = e.screenY;
          void desktopBridge.moveWindowBy(dx, dy);
        }
        return;
      }

      const rect = el.getBoundingClientRect();
      const next = clampFloatingPosition(
        origin.startX + (e.clientX - origin.pointerX),
        origin.startY + (e.clientY - origin.pointerY),
        rect.width,
        rect.height,
        window.innerWidth,
        window.innerHeight
      );
      setPosition(next);
    };
    const onPointerUp = () => {
      setIsDragging(false);
      dragOriginRef.current = null;
      if (desktopBridge.isElectron && !isPointerInsideRef.current) {
        void desktopBridge.setIgnoreMouseEvents(true);
      }
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [desktopBridge, isDragging]);

  const handleDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Ignore clicks on buttons inside the drag header
    if ((e.target as HTMLElement).closest('button')) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragOriginRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      lastScreenX: e.screenX,
      lastScreenY: e.screenY,
      startX: position ? position.x : rect.left,
      startY: position ? position.y : rect.top,
    };
    if (desktopBridge.isElectron) {
      void desktopBridge.setIgnoreMouseEvents(false);
    } else {
      setPosition({ x: rect.left, y: rect.top });
    }
    setIsDragging(true);
  };

  const handleMouseEnter = () => {
    isPointerInsideRef.current = true;
    void desktopBridge.setIgnoreMouseEvents(false);
  };

  const handleMouseLeave = () => {
    isPointerInsideRef.current = false;
    if (!isDragging) {
      void desktopBridge.setIgnoreMouseEvents(true);
    }
  };

  const renderVolumeIcon = () => {
    if (isMuted || effectiveVolume === 0) return <VolumeX className="h-4 w-4" />;
    if (effectiveVolume < 45) return <Volume1 className="h-4 w-4" />;
    return <Volume2 className="h-4 w-4" />;
  };

  return (
    <section
      ref={cardRef}
      aria-label="Compact Mini Player"
      data-testid="mini-player-card"
      data-always-on-top={alwaysOnTop ? 'true' : 'false'}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={
        !desktopBridge.isElectron && position
          ? {
              position: 'fixed',
              left: `${position.x}px`,
              top: `${position.y}px`,
              zIndex: alwaysOnTop ? 50 : 25,
            }
          : {
              zIndex: alwaysOnTop ? 50 : 25,
            }
      }
      className={`mmd-glass w-[360px] max-w-[calc(100vw-24px)] rounded-[26px] border border-white/16 bg-[#0a1019]/82 p-4 shadow-[0_32px_90px_rgba(0,0,0,0.72)] transition-shadow ${
        isDragging ? 'cursor-grabbing shadow-[0_40px_110px_rgba(0,0,0,0.85)]' : ''
      } ${alwaysOnTop ? 'ring-1 ring-white/20' : ''}`}
    >
      {/* Draggable Top Bar */}
      <div
        onPointerDown={handleDragStart}
        onDoubleClick={() => {
          if (!desktopBridge.isElectron) setPosition(null);
        }}
        title="Drag to reposition"
        className="mb-3 flex cursor-grab items-center justify-between gap-2 select-none active:cursor-grabbing"
      >
        <div className="flex items-center gap-1.5 text-white/45">
          <GripHorizontal className="h-4 w-4" />
          <span className="text-[10px] font-semibold tracking-[0.14em] uppercase">
            Mini Player
          </span>
          {alwaysOnTop && (
            <span
              className="ml-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase"
              style={{
                backgroundColor: `${accentColor}22`,
                color: accentColor,
              }}
            >
              Pinned
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleAlwaysOnTop}
            aria-label={
              alwaysOnTop ? 'Unpin Always on Top' : 'Pin Always on Top'
            }
            aria-pressed={alwaysOnTop}
            title="Always on Top"
            className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-white/70 ${
              alwaysOnTop
                ? 'bg-white/15 text-white'
                : 'text-white/55 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Pin
              className="h-3.5 w-3.5"
              style={{ color: alwaysOnTop ? accentColor : undefined }}
            />
          </button>

          <button
            type="button"
            onClick={onSwitchToIsland}
            aria-label="Switch to Mini Island"
            title="Switch to Floating Mini Island"
            className="flex h-7 w-7 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
          >
            <Sparkles className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onExpand}
            aria-label="Expand to Full"
            title="Expand to Full App"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/12 bg-white/[0.08] text-white/85 transition-colors hover:bg-white/[0.16] hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {!track ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-6 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/12 bg-black/35">
            <Music2 className="h-5 w-5" style={{ color: accentColor }} />
          </div>
          <p className="mt-3 text-sm font-bold text-white">No Track Loaded</p>
          <p className="mt-1 text-xs text-white/55">
            Select a folder or local audio files to begin streaming
          </p>
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onExpand();
                onOpenImport();
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-[#061214]"
              style={{ backgroundColor: accentColor }}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Select Music</span>
            </button>
            <button
              type="button"
              onClick={onExpand}
              className="rounded-full border border-white/12 bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/15"
            >
              Full App
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Compact Artwork + Track Info + Like */}
          <div className="flex items-center gap-3.5">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl shadow-md ring-1 ring-white/15">
              <AlbumArtwork track={track} showTypography={false} />
            </div>

            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[16px] font-bold tracking-tight text-white">
                {track.title}
              </h1>
              <p className="mt-0.5 truncate text-xs font-medium text-white/60">
                {track.artist}
              </p>
            </div>

            <button
              type="button"
              onClick={onToggleLike}
              aria-label={
                isLiked ? `Unlike ${track.title}` : `Like ${track.title}`
              }
              aria-pressed={isLiked}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] transition-colors hover:bg-white/[0.14] focus-visible:outline-2 focus-visible:outline-white/70"
            >
              <Heart
                className="h-3.5 w-3.5"
                style={{
                  color: isLiked ? accentColor : 'rgba(255,255,255,0.75)',
                  fill: isLiked ? accentColor : 'transparent',
                }}
              />
            </button>
          </div>

          {/* Interactive Thin Progress Slider */}
          <div className="mt-4">
            <div className="group relative flex h-4 items-center">
              <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${progressPercent}%`,
                    background: `linear-gradient(90deg, ${secondaryColor} 0%, ${accentColor} 100%)`,
                  }}
                />
              </div>
              <div
                className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 transition-opacity group-hover:opacity-100"
                style={{
                  left: `${progressPercent}%`,
                  backgroundColor: accentColor,
                }}
              />
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.floor(track.duration))}
                step={1}
                value={Math.min(
                  Math.max(1, Math.floor(track.duration)),
                  Math.floor(currentTime)
                )}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Mini player progress"
                className="pulse-slider absolute inset-0 h-full w-full"
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-medium tabular-nums text-white/50">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(track.duration)}</span>
            </div>
          </div>

          {/* Compact Transport Controls + Volume Toggle */}
          <div className="mt-2.5 flex items-center justify-between">
            {/* Compact volume toggle & expandable mini slider */}
            <div className="relative flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowVolumeSlider((prev) => !prev)}
                onDoubleClick={onToggleMute}
                aria-label="Toggle compact volume"
                aria-expanded={showVolumeSlider}
                className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-white/70 ${
                  showVolumeSlider
                    ? 'bg-white/15 text-white'
                    : 'text-white/65 hover:bg-white/10 hover:text-white'
                }`}
              >
                {renderVolumeIcon()}
              </button>

              {showVolumeSlider && (
                <div className="flex items-center gap-1.5 rounded-full border border-white/12 bg-black/50 px-2.5 py-1.5">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                    className="text-[10px] font-semibold text-white/70 hover:text-white"
                  >
                    {isMuted ? 'Off' : `${effectiveVolume}%`}
                  </button>
                  <div className="relative flex h-3 w-16 items-center">
                    <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${volumePercent}%`,
                          backgroundColor: accentColor,
                        }}
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={effectiveVolume}
                      onChange={(e) => onVolumeChange(Number(e.target.value))}
                      aria-label="Mini player volume"
                      className="pulse-slider absolute inset-0 h-full w-full"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Prev / Play-Pause / Next */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous track"
                className="flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#070b10] shadow-[0_0_24px_rgba(255,255,255,0.28)] transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 translate-x-[1px] fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={onNext}
                aria-label="Next track"
                className="flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>
            </div>

            {/* Right quick Expand button */}
            <button
              type="button"
              onClick={onExpand}
              className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] font-semibold text-white/75 transition-colors hover:bg-white/15 hover:text-white"
            >
              Full
            </button>
          </div>
        </>
      )}
    </section>
  );
}
