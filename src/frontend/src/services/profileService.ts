import { MOCK_PROFILE } from "../mocks/organizerData";
import type { OrganizerProfile } from "../types/organizerUser";
import { mockRequest } from "./mockClient";
import { authService } from "./authService";

const PROFILE_STORAGE_KEY = "filmcontest-organizer-profile-v2";

function profileStorageKey(userId?: string | null): string | null {
  return userId ? `${PROFILE_STORAGE_KEY}::${userId}` : null;
}

function avatarStorageKey(userId?: string | null): string | null {
  return userId ? `organizer_avatar::${userId}` : null;
}

export function readOrganizerProfile(): OrganizerProfile {
  try {
    const authUser = authService.getCurrentUser();
    const pKey = profileStorageKey(authUser?.id);
    const aKey = avatarStorageKey(authUser?.id);

    const raw = pKey && typeof window !== "undefined" ? window.localStorage.getItem(pKey) : null;
    const value: unknown = raw ? JSON.parse(raw) : null;
    const source = (value && typeof value === "object" && !Array.isArray(value)) ? (value as Record<string, unknown>) : {};

    const storedAvatar = (aKey && typeof window !== "undefined" ? window.localStorage.getItem(aKey) : null)
      || (typeof source.avatarDataUrl === "string" && source.avatarDataUrl ? source.avatarDataUrl : null);
    const directAvatar: string | null = authUser?.avatar || authUser?.avatarUrl || storedAvatar || null;

    if (authUser) {
      return {
        fullName: authUser.fullName || (typeof source.fullName === "string" ? source.fullName.slice(0, 80) : "Ban tổ chức"),
        email: authUser.email || (typeof source.email === "string" ? source.email.slice(0, 120) : ""),
        phone: (authUser.phone !== undefined && authUser.phone !== null && authUser.phone !== "")
          ? authUser.phone
          : (typeof source.phone === "string" ? source.phone.slice(0, 24) : ""),
        role: "Ban tổ chức (ORGANIZER)",
        bio: typeof source.bio === "string" ? source.bio.slice(0, 500) : "",
        avatarDataUrl: directAvatar,
      };
    }

    return {
      ...MOCK_PROFILE,
      role: "Ban tổ chức (ORGANIZER)",
      avatarDataUrl: null,
    };
  } catch {
    const authUser = authService.getCurrentUser();
    return {
      fullName: authUser?.fullName || MOCK_PROFILE.fullName,
      email: authUser?.email || MOCK_PROFILE.email,
      phone: authUser?.phone || "",
      role: "Ban tổ chức (ORGANIZER)",
      bio: "",
      avatarDataUrl: authUser?.avatar || authUser?.avatarUrl || null,
    };
  }
}

export const profileService = {
  getProfile: () => mockRequest(readOrganizerProfile()),
  saveProfile: async (profile: OrganizerProfile) => {
    const currentUser = authService.getCurrentUser();
    try {
      await authService.updateProfile({
        fullName: profile.fullName,
        phone: profile.phone,
        avatar: profile.avatarDataUrl,
      });
    } catch {}
    const pKey = profileStorageKey(currentUser?.id);
    const aKey = avatarStorageKey(currentUser?.id);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("organizer_avatar");
      window.localStorage.removeItem("filmcontest-organizer-profile-demo-v1");
      if (aKey) {
        if (profile.avatarDataUrl) {
          window.localStorage.setItem(aKey, profile.avatarDataUrl);
        } else {
          window.localStorage.removeItem(aKey);
        }
      }
      if (pKey) {
        window.localStorage.setItem(pKey, JSON.stringify(profile));
      }
      window.dispatchEvent(new Event("storage"));
      window.dispatchEvent(new Event("userNameChanged"));
      window.dispatchEvent(new Event("avatarChanged"));
    }
    return mockRequest(profile, 100);
  },
};
