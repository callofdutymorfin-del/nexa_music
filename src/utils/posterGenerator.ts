export type PosterVisualStyle = 'waveform' | 'orbital' | 'prism';

export interface PosterTheme {
  id: string;
  label: string;
  style: PosterVisualStyle;
  bgTop: string;
  bgBottom: string;
  glowA: string;
  glowB: string;
  glowC: string;
  accent: string;
  secondary: string;
}

export const POSTER_THEMES: readonly PosterTheme[] = [
  {
    id: 'emerald-aurora',
    label: 'Emerald Aurora',
    style: 'waveform',
    bgTop: '#07171d',
    bgBottom: '#04070d',
    glowA: 'rgba(52, 211, 125, 0.56)',
    glowB: 'rgba(56, 189, 248, 0.42)',
    glowC: 'rgba(139, 92, 246, 0.28)',
    accent: '#34d37d',
    secondary: '#38bdf8',
  },
  {
    id: 'cobalt-orbital',
    label: 'Cobalt Orbital',
    style: 'orbital',
    bgTop: '#071124',
    bgBottom: '#050712',
    glowA: 'rgba(56, 189, 248, 0.56)',
    glowB: 'rgba(99, 102, 241, 0.46)',
    glowC: 'rgba(45, 212, 191, 0.30)',
    accent: '#38bdf8',
    secondary: '#818cf8',
  },
  {
    id: 'velvet-prism',
    label: 'Velvet Prism',
    style: 'prism',
    bgTop: '#1a0924',
    bgBottom: '#070610',
    glowA: 'rgba(232, 121, 249, 0.54)',
    glowB: 'rgba(251, 113, 133, 0.42)',
    glowC: 'rgba(99, 102, 241, 0.34)',
    accent: '#e879f9',
    secondary: '#fb7185',
  },
  {
    id: 'solaris-wave',
    label: 'Solaris Wave',
    style: 'waveform',
    bgTop: '#1c0c09',
    bgBottom: '#090609',
    glowA: 'rgba(251, 146, 60, 0.54)',
    glowB: 'rgba(244, 63, 94, 0.40)',
    glowC: 'rgba(250, 204, 21, 0.28)',
    accent: '#fb923c',
    secondary: '#facc15',
  },
  {
    id: 'kyoto-orbit',
    label: 'Kyoto Orbit',
    style: 'orbital',
    bgTop: '#071918',
    bgBottom: '#05080f',
    glowA: 'rgba(45, 212, 191, 0.52)',
    glowB: 'rgba(244, 63, 94, 0.36)',
    glowC: 'rgba(56, 189, 248, 0.30)',
    accent: '#2dd4bf',
    secondary: '#fb7185',
  },
  {
    id: 'obsidian-prism',
    label: 'Obsidian Prism',
    style: 'prism',
    bgTop: '#0f0c24',
    bgBottom: '#06070d',
    glowA: 'rgba(167, 139, 250, 0.54)',
    glowB: 'rgba(56, 189, 248, 0.42)',
    glowC: 'rgba(52, 211, 125, 0.26)',
    accent: '#a78bfa',
    secondary: '#38bdf8',
  },
] as const;

export function hashStringSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

export function getPosterTheme(index: number): PosterTheme {
  const len = POSTER_THEMES.length;
  const normalized = ((Math.trunc(index) % len) + len) % len;
  return POSTER_THEMES[normalized];
}

export function nextPosterThemeIndex(
  currentIndex: number | undefined,
  seedText: string
): number {
  if (typeof currentIndex === 'number' && Number.isFinite(currentIndex)) {
    return (Math.trunc(currentIndex) + 1) % POSTER_THEMES.length;
  }
  return hashStringSeed(seedText) % POSTER_THEMES.length;
}

