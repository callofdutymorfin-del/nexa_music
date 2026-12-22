import { useEffect } from 'react';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  EQ_FREQUENCY_LABELS,
  EQ_MAX_DB,
  EQ_MIN_DB,
  TEN_BAND_EQ_PRESETS,
} from '../audio/eqPresets';
import { TenBandGains } from '../types/player';

interface EqualizerPanelProps {
  isOpen: boolean;
  accentColor: string;
  secondaryColor: string;
  eqEnabled: boolean;
  activePresetId: string;
  bands: TenBandGains;
  onToggleEnabled: () => void;
  onSelectPreset: (presetId: string) => void;
  onChangeBand: (index: number, db: number) => void;
  onReset: () => void;
  onClose: () => void;
}

export function EqualizerPanel({
  isOpen,
  accentColor,
  secondaryColor,
  eqEnabled,
  activePresetId,
  bands,
  onToggleEnabled,
  onSelectPreset,
  onChangeBand,
  onReset,
  onClose,
}: EqualizerPanelProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Build smooth SVG frequency response curve across the 10 bands
  const svgWidth = 560;
  const svgHeight = 72;
  const points = bands.map((db, idx) => {
    const x = 18 + (idx / (bands.length - 1)) * (svgWidth - 36);
    const normalized = (db - EQ_MIN_DB) / (EQ_MAX_DB - EQ_MIN_DB); // 0..1
    const y = svgHeight - 10 - normalized * (svgHeight - 20);
    return { x, y };
  });

  const curvePath = points.reduce((acc, pt, idx) => {
    if (idx === 0) return `M ${pt.x} ${pt.y}`;
    const prev = points[idx - 1];
    const cx = (prev.x + pt.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
  }, '');

  const areaPath = `${curvePath} L ${points[points.length - 1].x} ${svgHeight} L ${points[0].x} ${svgHeight} Z`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="10-Band Equalizer"
        data-testid="equalizer-panel"
        className="w-full max-w-[700px] rounded-3xl border border-white/16 bg-[#0b111c]/90 p-5 shadow-[0_32px_90px_rgba(0,0,0,0.78)] backdrop-blur-2xl sm:p-7"
        style={{
          backgroundImage:
            'linear-gradient(140deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.01) 48%, rgba(4, 8, 15, 0.25) 100%)',
        }}
      >
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06]"
              style={{ color: eqEnabled ? accentColor : 'rgba(255,255,255,0.45)' }}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold tracking-tight text-white">
                10-Band Equalizer
              </h2>
              <p className="text-xs text-white/55">
                {eqEnabled ? 'Active' : 'Bypassed'} ·{' '}
                {TEN_BAND_EQ_PRESETS.find((p) => p.id === activePresetId)?.name ??
                  'Custom'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Enable / Bypass Switch */}
            <button
              type="button"
              role="switch"
              aria-checked={eqEnabled}
              aria-label="Toggle Equalizer"
              onClick={onToggleEnabled}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-white/70"
            >
              <span
                className="relative inline-flex h-4 w-7 items-center rounded-full transition-colors duration-200"
                style={{
                  backgroundColor: eqEnabled
                    ? accentColor
                    : 'rgba(255, 255, 255, 0.2)',
                }}
              >
                <span
                  className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform duration-200 ${
                    eqEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
              <span>{eqEnabled ? 'On' : 'Bypass'}</span>
            </button>

            {/* Reset to Flat */}
            <button
              type="button"
              onClick={onReset}
              aria-label="Reset Equalizer"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/80 transition-colors hover:bg-white/[0.14] hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>

            {/* Close */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Equalizer"
              className="flex h-8 w-8 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Preset Selector Bar */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {TEN_BAND_EQ_PRESETS.map((preset) => {
            const isSelected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                aria-pressed={isSelected}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-white/70 whitespace-nowrap ${
                  isSelected
                    ? 'text-[#061214] shadow-sm'
                    : 'border border-white/10 bg-white/[0.05] text-white/75 hover:bg-white/[0.12] hover:text-white'
                }`}
                style={{
                  backgroundColor: isSelected ? accentColor : undefined,
                }}
              >
                {preset.name}
              </button>
            );
          })}
        </div>

        {/* Live Frequency Response Curve Preview */}
        <div
          className={`mt-4 overflow-hidden rounded-2xl border border-white/10 bg-black/30 px-2 pt-2 transition-opacity duration-300 ${
            eqEnabled ? 'opacity-100' : 'opacity-40'
          }`}
          aria-hidden="true"
        >
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="h-16 w-full"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="eq-curve-stroke" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={secondaryColor} />
                <stop offset="100%" stopColor={accentColor} />
              </linearGradient>
              <linearGradient id="eq-curve-fill" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={accentColor} stopOpacity="0.32" />
                <stop offset="100%" stopColor={accentColor} stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* 0dB reference hairline */}
            <line
              x1="0"
              y1={svgHeight / 2}
              x2={svgWidth}
              y2={svgHeight / 2}
              stroke="rgba(255,255,255,0.12)"
              strokeDasharray="4 4"
              strokeWidth="1"
            />
            <path d={areaPath} fill="url(#eq-curve-fill)" />
            <path
              d={curvePath}
              fill="none"
              stroke="url(#eq-curve-stroke)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {points.map((pt, i) => (
              <circle
                key={EQ_FREQUENCY_LABELS[i]}
                cx={pt.x}
                cy={pt.y}
                r="3.2"
                fill={accentColor}
              />
            ))}
          </svg>
        </div>

        {/* 10 Vertical Frequency Sliders */}
        <div
          className={`mt-5 overflow-x-auto pb-1 transition-opacity duration-300 ${
            eqEnabled ? 'opacity-100' : 'opacity-45'
          }`}
        >
          <div className="grid min-w-[540px] grid-cols-10 gap-2">
            {bands.map((db, idx) => {
              const label = EQ_FREQUENCY_LABELS[idx];
              const fillPct = ((db - EQ_MIN_DB) / (EQ_MAX_DB - EQ_MIN_DB)) * 100;
              return (
                <div
                  key={label}
                  className="flex flex-col items-center gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-1 py-3"
                >
                  <span
                    className="text-[11px] font-semibold tabular-nums"
                    style={{
                      color:
                        db === 0
                          ? 'rgba(255,255,255,0.55)'
                          : accentColor,
                    }}
                  >
                    {db > 0 ? `+${db}` : db}
                  </span>

                  <div className="relative flex h-32 w-6 items-center justify-center">
                    {/* Visual rail */}
                    <div className="relative h-full w-1.5 overflow-hidden rounded-full bg-white/14">
                      <div
                        className="absolute right-0 bottom-0 left-0 rounded-full"
                        style={{
                          height: `${fillPct}%`,
                          background: `linear-gradient(180deg, ${accentColor} 0%, ${secondaryColor} 100%)`,
                        }}
                      />
                    </div>

                    {/* Visual glowing thumb */}
                    <div
                      className="pointer-events-none absolute left-1/2 h-3.5 w-3.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.75)]"
                      style={{ bottom: `${fillPct}%` }}
                      aria-hidden="true"
                    />

                    {/* Accessible vertical range input */}
                    <input
                      type="range"
                      min={EQ_MIN_DB}
                      max={EQ_MAX_DB}
                      step={0.5}
                      value={db}
                      disabled={!eqEnabled}
                      onChange={(e) => onChangeBand(idx, Number(e.target.value))}
                      aria-label={`${label} equalizer band`}
                      aria-valuetext={`${db > 0 ? '+' : ''}${db} dB`}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [writing-mode:vertical-lr] [direction:rtl] disabled:cursor-not-allowed"
                    />
                  </div>

                  <span className="text-[11px] font-medium text-white/65">
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
