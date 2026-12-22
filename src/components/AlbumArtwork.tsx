import { memo, useId } from 'react';
import { Track } from '../types/player';

interface AlbumArtworkProps {
  track: Track;
  showTypography?: boolean;
  simplified?: boolean;
  className?: string;
}

export const AlbumArtwork = memo(function AlbumArtwork({
  track,
  showTypography = true,
  simplified = false,
  className = '',
}: AlbumArtworkProps) {
  const rawId = useId();
  const uid = rawId.replace(/:/g, '');
  const blurAttr = (suffix: string) =>
    simplified ? undefined : `url(#${uid}-${suffix})`;

  // Render embedded cover art or user-uploaded custom cover art when present
  if (track.customCoverUrl) {
    return (
      <img
        src={track.customCoverUrl}
        alt={`${track.title} by ${track.artist} album cover`}
        referrerPolicy="no-referrer"
        className={`block h-full w-full object-cover select-none ${className}`}
      />
    );
  }

  const renderArtworkLayers = () => {
    switch (track.artworkVariant) {
      case 'midnight-echoes':
        return (
          <>
            <defs>
              <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#0a2b34" />
                <stop offset="48%" stopColor="#0b1a28" />
                <stop offset="100%" stopColor="#090c1a" />
              </linearGradient>
              <radialGradient id={`${uid}-teal`} cx="18%" cy="42%" r="65%">
                <stop offset="0%" stopColor="#46e5c5" stopOpacity="0.88" />
                <stop offset="45%" stopColor="#14919b" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#08202c" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${uid}-violet`} cx="62%" cy="48%" r="52%">
                <stop offset="0%" stopColor="#a855f7" stopOpacity="0.62" />
                <stop offset="50%" stopColor="#4338ca" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#090d1e" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${uid}-warm`} cx="86%" cy="22%" r="48%">
                <stop offset="0%" stopColor="#fb923c" stopOpacity="0.72" />
                <stop offset="45%" stopColor="#be185d" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#090c1a" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={`${uid}-prism`} x1="15%" y1="10%" x2="85%" y2="90%">
                <stop offset="0%" stopColor="#5eead4" stopOpacity="0.45" />
                <stop offset="50%" stopColor="#e879f9" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#020617" stopOpacity="0.85" />
              </linearGradient>
              <linearGradient id={`${uid}-scrim`} x1="0%" y1="55%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#04080e" stopOpacity="0" />
                <stop offset="100%" stopColor="#04080e" stopOpacity="0.82" />
              </linearGradient>
              <filter id={`${uid}-blur-lg`} x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="24" />
              </filter>
              <filter id={`${uid}-blur-md`} x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="8" />
              </filter>
            </defs>

            <rect width="600" height="600" fill={`url(#${uid}-bg)`} />
            <rect width="600" height="600" fill={`url(#${uid}-teal)`} />
            <rect width="600" height="600" fill={`url(#${uid}-violet)`} />
            <rect width="600" height="600" fill={`url(#${uid}-warm)`} />

            <path
              d="M -40 430 C 120 320, 210 140, 390 120 C 510 108, 560 220, 640 180 L 640 640 L -40 640 Z"
              fill="#07111e"
              fillOpacity="0.62"
            />
            <ellipse
              cx="315"
              cy="285"
              rx="170"
              ry="205"
              transform="rotate(-14 315 285)"
              fill={`url(#${uid}-prism)`}
              filter={blurAttr('blur-lg')}
            />
            <path
              d="M 145 580 C 175 370, 265 185, 425 90"
              stroke="#67e8f9"
              strokeOpacity="0.32"
              strokeWidth="2.5"
              fill="none"
            />
            <path
              d="M 190 600 C 235 405, 325 225, 485 115"
              stroke="#c084fc"
              strokeOpacity="0.28"
              strokeWidth="1.5"
              fill="none"
            />

            <g filter={blurAttr('blur-md')}>
              <circle cx="96" cy="245" r="36" fill="#5eead4" fillOpacity="0.46" />
              <circle cx="132" cy="312" r="22" fill="#38bdf8" fillOpacity="0.42" />
              <circle cx="62" cy="182" r="18" fill="#a7f3d0" fillOpacity="0.35" />
              <circle cx="496" cy="142" r="54" fill="#fb923c" fillOpacity="0.42" />
              <circle cx="430" cy="108" r="28" fill="#f472b6" fillOpacity="0.34" />
              <circle cx="372" cy="276" r="68" fill="#a855f7" fillOpacity="0.3" />
            </g>

            <g stroke="#e0f2fe" strokeOpacity="0.16" strokeWidth="1.2" strokeLinecap="round">
              <line x1="78" y1="65" x2="72" y2="112" />
              <line x1="114" y1="138" x2="108" y2="195" />
              <line x1="56" y1="295" x2="52" y2="342" />
              <line x1="158" y1="78" x2="154" y2="120" />
              <line x1="528" y1="210" x2="522" y2="264" />
              <line x1="478" y1="305" x2="474" y2="340" />
            </g>

            <circle cx="300" cy="258" r="118" fill="none" stroke="#99f6e4" strokeOpacity="0.22" strokeWidth="1" />
            <circle cx="300" cy="258" r="152" fill="none" stroke="#ffffff" strokeOpacity="0.09" strokeWidth="1" />
            <rect width="600" height="600" fill={`url(#${uid}-scrim)`} />
          </>
        );

      case 'solaris-drift':
        return (
          <>
            <defs>
              <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#1b0907" />
                <stop offset="52%" stopColor="#2e110c" />
                <stop offset="100%" stopColor="#0f070c" />
              </linearGradient>
              <radialGradient id={`${uid}-corona`} cx="50%" cy="42%" r="48%">
                <stop offset="0%" stopColor="#fef08a" stopOpacity="0.92" />
                <stop offset="35%" stopColor="#fb923c" stopOpacity="0.68" />
                <stop offset="68%" stopColor="#e11d48" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#140709" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${uid}-glow-low`} cx="24%" cy="84%" r="55%">
                <stop offset="0%" stopColor="#f97316" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#140709" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={`${uid}-arc`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fde047" stopOpacity="0.95" />
                <stop offset="55%" stopColor="#fb923c" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#be123c" stopOpacity="0.2" />
              </linearGradient>
              <linearGradient id={`${uid}-scrim`} x1="0%" y1="58%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#0d0507" stopOpacity="0" />
                <stop offset="100%" stopColor="#0d0507" stopOpacity="0.86" />
              </linearGradient>
              <filter id={`${uid}-blur`} x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="22" />
              </filter>
            </defs>

            <rect width="600" height="600" fill={`url(#${uid}-bg)`} />
            <rect width="600" height="600" fill={`url(#${uid}-corona)`} />
            <rect width="600" height="600" fill={`url(#${uid}-glow-low)`} />

            <circle cx="300" cy="252" r="142" fill="none" stroke={`url(#${uid}-arc)`} strokeWidth="26" filter={blurAttr('blur')} />
            <circle cx="300" cy="252" r="126" fill="#100607" />
            <circle cx="300" cy="252" r="128" fill="none" stroke={`url(#${uid}-arc)`} strokeWidth="3" />
            <circle cx="300" cy="252" r="176" fill="none" stroke="#fed7aa" strokeOpacity="0.18" strokeWidth="1" />

            <path d="M -20 398 Q 300 326 620 402" fill="none" stroke="#fdba74" strokeOpacity="0.32" strokeWidth="1.5" />
            <path d="M -20 426 Q 300 364 620 434" fill="none" stroke="#fb7185" strokeOpacity="0.22" strokeWidth="1" />
            <rect width="600" height="600" fill={`url(#${uid}-scrim)`} />
          </>
        );

      case 'velvet-static':
        return (
          <>
            <defs>
              <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#160926" />
                <stop offset="50%" stopColor="#260c2e" />
                <stop offset="100%" stopColor="#090c22" />
              </linearGradient>
              <radialGradient id={`${uid}-orchid`} cx="32%" cy="32%" r="60%">
                <stop offset="0%" stopColor="#e879f9" stopOpacity="0.82" />
                <stop offset="45%" stopColor="#a21caf" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#12071f" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${uid}-rose`} cx="78%" cy="62%" r="55%">
                <stop offset="0%" stopColor="#fb7185" stopOpacity="0.72" />
                <stop offset="50%" stopColor="#6366f1" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#090b1d" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={`${uid}-silk`} x1="0%" y1="20%" x2="100%" y2="80%">
                <stop offset="0%" stopColor="#f0abfc" stopOpacity="0.7" />
                <stop offset="50%" stopColor="#fb7185" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#818cf8" stopOpacity="0.6" />
              </linearGradient>
              <linearGradient id={`${uid}-scrim`} x1="0%" y1="55%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#0c0615" stopOpacity="0" />
                <stop offset="100%" stopColor="#0c0615" stopOpacity="0.86" />
              </linearGradient>
              <filter id={`${uid}-blur`} x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="20" />
              </filter>
            </defs>

            <rect width="600" height="600" fill={`url(#${uid}-bg)`} />
            <rect width="600" height="600" fill={`url(#${uid}-orchid)`} />
            <rect width="600" height="600" fill={`url(#${uid}-rose)`} />

            <path
              d="M -40 310 C 90 120, 260 440, 410 215 C 495 95, 560 155, 650 105 L 650 385 C 535 450, 445 270, 325 415 C 205 555, 85 360, -40 465 Z"
              fill={`url(#${uid}-silk)`}
              filter={blurAttr('blur')}
            />
            <g stroke="#ffffff" strokeOpacity="0.07" strokeWidth="1">
              {Array.from({ length: 13 }).map((_, idx) => (
                <line key={idx} x1={48 * idx + 12} y1="0" x2={48 * idx + 12} y2="600" />
              ))}
            </g>
            <path d="M -30 330 C 120 185, 255 395, 420 225 C 500 140, 565 180, 640 135" fill="none" stroke="#fae8ff" strokeOpacity="0.45" strokeWidth="1.8" />
            <rect width="600" height="600" fill={`url(#${uid}-scrim)`} />
          </>
        );

      case 'glacier-pulse':
        return (
          <>
            <defs>
              <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#051424" />
                <stop offset="50%" stopColor="#0a1f38" />
                <stop offset="100%" stopColor="#070d20" />
              </linearGradient>
              <radialGradient id={`${uid}-ice`} cx="52%" cy="30%" r="58%">
                <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.78" />
                <stop offset="48%" stopColor="#0284c7" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#051120" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${uid}-periwinkle`} cx="20%" cy="72%" r="52%">
                <stop offset="0%" stopColor="#818cf8" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#051120" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={`${uid}-facet-a`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#0284c7" stopOpacity="0.08" />
              </linearGradient>
              <linearGradient id={`${uid}-facet-b`} x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0.35" />
              </linearGradient>
              <linearGradient id={`${uid}-scrim`} x1="0%" y1="56%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#040c18" stopOpacity="0" />
                <stop offset="100%" stopColor="#040c18" stopOpacity="0.86" />
              </linearGradient>
            </defs>

            <rect width="600" height="600" fill={`url(#${uid}-bg)`} />
            <rect width="600" height="600" fill={`url(#${uid}-ice)`} />
            <rect width="600" height="600" fill={`url(#${uid}-periwinkle)`} />

            <polygon points="300,72 456,286 300,378 144,286" fill={`url(#${uid}-facet-a)`} />
            <polygon points="300,72 456,286 300,256" fill="#bae6fd" fillOpacity="0.22" />
            <polygon points="300,256 456,286 300,432 144,286" fill={`url(#${uid}-facet-b)`} />
            <polygon points="300,72 456,286 300,432 144,286" fill="none" stroke="#a5f3fc" strokeOpacity="0.45" strokeWidth="1.2" />
            <line x1="300" y1="72" x2="300" y2="432" stroke="#e0f2fe" strokeOpacity="0.35" strokeWidth="1" />
            <line x1="60" y1="286" x2="540" y2="286" stroke="#67e8f9" strokeOpacity="0.22" strokeWidth="1" />
            <rect width="600" height="600" fill={`url(#${uid}-scrim)`} />
          </>
        );

      case 'kyoto-rain':
        return (
          <>
            <defs>
              <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#071815" />
                <stop offset="55%" stopColor="#0b221e" />
                <stop offset="100%" stopColor="#120c14" />
              </linearGradient>
              <radialGradient id={`${uid}-lantern`} cx="68%" cy="32%" r="44%">
                <stop offset="0%" stopColor="#fb7185" stopOpacity="0.88" />
                <stop offset="42%" stopColor="#e11d48" stopOpacity="0.38" />
                <stop offset="100%" stopColor="#081613" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${uid}-jade`} cx="26%" cy="56%" r="58%">
                <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.62" />
                <stop offset="55%" stopColor="#0f766e" stopOpacity="0.26" />
                <stop offset="100%" stopColor="#061210" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={`${uid}-scrim`} x1="0%" y1="56%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#050e0c" stopOpacity="0" />
                <stop offset="100%" stopColor="#050e0c" stopOpacity="0.88" />
              </linearGradient>
              <filter id={`${uid}-blur`} x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="16" />
              </filter>
            </defs>

            <rect width="600" height="600" fill={`url(#${uid}-bg)`} />
            <rect width="600" height="600" fill={`url(#${uid}-jade)`} />
            <rect width="600" height="600" fill={`url(#${uid}-lantern)`} />

            <circle cx="408" cy="192" r="52" fill="#fda4af" fillOpacity="0.82" filter={blurAttr('blur')} />
            <circle cx="408" cy="192" r="32" fill="#fff1f2" fillOpacity="0.72" />
            <ellipse cx="408" cy="396" rx="72" ry="18" fill="#fb7185" fillOpacity="0.34" filter={blurAttr('blur')} />

            <g fill="none" stroke="#5eead4">
              <ellipse cx="246" cy="356" rx="52" ry="15" strokeOpacity="0.45" strokeWidth="1.4" />
              <ellipse cx="246" cy="356" rx="108" ry="32" strokeOpacity="0.26" strokeWidth="1.1" />
              <ellipse cx="246" cy="356" rx="172" ry="52" strokeOpacity="0.14" strokeWidth="1" />
            </g>

            <line x1="0" y1="304" x2="600" y2="304" stroke="#99f6e4" strokeOpacity="0.16" strokeWidth="1" />
            <rect width="600" height="600" fill={`url(#${uid}-scrim)`} />
          </>
        );

      case 'obsidian-horizon':
        return (
          <>
            <defs>
              <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#0c0a1f" />
                <stop offset="50%" stopColor="#171236" />
                <stop offset="100%" stopColor="#090712" />
              </linearGradient>
              <radialGradient id={`${uid}-violet`} cx="50%" cy="38%" r="54%">
                <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.85" />
                <stop offset="48%" stopColor="#4f46e5" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#0a0918" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${uid}-pink`} cx="75%" cy="24%" r="42%">
                <stop offset="0%" stopColor="#f472b6" stopOpacity="0.62" />
                <stop offset="100%" stopColor="#0a0918" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={`${uid}-scrim`} x1="0%" y1="54%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#070610" stopOpacity="0" />
                <stop offset="100%" stopColor="#070610" stopOpacity="0.88" />
              </linearGradient>
            </defs>

            <rect width="600" height="600" fill={`url(#${uid}-bg)`} />
            <rect width="600" height="600" fill={`url(#${uid}-violet)`} />
            <rect width="600" height="600" fill={`url(#${uid}-pink)`} />

            {/* Sculptural horizon monoliths */}
            <path d="M 0 330 Q 170 250 320 315 T 600 285 L 600 600 L 0 600 Z" fill="#090817" fillOpacity="0.82" />
            <circle cx="300" cy="235" r="92" fill="#ddd6fe" fillOpacity="0.16" />
            <circle cx="300" cy="235" r="92" fill="none" stroke="#c4b5fd" strokeOpacity="0.45" strokeWidth="1.5" />
            <line x1="60" y1="312" x2="540" y2="312" stroke="#38bdf8" strokeOpacity="0.3" strokeWidth="1.2" />
            <rect width="600" height="600" fill={`url(#${uid}-scrim)`} />
          </>
        );

      case 'amber-nocturne':
        return (
          <>
            <defs>
              <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#1b1208" />
                <stop offset="55%" stopColor="#121818" />
                <stop offset="100%" stopColor="#090b0e" />
              </linearGradient>
              <radialGradient id={`${uid}-gold`} cx="34%" cy="36%" r="54%">
                <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.82" />
                <stop offset="46%" stopColor="#d97706" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#140f08" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${uid}-teal`} cx="78%" cy="62%" r="48%">
                <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#090b0e" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={`${uid}-scrim`} x1="0%" y1="55%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#0d0a06" stopOpacity="0" />
                <stop offset="100%" stopColor="#0d0a06" stopOpacity="0.88" />
              </linearGradient>
            </defs>

            <rect width="600" height="600" fill={`url(#${uid}-bg)`} />
            <rect width="600" height="600" fill={`url(#${uid}-gold)`} />
            <rect width="600" height="600" fill={`url(#${uid}-teal)`} />

            {/* Golden architectural sound arcs */}
            <g fill="none" stroke="#fcd34d">
              <path d="M 110 420 A 210 210 0 0 1 490 420" strokeOpacity="0.4" strokeWidth="2" />
              <path d="M 165 420 A 155 155 0 0 1 435 420" strokeOpacity="0.28" strokeWidth="1.5" />
              <path d="M 220 420 A 100 100 0 0 1 380 420" strokeOpacity="0.2" strokeWidth="1.2" />
            </g>
            <rect x="299" y="88" width="2" height="332" fill="#fde68a" fillOpacity="0.28" />
            <rect width="600" height="600" fill={`url(#${uid}-scrim)`} />
          </>
        );

      case 'indigo-prism':
        return (
          <>
            <defs>
              <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#060d24" />
                <stop offset="50%" stopColor="#111638" />
                <stop offset="100%" stopColor="#07191e" />
              </linearGradient>
              <radialGradient id={`${uid}-blue`} cx="28%" cy="30%" r="58%">
                <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.82" />
                <stop offset="50%" stopColor="#2563eb" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#070c1c" stopOpacity="0" />
              </radialGradient>
              <radialGradient id={`${uid}-mint`} cx="76%" cy="56%" r="52%">
                <stop offset="0%" stopColor="#34d399" stopOpacity="0.58" />
                <stop offset="100%" stopColor="#070c1c" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={`${uid}-beam`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.6" />
                <stop offset="55%" stopColor="#c084fc" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#34d399" stopOpacity="0.45" />
              </linearGradient>
              <linearGradient id={`${uid}-scrim`} x1="0%" y1="56%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#050914" stopOpacity="0" />
                <stop offset="100%" stopColor="#050914" stopOpacity="0.88" />
              </linearGradient>
            </defs>

            <rect width="600" height="600" fill={`url(#${uid}-bg)`} />
            <rect width="600" height="600" fill={`url(#${uid}-blue)`} />
            <rect width="600" height="600" fill={`url(#${uid}-mint)`} />

            {/* Diagonal spectral light prism */}
            <polygon points="85,110 380,85 515,400 220,425" fill={`url(#${uid}-beam)`} fillOpacity="0.45" />
            <polygon points="85,110 380,85 515,400 220,425" fill="none" stroke="#bfdbfe" strokeOpacity="0.38" strokeWidth="1.2" />
            <line x1="85" y1="110" x2="515" y2="400" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="1" />
            <rect width="600" height="600" fill={`url(#${uid}-scrim)`} />
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 600 600"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`${track.title} by ${track.artist} album cover`}
      className={`block h-full w-full object-cover select-none ${className}`}
      preserveAspectRatio="xMidYMid slice"
    >
      {renderArtworkLayers()}

      {showTypography && (
        <g textAnchor="middle" fill="#ffffff">
          <text
            x="300"
            y="494"
            fontSize="36"
            fontWeight="300"
            letterSpacing="12"
            fillOpacity="0.92"
            style={{ fontFamily: '"Plus Jakarta Sans", sans-serif' }}
          >
            {track.artworkLines[0]}
          </text>
          <text
            x="300"
            y="532"
            fontSize="20"
            fontWeight="400"
            letterSpacing="10"
            fillOpacity="0.72"
            style={{ fontFamily: '"Plus Jakarta Sans", sans-serif' }}
          >
            {track.artworkLines[1]}
          </text>
        </g>
      )}
    </svg>
  );
});
