export interface UserProfile {
  displayName: string;
  avatarDataUrl: string | null;
}

export const PROFILE_STORAGE_KEY = 'mmd-pulse-profile-v1';

export const DEFAULT_USER_PROFILE: UserProfile = {
  displayName: 'Alex',
  avatarDataUrl: null,
};

export const MAX_DISPLAY_NAME_LENGTH = 24;
export const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export interface DisplayNameValidationResult {
  valid: boolean;
  value: string;
  error: string | null;
}

export function validateDisplayName(raw: string): DisplayNameValidationResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {
      valid: false,
      value: '',
      error: 'Please enter a display name.',
    };
  }
  if (trimmed.length > MAX_DISPLAY_NAME_LENGTH) {
    return {
      valid: false,
      value: trimmed,
      error: `Name must be ${MAX_DISPLAY_NAME_LENGTH} characters or fewer.`,
    };
  }
  return {
    valid: true,
    value: trimmed,
    error: null,
  };
}

export interface AvatarFileValidationResult {
  valid: boolean;
  error: string | null;
}

export function validateAvatarFile(file: {
  type: string;
  size: number;
}): AvatarFileValidationResult {
  if (!file.type || !ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
    return {
      valid: false,
      error: 'Please choose a PNG, JPG, WebP, or GIF image.',
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: 'Selected image file appears to be empty.',
    };
  }
  if (file.size > MAX_AVATAR_FILE_BYTES) {
    return {
      valid: false,
      error: 'Image must be 5 MB or smaller.',
    };
  }
  return { valid: true, error: null };
}

export function parseStoredProfile(raw: string | null): UserProfile {
  if (!raw) return { ...DEFAULT_USER_PROFILE };
  try {
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    const nameCheck =
      typeof parsed.displayName === 'string'
        ? validateDisplayName(parsed.displayName)
        : { valid: false, value: '', error: 'invalid' };
    const avatarDataUrl =
      typeof parsed.avatarDataUrl === 'string' &&
      parsed.avatarDataUrl.startsWith('data:image/')
        ? parsed.avatarDataUrl
        : null;

    return {
      displayName: nameCheck.valid
        ? nameCheck.value
        : DEFAULT_USER_PROFILE.displayName,
      avatarDataUrl,
    };
  } catch {
    return { ...DEFAULT_USER_PROFILE };
  }
}

export function loadUserProfile(): UserProfile {
  if (typeof window === 'undefined') return { ...DEFAULT_USER_PROFILE };
  try {
    return parseStoredProfile(window.localStorage.getItem(PROFILE_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_USER_PROFILE };
  }
}

export function saveUserProfile(profile: UserProfile): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads an uploaded image file and center-crops/downscales it to a crisp
 * 192x192 square data URL so localStorage stays lightweight and fast.
 */
export function processAvatarImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Could not read the selected image.'));
        return;
      }

      const img = new Image();
      img.onerror = () => {
        // Fallback to raw data URL if image decode fails in edge environments
        resolve(dataUrl);
      };
      img.onload = () => {
        try {
          const targetSize = 192;
          const canvas = document.createElement('canvas');
          canvas.width = targetSize;
          canvas.height = targetSize;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }

          const minDim = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
          const sx = ((img.naturalWidth || img.width) - minDim) / 2;
          const sy = ((img.naturalHeight || img.height) - minDim) / 2;
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);

          const compressed = canvas.toDataURL('image/webp', 0.88);
          resolve(compressed.startsWith('data:image/') ? compressed : dataUrl);
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
