import { memo } from 'react';
import { DEFAULT_ACCENT_PALETTE } from '../data/tracks';
import { AmbientAnimationSpeed, Track } from '../types/player';
import { AlbumArtwork } from './AlbumArtwork';

interface AmbientBackgroundProps {
  currentTrack: Track | null;
  ambientIntensity: number; // 0..100, default 75
  ambientSpeed: AmbientAnimationSpeed;
  liveAmbient: boolean;
  isLiveBackground?: boolean;
  isFullscreen?: boolean;
  customBackgroundEnabled?: boolean;
  customBackgroundColor?: string;
}

export const AmbientBackground = memo(function AmbientBackground({
  currentTrack,
  ambientIntensity,
  ambientSpeed,
  liveAmbient,
  isLiveBackground,
  isFullscreen = false,
  customBackgroundEnabled = false,
  customBackgroundColor = '#090d16',
}: AmbientBackgroundProps) {
  const palette = currentTrack?.palette ?? DEFAULT_ACCENT_PALETTE;
  const normalizedIntensity = Math.max(0, Math.min(100, ambientIntensity)) / 100;
  const activeLiveFlag =
    typeof isLiveBackground === 'boolean' ? isLiveBackground : liveAmbient;
  const isLiveRunning =
    !customBackgroundEnabled && activeLiveFlag && ambientSpeed !== 'static';
  const speedScale = ambientSpeed === 'slow' ? 1.5 : 1;

  const dur1 = Math.round(11 * speedScale);
  const dur2 = Math.round(14 * speedScale);
  const dur3 = Math.round(16 * speedScale);
  const dur4 = Math.round(13 * speedScale);

  // Scale layer opacity cleanly around 0.45..0.65 at default intensity (75%)
  const intensityMultiplier = Math.max(0.25, normalizedIntensity / 0.75);
  const layer1Opacity = Math.min(0.75, 0.62 * intensityMultiplier);
  const layer2Opacity = Math.min(0.75, 0.58 * intensityMultiplier);
  const layer3Opacity = Math.min(0.72, 0.52 * intensityMultiplier);
  const layer4Opacity = Math.min(0.68, 0.48 * intensityMultiplier);

  const artworkOpacity = isFullscreen
    ? Math.min(1, normalizedIntensity * 0.92)
    : Math.min(0.85, normalizedIntensity * 0.78);

  const baseColor = customBackgroundEnabled ? customBackgroundColor : palette.base;

  return (
    <div
      data-testid="ambient-background"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-colors duration-700"
      style={{ backgroundColor: baseColor }}
      data-ambient-intensity={ambientIntensity}
      data-ambient-speed={ambientSpeed}
      data-live-ambient={isLiveRunning ? 'true' : 'false'}
      data-custom-bg={customBackgroundEnabled ? 'true' : 'false'}
      data-custom-bg-color={customBackgroundEnabled ? customBackgroundColor : ''}
      aria-hidden="true"
    >
      {/* Live Adaptive Cover Layers (smoothly fade out when Custom Background is enabled) */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          customBackgroundEnabled ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {/* 1. Base dark blurred artwork layer (only when a track is loaded) */}
        {currentTrack && (
          <div
            key={`${currentTrack.id}-${currentTrack.customCoverUrl ?? currentTrack.artworkVariant}`}
            className="absolute -inset-12 transition-opacity duration-700"
            style={{ opacity: artworkOpacity }}
          >
            <div
              className={`h-full w-full blur-3xl transition-transform duration-700 ${
                isFullscreen
                  ? 'scale-125 brightness-[0.68] saturate-[1.4]'
                  : 'scale-115 brightness-[0.6] saturate-[1.35]'
              }`}
            >
              <AlbumArtwork
                track={currentTrack}
                showTypography={false}
                simplified
              />
            </div>
          </div>
        )}

        {/* 2. 4 large heavily blurred artwork-reactive color layers ABOVE base artwork & BELOW light scrim */}
        <div
          data-ambient-layer="a"
          className="absolute -top-[12%] -left-[8%] h-[72vh] w-[64vw] rounded-full blur-[110px] mix-blend-screen transition-[background,opacity] duration-700 will-change-transform"
          style={{
            opacity: layer1Opacity,
            background: `radial-gradient(circle at 38% 38%, ${palette.accent} 0%, ${palette.secondary} 52%, transparent 78%)`,
            animation: `ambientFloat1 ${dur1}s ease-in-out infinite alternate`,
            animationPlayState: isLiveRunning ? 'running' : 'paused',
          }}
        />
        <div
          data-ambient-layer="b"
          className="absolute top-[4%] -right-[10%] h-[76vh] w-[62vw] rounded-full blur-[120px] mix-blend-screen transition-[background,opacity] duration-700 will-change-transform"
          style={{
            opacity: layer2Opacity,
            background: `radial-gradient(circle at 60% 42%, ${palette.tertiary} 0%, ${palette.secondary} 50%, transparent 78%)`,
            animation: `ambientFloat2 ${dur2}s ease-in-out infinite alternate`,
            animationPlayState: isLiveRunning ? 'running' : 'paused',
          }}
        />
        <div
          data-ambient-layer="c"
          className="absolute -bottom-[14%] left-[14%] h-[70vh] w-[64vw] rounded-full blur-[110px] mix-blend-screen transition-[background,opacity] duration-700 will-change-transform"
          style={{
            opacity: layer3Opacity,
            background: `radial-gradient(circle at 48% 58%, ${palette.secondary} 0%, ${palette.accent} 48%, transparent 76%)`,
            animation: `ambientFloat3 ${dur3}s ease-in-out infinite alternate`,
            animationPlayState: isLiveRunning ? 'running' : 'paused',
          }}
        />
        <div
          data-ambient-layer="d"
          className="absolute top-[18%] left-[22%] h-[58vh] w-[54vw] rounded-full blur-[100px] mix-blend-screen transition-[background,opacity] duration-700 will-change-transform"
          style={{
            opacity: layer4Opacity,
            background: `radial-gradient(circle at 50% 50%, ${palette.accent} 0%, ${palette.tertiary} 54%, transparent 76%)`,
            animation: `ambientFloat2 ${dur4}s ease-in-out infinite alternate-reverse`,
            animationPlayState: isLiveRunning ? 'running' : 'paused',
          }}
        />

        {/* 3. Lighter readability scrim (bg-black/30 max so moving color layers remain clearly visible) */}
        <div
          className={`absolute inset-0 transition-opacity duration-700 ${
            isFullscreen ? 'bg-black/20' : 'bg-black/30'
          }`}
        />
      </div>

      {/* Custom Solid Background Subtle Atmospheric Depth Vignette */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ${
          customBackgroundEnabled ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 28%, rgba(255, 255, 255, 0.055) 0%, rgba(255, 255, 255, 0.015) 38%, rgba(0, 0, 0, 0.48) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(0, 0, 0, 0.14) 0%, rgba(0, 0, 0, 0.04) 45%, rgba(0, 0, 0, 0.36) 100%)',
          }}
        />
      </div>
    </div>
  );
});
