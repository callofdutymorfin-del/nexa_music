import { useId } from 'react';

interface NexaLogoProps {
  size?: number;
  className?: string;
}

/**
 * Unified NEXA MUSIC Brand Icon:
 * Minimalist obsidian dark-glass squircle containing a sharp geometric "N"
 * fused with subtle sound-wave bars in a glowing emerald-to-cyan gradient (#30e88d -> #38bdf8).
 * Matches scripts/generate-icon.mjs (build/icon.ico & build/icon.png) and index.html favicon.
 */
export function NexaLogo({ size = 40, className = '' }: NexaLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `nexa-bg-${uid}`;
  const glowId = `nexa-glow-${uid}`;
  const gradId = `nexa-grad-${uid}`;
  const rimId = `nexa-rim-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      data-testid="nexa-logo"
      className={`shrink-0 select-none ${className}`}
      style={{
        filter: 'drop-shadow(0 6px 16px rgba(0, 0, 0, 0.52))',
      }}
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#131c2e" />
          <stop offset="52%" stopColor="#090e19" />
          <stop offset="100%" stopColor="#04070d" />
        </linearGradient>

        <radialGradient id={glowId} cx="32%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#30e88d" stopOpacity="0.22" />
          <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.10" />
          <stop offset="100%" stopColor="#050810" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={gradId} x1="16" y1="16" x2="52" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#30e88d" />
          <stop offset="58%" stopColor="#26d9b8" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>

        <linearGradient id={rimId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="45%" stopColor="#38bdf8" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#30e88d" stopOpacity="0.18" />
        </linearGradient>
      </defs>

      {/* Obsidian dark-glass squircle base */}
      <rect x="2.5" y="2.5" width="59" height="59" rx="15.5" fill={`url(#${bgId})`} />
      <rect x="2.5" y="2.5" width="59" height="59" rx="15.5" fill={`url(#${glowId})`} />

      {/* Subtle frosted rim highlight */}
      <rect
        x="2.5"
        y="2.5"
        width="59"
        height="59"
        rx="15.5"
        stroke={`url(#${rimId})`}
        strokeWidth="1.5"
      />

      {/* Soft inner luminous aura behind the geometric N + sound-wave mark */}
      <path
        d="M17.5 45.5V18.5L37.5 45.5V18.5"
        stroke={`url(#${gradId})`}
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity="0.22"
      />

      {/* Sharp modern geometric "N" */}
      <path
        d="M17.5 45.5V18.5L37.5 45.5V18.5"
        stroke={`url(#${gradId})`}
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Fused subtle acoustic sound-wave bars on the right */}
      <line
        x1="45"
        y1="24"
        x2="45"
        y2="40"
        stroke={`url(#${gradId})`}
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      <line
        x1="51.5"
        y1="28.5"
        x2="51.5"
        y2="35.5"
        stroke={`url(#${gradId})`}
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeOpacity="0.9"
      />
    </svg>
  );
}
