import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_USER_PROFILE,
  MAX_AVATAR_FILE_BYTES,
  parseStoredProfile,
  validateAvatarFile,
  validateDisplayName,
} from './profileLogic';

test('validateDisplayName trims valid names and rejects empty or overly long names', () => {
  assert.deepEqual(validateDisplayName('  Maya Lin  '), {
    valid: true,
    value: 'Maya Lin',
    error: null,
  });

  const empty = validateDisplayName('   ');
  assert.equal(empty.valid, false);
  assert.ok(empty.error);

  const tooLong = validateDisplayName('A'.repeat(25));
  assert.equal(tooLong.valid, false);
  assert.ok(tooLong.error);
});

test('validateAvatarFile accepts valid images and rejects unsupported types or oversized files', () => {
  assert.equal(validateAvatarFile({ type: 'image/png', size: 12000 }).valid, true);
  assert.equal(validateAvatarFile({ type: 'image/jpeg', size: 500000 }).valid, true);
  assert.equal(validateAvatarFile({ type: 'image/webp', size: 1024 }).valid, true);

  assert.equal(validateAvatarFile({ type: 'application/pdf', size: 1024 }).valid, false);
  assert.equal(validateAvatarFile({ type: 'image/svg+xml', size: 1024 }).valid, false);
  assert.equal(validateAvatarFile({ type: 'image/png', size: 0 }).valid, false);
  assert.equal(
    validateAvatarFile({ type: 'image/png', size: MAX_AVATAR_FILE_BYTES + 1 }).valid,
    false
  );
});

test('parseStoredProfile restores valid stored profile and sanitizes corrupted or non-image data', () => {
  assert.deepEqual(parseStoredProfile(null), DEFAULT_USER_PROFILE);
  assert.deepEqual(parseStoredProfile('{bad json'), DEFAULT_USER_PROFILE);

  const validJson = JSON.stringify({
    displayName: 'Maya Lin',
    avatarDataUrl: 'data:image/png;base64,abc123',
  });
  assert.deepEqual(parseStoredProfile(validJson), {
    displayName: 'Maya Lin',
    avatarDataUrl: 'data:image/png;base64,abc123',
  });

  const unsafeAvatarJson = JSON.stringify({
    displayName: 'Jordan',
    avatarDataUrl: 'javascript:alert(1)',
  });
  assert.deepEqual(parseStoredProfile(unsafeAvatarJson), {
    displayName: 'Jordan',
    avatarDataUrl: null,
  });
});
