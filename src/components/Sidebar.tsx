import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  Heart,
  Home,
  Library,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { NavSection } from '../types/player';
import {
  MAX_DISPLAY_NAME_LENGTH,
  processAvatarImageFile,
  UserProfile,
  validateAvatarFile,
  validateDisplayName,
} from '../utils/profileLogic';
import { NexaLogo } from './NexaLogo';

interface SidebarProps {
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  accentColor: string;
  likedCount: number;
  userProfile: UserProfile;
  onUpdateProfile: (profile: UserProfile) => void;
  onOpenSettings: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', shortLabel: 'Home', icon: Home },
  { id: 'search', label: 'Search', shortLabel: 'Search', icon: Search },
  {
    id: 'library',
    label: 'Your Library',
    shortLabel: 'Library',
    icon: Library,
  },
  {
    id: 'liked',
    label: 'Liked Songs',
    shortLabel: 'Liked',
    icon: Heart,
  },
];

function DefaultAvatar() {
  return (
    <svg
      viewBox="0 0 64 64"
      className="h-full w-full"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="alex-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#b45309" />
          <stop offset="48%" stopColor="#451a03" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
        <radialGradient id="alex-rim" cx="28%" cy="22%" r="65%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0.65" />
          <stop offset="50%" stopColor="#ea580c" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="alex-skin" x1="20%" y1="10%" x2="85%" y2="95%">
          <stop offset="0%" stopColor="#f3c5a2" />
          <stop offset="55%" stopColor="#b87d5b" />
          <stop offset="100%" stopColor="#4a2c20" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" fill="url(#alex-bg)" />
      <rect width="64" height="64" fill="url(#alex-rim)" />
      {/* Editorial rim-lit silhouette portrait */}
      <path
        d="M10 64 C12 49, 21 44, 32 44 C43 44, 52 49, 54 64 Z"
        fill="#141820"
      />
      <path d="M27 39 L37 39 L36 47 L28 47 Z" fill="#8c5840" />
      <ellipse cx="32" cy="28" rx="11" ry="13" fill="url(#alex-skin)" />
      <path
        d="M20.5 27 C20 16, 25.5 12, 32.5 12 C39.5 12, 44 16.5, 43.5 27 C42 21, 38.5 18.5, 32 19 C26 19.5, 22 22, 20.5 27 Z"
        fill="#16141a"
      />
      <path
        d="M22.5 24 C23 18.5, 27 16, 32 16"
        stroke="#fde68a"
        strokeOpacity="0.35"
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

function AvatarImage({
  avatarDataUrl,
  displayName,
}: {
  avatarDataUrl: string | null;
  displayName: string;
}) {
  if (avatarDataUrl) {
    return (
      <img
        src={avatarDataUrl}
        alt={`${displayName} avatar`}
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
      />
    );
  }
  return <DefaultAvatar />;
}

export function Sidebar({
  activeNav,
  onSelectNav,
  accentColor,
  likedCount,
  userProfile,
  onUpdateProfile,
  onOpenSettings,
}: SidebarProps) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [draftName, setDraftName] = useState(userProfile.displayName);
  const [draftAvatar, setDraftAvatar] = useState<string | null>(
    userProfile.avatarDataUrl
  );
  const [nameError, setNameError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [isProcessingAvatar, setIsProcessingAvatar] = useState(false);

  const profileContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openProfileMenu = () => {
    setDraftName(userProfile.displayName);
    setDraftAvatar(userProfile.avatarDataUrl);
    setNameError(null);
    setAvatarError(null);
    setProfileOpen(true);
  };

  const toggleProfileMenu = () => {
    if (profileOpen) {
      setProfileOpen(false);
    } else {
      openProfileMenu();
    }
  };

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!profileOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        profileContainerRef.current &&
        !profileContainerRef.current.contains(event.target as Node)
      ) {
        setProfileOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileOpen]);

  const handleAvatarFileChange = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const inputEl = event.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;

    const validation = validateAvatarFile(file);
    if (!validation.valid) {
      setAvatarError(validation.error);
      inputEl.value = '';
      return;
    }

    setAvatarError(null);
    setIsProcessingAvatar(true);
    try {
      const processedUrl = await processAvatarImageFile(file);
      setDraftAvatar(processedUrl);
    } catch (err) {
      setAvatarError(
        err instanceof Error ? err.message : 'Unable to process image.'
      );
    } finally {
      setIsProcessingAvatar(false);
      inputEl.value = '';
    }
  };

  const handleSaveProfile = (event: FormEvent) => {
    event.preventDefault();
    const validation = validateDisplayName(draftName);
    if (!validation.valid) {
      setNameError(validation.error);
      return;
    }

    setNameError(null);
    onUpdateProfile({
      displayName: validation.value,
      avatarDataUrl: draftAvatar,
    });
    setProfileOpen(false);
  };

  return (
    <>
      {/* Desktop narrow glass left sidebar (~84px) */}
      <aside
        aria-label="Primary Navigation"
        className="mmd-glass relative z-20 hidden h-full w-[84px] shrink-0 flex-col items-center justify-between border-r border-white/10 bg-black/35 py-6 md:flex"
      >
        {/* Top brand icon */}
        <button
          type="button"
          onClick={() => onSelectNav('home')}
          aria-label="NEXA MUSIC Home"
          title="NEXA MUSIC"
          className="group rounded-2xl p-1 transition-transform duration-200 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
        >
          <NexaLogo size={42} />
        </button>

        {/* Middle 4 vertical nav items */}
        <nav
          aria-label="Music Sections"
          className="flex w-full flex-col items-center gap-3 px-2"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl px-1.5 py-3 text-center transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 ${
                  isActive
                    ? 'bg-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                    : 'text-white/65 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                {/* Thin left accent bar on active item */}
                {isActive && (
                  <span
                    className="absolute top-1/2 left-0 h-8 w-[3px] -translate-y-1/2 rounded-r-full transition-colors duration-500"
                    style={{
                      backgroundColor: accentColor,
                      boxShadow: `0 0 10px ${accentColor}`,
                    }}
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className="h-[22px] w-[22px] transition-colors duration-300"
                  strokeWidth={isActive ? 2.2 : 1.75}
                  style={{ color: isActive ? accentColor : undefined }}
                  fill={isActive && item.id === 'home' ? accentColor : 'none'}
                />
                <span
                  className="text-[11px] leading-tight font-medium tracking-tight transition-colors duration-300"
                  style={{ color: isActive ? accentColor : undefined }}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom circular user avatar with editable name & chevron */}
        <div
          ref={profileContainerRef}
          className="relative flex w-full flex-col items-center px-1.5"
        >
          <button
            type="button"
            onClick={toggleProfileMenu}
            aria-expanded={profileOpen}
            aria-label={`${userProfile.displayName} profile menu`}
            data-testid="sidebar-profile-trigger"
            className="group flex w-full flex-col items-center gap-1.5 rounded-2xl px-1.5 py-1.5 transition-colors duration-200 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
          >
            <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full ring-1 ring-white/25 transition-transform duration-200 group-hover:scale-105">
              <AvatarImage
                avatarDataUrl={userProfile.avatarDataUrl}
                displayName={userProfile.displayName}
              />
            </span>
            <span
              data-testid="sidebar-profile-name"
              className="max-w-[70px] truncate text-xs font-medium text-white/85"
            >
              {userProfile.displayName}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-white/55 transition-transform duration-200 ${
                profileOpen ? 'rotate-180 text-white' : ''
              }`}
            />
          </button>

          {profileOpen && (
            <div
              role="dialog"
              aria-label="Edit Profile"
              className="absolute bottom-2 left-[78px] z-40 w-72 rounded-2xl border border-white/16 bg-[#0b111c]/88 p-4 shadow-[0_24px_65px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
              style={{
                backgroundImage:
                  'linear-gradient(145deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.01) 50%, rgba(0, 0, 0, 0.2) 100%)',
              }}
            >
              {/* Popover header */}
              <div className="mb-3.5 flex items-center justify-between border-b border-white/10 pb-2.5">
                <h2 className="text-sm font-semibold text-white">Profile</h2>
                <button
                  type="button"
                  onClick={() => setProfileOpen(false)}
                  aria-label="Close profile menu"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveProfile} noValidate className="space-y-3.5">
                {/* Avatar preview + upload/remove controls */}
                <div className="flex items-center gap-3.5">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full ring-1 ring-white/25">
                    <AvatarImage
                      avatarDataUrl={draftAvatar}
                      displayName={draftName || userProfile.displayName}
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                      onChange={handleAvatarFileChange}
                      aria-label="Upload custom avatar image"
                      className="sr-only"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isProcessingAvatar}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/[0.16] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-white/70 whitespace-nowrap"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>
                          {isProcessingAvatar ? 'Loading...' : 'Upload Avatar'}
                        </span>
                      </button>

                      {draftAvatar && (
                        <button
                          type="button"
                          onClick={() => {
                            setDraftAvatar(null);
                            setAvatarError(null);
                          }}
                          aria-label="Remove custom avatar"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white/65 transition-colors hover:bg-white/[0.12] hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-white/45">
                      PNG, JPG, or WebP · Max 5 MB
                    </p>
                  </div>
                </div>

                {avatarError && (
                  <p role="alert" className="text-xs font-medium text-rose-400">
                    {avatarError}
                  </p>
                )}

                {/* Display Name input */}
                <div>
                  <label
                    htmlFor="profile-display-name"
                    className="mb-1.5 block text-xs font-medium text-white/75"
                  >
                    Display Name
                  </label>
                  <input
                    id="profile-display-name"
                    type="text"
                    value={draftName}
                    maxLength={MAX_DISPLAY_NAME_LENGTH}
                    onChange={(e) => {
                      setDraftName(e.target.value);
                      if (nameError) setNameError(null);
                    }}
                    placeholder="Enter your name"
                    className="w-full rounded-xl border border-white/15 bg-black/35 px-3 py-2 text-sm text-white placeholder:text-white/35 transition-colors focus:border-white/35 focus:outline-none"
                  />
                  {nameError && (
                    <p
                      role="alert"
                      className="mt-1.5 text-xs font-medium text-rose-400"
                    >
                      {nameError}
                    </p>
                  )}
                </div>

                {/* Form actions */}
                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setProfileOpen(false)}
                    className="rounded-xl px-3 py-1.5 text-xs font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isProcessingAvatar}
                    className="rounded-xl px-4 py-1.5 text-xs font-semibold text-[#061214] transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    style={{ backgroundColor: accentColor }}
                  >
                    Save Profile
                  </button>
                </div>
              </form>

              {/* Quick shortcuts */}
              <div className="mt-3.5 flex flex-col gap-1 border-t border-white/10 pt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onSelectNav('liked');
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <span>Liked Songs</span>
                  <span className="tabular-nums text-white/50">{likedCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onOpenSettings();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <Sparkles className="h-3.5 w-3.5 text-white/55" />
                  <span>Audio &amp; Visual Settings</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile bottom compact glass navigation bar (<= 64px height to respect 15% mobile cap) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed right-0 bottom-0 left-0 z-30 flex h-16 items-center justify-around border-t border-white/10 bg-[#070b10]/80 px-2 backdrop-blur-2xl md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectNav(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className="flex min-h-[44px] min-w-[60px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-[11px] font-medium transition-colors"
              style={{ color: isActive ? accentColor : 'rgba(255,255,255,0.65)' }}
            >
              <Icon className="h-5 w-5" strokeWidth={isActive ? 2.2 : 1.75} />
              <span className="whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
