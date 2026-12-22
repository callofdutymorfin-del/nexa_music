import { useEffect, useRef } from 'react';

interface EqualizerIconProps {
  isPlaying: boolean;
  accentColor: string;
  /** Optional getter returning 4 live normalized (0..1) AnalyserNode frequency levels */
  getFrequencyLevels?: () => [number, number, number, number];
}

const REST_LEVELS: [number, number, number, number] = [0.35, 0.58, 0.45, 0.3];

export function EqualizerIcon({
  isPlaying,
  accentColor,
  getFrequencyLevels,
}: EqualizerIconProps) {
  const barRefs = useRef<Array<HTMLSpanElement | null>>([null, null, null, null]);

  useEffect(() => {
    const setBars = (levels: [number, number, number, number]) => {
      for (let i = 0; i < 4; i++) {
        const el = barRefs.current[i];
        if (el) {
          const clamped = Math.max(0.18, Math.min(1, levels[i]));
          el.style.transform = `scaleY(${clamped.toFixed(3)})`;
        }
      }
    };

    if (!isPlaying) {
      setBars(REST_LEVELS);
      return;
    }

    if (!getFrequencyLevels) {
      return;
    }

    let rafId = 0;
    const tick = () => {
      const levels = getFrequencyLevels();
      setBars(levels);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, getFrequencyLevels]);

  const useCssFallback = isPlaying && !getFrequencyLevels;

  return (
    <span
      className="inline-flex h-4 items-end gap-[2.5px]"
      aria-hidden="true"
    >
      {[0, 1, 2, 3].map((idx) => (
        <span
          key={idx}
          ref={(el) => {
            barRefs.current[idx] = el;
          }}
          className={`h-4 w-[3px] origin-bottom rounded-full transition-colors duration-500 ${
            useCssFallback ? `eq-bar-${idx + 1}` : ''
          } ${isPlaying ? 'opacity-100' : 'opacity-60'}`}
          style={{
            backgroundColor: accentColor,
            transform: useCssFallback
              ? undefined
              : `scaleY(${REST_LEVELS[idx]})`,
          }}
        />
      ))}
    </span>
  );
}