export function wrapPosterLines(
  text: string,
  maxCharsPerLine = 18,
  maxLines = 2
): string[] {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return ['Untitled Track'];

  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else if (!current) {
      lines.push(word.slice(0, maxCharsPerLine - 1) + '…');
      if (lines.length >= maxLines) return lines;
    } else {
      lines.push(current);
      if (lines.length >= maxLines) {
        const last = lines[maxLines - 1];
        if (!last.endsWith('…')) {
          lines[maxLines - 1] =
            last.length >= maxCharsPerLine
              ? `${last.slice(0, maxCharsPerLine - 1)}…`
              : `${last}…`;
        }
        return lines;
      }
      current = word;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  return lines.slice(0, maxLines);
}

export interface GeneratePosterInput {
  title: string;
  artist: string;
  album?: string;
  themeIndex?: number;
}

export interface GeneratedPosterResult {
  dataUrl: string;
  themeIndex: number;
  theme: PosterTheme;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawStyleMotif(
  ctx: CanvasRenderingContext2D,
  theme: PosterTheme,
  seed: number
) {
  const cx = 256;
  const cy = 224;

  if (theme.style === 'waveform') {
    // Stylized symmetric vertical glass audio waveform bars
    const barCount = 21;
    const totalWidth = 336;
    const gap = 8;
    const barW = (totalWidth - gap * (barCount - 1)) / barCount;
    const startX = cx - totalWidth / 2;

    const grad = ctx.createLinearGradient(startX, cy - 90, startX + totalWidth, cy + 90);
    grad.addColorStop(0, theme.secondary);
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(1, theme.accent);

    ctx.save();
    ctx.shadowColor = theme.accent;
    ctx.shadowBlur = 18;
    ctx.fillStyle = grad;

    for (let i = 0; i < barCount; i++) {
      const distFromCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
      const pseudo = Math.sin((seed % 97) * 0.37 + i * 1.15) * 0.5 + 0.5;
      const envelope = Math.pow(1 - distFromCenter * 0.82, 1.35);
      const barH = Math.max(18, Math.round((34 + pseudo * 114) * envelope));
      const x = startX + i * (barW + gap);
      const y = cy - barH / 2;

      ctx.globalAlpha = 0.45 + envelope * 0.5;
      drawRoundedRectPath(ctx, x, y, barW, barH, barW / 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (theme.style === 'orbital') {
    // Concentric translucent vinyl / acoustic rings with radiant focal core
    ctx.save();
    for (let ring = 0; ring < 4; ring++) {
      const radius = 56 + ring * 26;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle =
        ring % 2 === 0 ? 'rgba(255,255,255,0.22)' : `${theme.accent}77`;
      ctx.lineWidth = ring === 0 ? 2.5 : 1.5;
      ctx.stroke();

      // Accent arc segment
      const startAngle = ((seed % 360) * Math.PI) / 180 + ring * 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAngle, startAngle + Math.PI * 0.55);
      ctx.strokeStyle = ring % 2 === 0 ? theme.accent : theme.secondary;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // Center glowing core
    const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 44);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.35, theme.accent);
    coreGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // 'prism': Overlapping translucent geometric diamonds & light refraction beams
  ctx.save();
  ctx.translate(cx, cy);
  const baseRot = ((seed % 18) - 9) * (Math.PI / 180);
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate(baseRot + (i - 1) * 0.26);
    const size = 128 - i * 24;
    const grad = ctx.createLinearGradient(-size, -size, size, size);
    grad.addColorStop(0, i === 0 ? `${theme.accent}55` : `${theme.secondary}44`);
    grad.addColorStop(1, 'rgba(255,255,255,0.06)');
    ctx.fillStyle = grad;
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 1.6;
    drawRoundedRectPath(ctx, -size / 2, -size / 2, size, size, 24);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Generates a high-resolution 512x512 dark glassmorphic album poster PNG Data URL
 * using an offscreen HTML5 Canvas for tracks without embedded artwork.
 */
export function generateTrackPosterDataUrl({
  title,
  artist,
  album,
  themeIndex,
}: GeneratePosterInput): GeneratedPosterResult {
  const seedText = `${title}|${artist}|${album ?? ''}`;
  const seed = hashStringSeed(seedText);
  const resolvedIndex =
    typeof themeIndex === 'number' && Number.isFinite(themeIndex)
      ? ((Math.trunc(themeIndex) % POSTER_THEMES.length) + POSTER_THEMES.length) %
        POSTER_THEMES.length
      : seed % POSTER_THEMES.length;
  const theme = getPosterTheme(resolvedIndex);

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable for poster generation.');
  }

  // 1. Deep dark obsidian gradient backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, size, size);
  bgGrad.addColorStop(0, theme.bgTop);
  bgGrad.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // 2. Three overlapping radial ambient glows
  const drawGlow = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  };

  drawGlow(135, 130, 260, theme.glowA);
  drawGlow(395, 165, 250, theme.glowB);
  drawGlow(260, 420, 260, theme.glowC);

  // 3. Subtle dark glass inner frame
  drawRoundedRectPath(ctx, 26, 26, size - 52, size - 52, 34);
  const frameGrad = ctx.createLinearGradient(26, 26, size - 26, size - 26);
  frameGrad.addColorStop(0, 'rgba(255, 255, 255, 0.11)');
  frameGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.03)');
  frameGrad.addColorStop(1, 'rgba(4, 8, 15, 0.34)');
  ctx.fillStyle = frameGrad;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.stroke();

  // 4. Minimal top studio header
  ctx.save();
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(58, 60, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '600 12px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('NEXA MUSIC', 72, 60);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.fillText(theme.label.toUpperCase(), size - 52, 60);
  ctx.restore();

  // 5. Stylized geometric / waveform centerpiece
  drawStyleMotif(ctx, theme, seed);

  // 6. Bottom glass typography scrim for crisp readability
  const bottomScrim = ctx.createLinearGradient(0, 310, 0, size - 26);
  bottomScrim.addColorStop(0, 'rgba(5, 9, 16, 0)');
  bottomScrim.addColorStop(0.55, 'rgba(5, 9, 16, 0.58)');
  bottomScrim.addColorStop(1, 'rgba(5, 9, 16, 0.88)');
  ctx.save();
  drawRoundedRectPath(ctx, 26, 26, size - 52, size - 52, 34);
  ctx.clip();
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(26, 310, size - 52, size - 336);
  ctx.restore();

  // 7. Track title & artist typography
  const titleLines = wrapPosterLines(title, 19, 2);
  const baseTitleY = titleLines.length > 1 ? 392 : 412;

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 32px "Inter", "Segoe UI", system-ui, sans-serif';
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, 54, baseTitleY + idx * 38, size - 108);
  });

  const subtitleText = (artist || 'Unknown Artist').trim();
  ctx.font = '500 18px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillText(subtitleText, 54, 460, size - 108);
  ctx.restore();

  return {
    dataUrl: canvas.toDataURL('image/png'),
    themeIndex: resolvedIndex,
    theme,
  };
}
