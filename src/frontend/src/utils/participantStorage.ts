export interface StoredAuthUser {
  id: string;
  fullName?: string;
  email?: string;
  phone?: string;
  role?: string;
  avatar?: string | null;
  avatarUrl?: string | null;
}

const AUTH_USER_KEY = 'filmcontest_auth_user';

const LEGACY_PARTICIPANT_KEYS = [
  'participant_entries',
  'participant_total_entries_count',
  'participant_trash_entries',
  'participant_film_rolls',
  'participant_registered_contests',
  'participant_registrations',
  'participant_user_name',
  'participant_profile',
  'participant_avatar',
  'participant_notifications_prefs',
  'participant_submit_draft_v1',
] as const;

export function getStoredAuthUser(): StoredAuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(AUTH_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAuthUser;
    return parsed && typeof parsed.id === 'string' && parsed.id.trim() !== '' ? parsed : null;
  } catch {
    return null;
  }
}

export function participantStorageKey(baseKey: string): string {
  const user = getStoredAuthUser();
  return user ? `${baseKey}::${user.id}` : `${baseKey}::guest`;
}

export function clearLegacyParticipantStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of LEGACY_PARTICIPANT_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage access issues
  }
}
