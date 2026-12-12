import { unifiedUserService } from './unifiedUserService';
import { clearLegacyParticipantStorage, participantStorageKey } from '../utils/participantStorage';

export type UserRole = 'ADMIN' | 'ORGANIZER' | 'JUDGE' | 'PARTICIPANT';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
  status?: string;
  avatar?: string | null;
  avatarUrl?: string | null;
  mustChangePassword?: boolean;
}

export const AUTH_USER_KEY = 'filmcontest_auth_user';
export const AUTH_TOKEN_KEY = 'filmcontest_access_token';
export const AUTH_REFRESH_TOKEN_KEY = 'filmcontest_refresh_token';

const AUTH_API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8081/api').replace(/\/$/, '');
let inFlightRefresh: Promise<string | null> | null = null;

/**
 * Kiểm tra mật khẩu mạnh theo yêu cầu:
 * - Ít nhất 8 ký tự
 * - Ký tự đầu tiên phải viết hoa
 * - Có chứa chữ cái thường
 * - Có chứa chữ số
 * - Có chứa ký tự đặc biệt
 */
export function validateStrongPassword(password: string): { isValid: boolean; error?: string } {
  if (!password || password.length < 8) {
    return { isValid: false, error: 'Mật khẩu phải có ít nhất 8 ký tự' };
  }
  if (!/^[A-Z]/.test(password)) {
    return { isValid: false, error: 'Ký tự đầu tiên của mật khẩu phải là chữ viết hoa' };
  }
  if (!/[a-z]/.test(password)) {
    return { isValid: false, error: 'Mật khẩu phải chứa ít nhất một chữ cái thường' };
  }
  if (!/\d/.test(password)) {
    return { isValid: false, error: 'Mật khẩu phải chứa ít nhất một chữ số' };
  }
  if (!/[!@#$%^&*(),.?":{}|<>_\-]/.test(password)) {
    return { isValid: false, error: 'Mật khẩu phải chứa ít nhất một ký tự đặc biệt (!@#$%...)' };
  }
  return { isValid: true };
}

function scopedAvatarKey(role: string | undefined, userId: string | undefined): string {
  const safeRole = String(role || 'PARTICIPANT').toLowerCase();
  return `${safeRole}_avatar::${userId || 'anonymous'}`;
}

function clearLegacyProfileStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    ['organizer_avatar', 'judge_avatar', 'admin_avatar', 'participant_avatar',
      'filmcontest-organizer-profile-demo-v1', 'filmcontest-admin-profile-demo-v1',
    ].forEach((key) => localStorage.removeItem(key));
  } catch {
    // Bỏ qua lỗi quyền lưu trữ
  }
}

function clearPersistedAuthStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(AUTH_USER_KEY);
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_REFRESH_TOKEN_KEY);
    localStorage.removeItem('film_contest_active_portal');
  } catch {
    // Bỏ qua lỗi quyền lưu trữ
  }
}

function getSessionStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  clearPersistedAuthStorage();
  return window.sessionStorage;
}

export const authService = {
  /** Lấy thông tin người dùng hiện tại đang đăng nhập trong phiên trình duyệt hiện tại */
  getCurrentUser(): AuthUser | null {
    const storage = getSessionStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(AUTH_USER_KEY);
      if (!raw) return null;
      const user = JSON.parse(raw) as AuthUser;
      if (!user.avatar && !user.avatarUrl) {
        const storedAvatar = localStorage.getItem(scopedAvatarKey(user.role, user.id));
        if (storedAvatar) {
          user.avatar = storedAvatar;
          user.avatarUrl = storedAvatar;
        }
      }
      return user;
    } catch {
      return null;
    }
  },

  /** Lấy access token (chỉ giữ trong sessionStorage của tab hiện tại) */
  getToken(): string | null {
    return getSessionStorage()?.getItem(AUTH_TOKEN_KEY) ?? null;
  },

  /** Lấy refresh token (chỉ giữ trong sessionStorage của tab hiện tại) */
  getRefreshToken(): string | null {
    return getSessionStorage()?.getItem(AUTH_REFRESH_TOKEN_KEY) ?? null;
  },

  /** Làm mới access token từ refresh token (tránh lỗi hết hạn 401/403 sau 24h). */
  async refreshSession(): Promise<string | null> {
    if (typeof window === 'undefined') return null;
    const refreshToken = this.getRefreshToken();
    if (!refreshToken || !refreshToken.trim()) {
      return null;
    }

    if (inFlightRefresh) {
      return inFlightRefresh;
    }

    inFlightRefresh = (async () => {
      try {
        const response = await fetch(`${AUTH_API_URL}/auth/refresh-token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: refreshToken.trim() }),
        });
        if (!response.ok) {
          return null;
        }
        const data = await response.json();
        const newAccessToken: string | undefined = data?.accessToken;
        if (!newAccessToken) {
          return null;
        }
        const current = this.getCurrentUser();
        const nextUser: AuthUser | null = data?.user
          ? {
              id: String(data.user.id || current?.id || ''),
              fullName: data.user.name || current?.fullName || '',
              email: data.user.email || current?.email || '',
              phone: data.user.phone || current?.phone || '',
              role: (data.user.role as UserRole) || current?.role || 'PARTICIPANT',
              status: data.user.status || current?.status || 'ACTIVE',
              avatar: current?.avatar ?? null,
              avatarUrl: current?.avatarUrl ?? null,
              mustChangePassword: Boolean(data.user.mustChangePassword),
            }
          : current;

        if (nextUser) {
          this.saveSession(nextUser, newAccessToken, data?.refreshToken || refreshToken);
        } else {
          const storage = getSessionStorage();
          storage?.setItem(AUTH_TOKEN_KEY, newAccessToken);
          if (data?.refreshToken) {
            storage?.setItem(AUTH_REFRESH_TOKEN_KEY, data.refreshToken);
          }
        }
        return newAccessToken;
      } catch {
        return null;
      } finally {
        inFlightRefresh = null;
      }
    })();

    return inFlightRefresh;
  },

  /** Lưu phiên đăng nhập tạm thời theo phiên tab (tắt trình duyệt/tab sẽ tự xoá, không lưu lâu dài) */
  saveSession(user: AuthUser, accessToken?: string, refreshToken?: string): void {
    const storage = getSessionStorage();
    if (!storage) return;
    try {
      clearLegacyParticipantStorage();
      clearLegacyProfileStorage();
      clearPersistedAuthStorage();
      storage.setItem(AUTH_USER_KEY, JSON.stringify(user));
      if (accessToken) storage.setItem(AUTH_TOKEN_KEY, accessToken);
      if (refreshToken) storage.setItem(AUTH_REFRESH_TOKEN_KEY, refreshToken);
      localStorage.removeItem(participantStorageKey('participant_total_entries_count'));
      window.dispatchEvent(new CustomEvent('authChanged', { detail: user }));
    } catch (e) {
      console.error('Lỗi khi lưu phiên đăng nhập:', e);
    }
  },

  /** Đăng xuất người dùng */
  logout(): void {
    if (typeof window === 'undefined') return;
    try {
      clearLegacyParticipantStorage();
      clearLegacyProfileStorage();
      clearPersistedAuthStorage();
      window.sessionStorage.removeItem(AUTH_USER_KEY);
      window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
      window.sessionStorage.removeItem(AUTH_REFRESH_TOKEN_KEY);
      window.sessionStorage.removeItem('film_contest_active_portal');
      window.dispatchEvent(new CustomEvent('authChanged', { detail: null }));
    } catch (e) {
      console.error('Lỗi khi đăng xuất:', e);
    }
  },

  /**
   * Đăng ký tài khoản mới:
   * Mặc định vai trò luôn là Thí sinh (PARTICIPANT).
   */
  async register(data: { name: string; email: string; phone?: string; password: string }): Promise<AuthUser> {
    const cleanEmail = data.email.trim().toLowerCase();
    const cleanPhone = data.phone?.trim() || '';
    const cleanName = data.name.trim();

    // 1. Thử gọi API Backend đăng ký vào CSDL
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      const response = await fetch(`${AUTH_API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          password: data.password,
          role: 'PARTICIPANT',
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const resData = await response.json();
        const newUser: AuthUser = {
          id: String(resData.user?.id || Date.now()),
          fullName: resData.user?.name || cleanName,
          email: resData.user?.email || cleanEmail,
          phone: cleanPhone,
          role: 'PARTICIPANT',
          status: 'ACTIVE',
        };
        // Đồng bộ vào local storage
        unifiedUserService.addUser({
          id: newUser.id,
          fullName: newUser.fullName,
          email: newUser.email,
          role: 'PARTICIPANT',
          status: 'ACTIVE',
          contestCount: 0,
          joinedAt: new Date().toISOString().split('T')[0],
        });
        return newUser;
      }

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        throw new Error(errData?.message || 'Email hoặc số điện thoại này đã được sử dụng!');
      }
    } catch (err: unknown) {
      if (err instanceof Error && !err.message.includes('fetch') && err.message !== 'The user aborted a request.') {
        throw err;
      }
    }

    // 2. Fallback nếu Backend chưa mở: Lưu tài khoản Thí sinh vào storage nội bộ
    const allUsers = unifiedUserService.getAllUsers();
    const emailExists = allUsers.some((u) => u.email.toLowerCase() === cleanEmail);
    const phoneExists = Boolean(cleanPhone && allUsers.some((u) => u.id === cleanPhone || (u as unknown as Record<string, unknown>).phone === cleanPhone));

    if (emailExists && phoneExists) {
      throw new Error('Cả email và số điện thoại này đều đã được đăng ký trong hệ thống!');
    }
    if (emailExists) {
      throw new Error('Email này đã được sử dụng!');
    }
    if (phoneExists) {
      throw new Error('Số điện thoại này đã được sử dụng!');
    }

    const localUser: AuthUser = {
      id: `u-${Date.now()}`,
      fullName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      role: 'PARTICIPANT',
      status: 'ACTIVE',
      avatar: null,
      avatarUrl: null,
    };

    unifiedUserService.addUser({
      id: localUser.id,
      fullName: localUser.fullName,
      email: localUser.email,
      role: 'PARTICIPANT',
      status: 'ACTIVE',
      contestCount: 0,
      joinedAt: new Date().toISOString().split('T')[0],
    });

    return localUser;
  },

  /**
   * Đăng nhập: Gửi request trực tiếp đến backend API lấy dữ liệu từ CSDL.
   * Nếu backend chưa mở, fallback kiểm tra danh sách tài khoản đã đăng ký trong hệ thống.
   */
  async login(identifier: string, password?: string): Promise<AuthUser> {
    const cleanId = identifier.trim().toLowerCase();
    const cleanPassword = password?.trim() || '';

    // 1. Thử gửi đến Backend CSDL
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(`${AUTH_API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanId,
          identifier: cleanId,
          password: cleanPassword,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (response.ok) {
        const data = await response.json();
        const userId = data.user?.id ? String(data.user.id) : undefined;
        const existingStoredAvatar = typeof window !== 'undefined' && userId
          ? localStorage.getItem(scopedAvatarKey(data.user?.role, userId))
          : null;
        const finalAvatar = data.user?.avatar || data.user?.avatarUrl || existingStoredAvatar || null;
        const authUser: AuthUser = {
          id: String(data.user?.id || Date.now()),
          fullName: data.user?.name || cleanId,
          email: data.user?.email || cleanId,
          phone: data.user?.phone || '',
          role: (data.user?.role as UserRole) || 'PARTICIPANT',
          status: data.user?.status || 'ACTIVE',
          avatar: finalAvatar,
          avatarUrl: finalAvatar,
          mustChangePassword: Boolean(data.user?.mustChangePassword),
        };
        this.saveSession(authUser, data.accessToken, data.refreshToken);
        return authUser;
      }

      if (response.status === 400 || response.status === 401) {
        throw new Error('Đăng nhập không hợp lệ');
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'Đăng nhập không hợp lệ') {
        throw err;
      }
    }

    // 2. Fallback kiểm tra trong CSDL cục bộ (unified users)
    const allUsers = unifiedUserService.getAllUsers();
    const matched = allUsers.find(
      (u) =>
        u.email.toLowerCase() === cleanId ||
        u.id.toLowerCase() === cleanId ||
        (u.fullName && u.fullName.toLowerCase() === cleanId)
    );

    if (matched) {
      if (matched.status === 'LOCKED') {
        throw new Error('Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Quản trị viên!');
      }

      const storedAvatar = typeof window !== 'undefined'
        ? localStorage.getItem(scopedAvatarKey(matched.role, matched.id))
        : null;
      const finalAvatar = matched.avatar || storedAvatar || null;

      const authUser: AuthUser = {
        id: matched.id,
        fullName: matched.fullName,
        email: matched.email,
        role: matched.role,
        status: matched.status,
        avatar: finalAvatar,
        avatarUrl: finalAvatar,
        mustChangePassword: (matched.role === 'JUDGE' || matched.role === 'ORGANIZER') && !localStorage.getItem(`pwd_changed_${matched.id}`),
      };

      this.saveSession(authUser, `token-${matched.id}`);
      return authUser;
    }

    throw new Error('Đăng nhập không hợp lệ');
  },

  /** Kiểm tra quyền của người dùng hiện tại */
  hasRole(...roles: UserRole[]): boolean {
    const user = this.getCurrentUser();
    if (!user) return false;
    return roles.includes(user.role);
  },

  /**
   * Đổi mật khẩu:
   * Kiểm tra mật khẩu cũ trong CSDL, nếu khớp thì lưu mật khẩu mới.
   */
  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    const user = this.getCurrentUser();
    if (!user) throw new Error('Vui lòng đăng nhập để thực hiện đổi mật khẩu.');

    const validation = validateStrongPassword(newPassword);
    if (!validation.isValid) {
      throw new Error(validation.error || 'Mật khẩu mới không đáp ứng tiêu chuẩn an toàn.');
    }

    if (oldPassword === newPassword) {
      throw new Error('Mật khẩu mới không được trùng với mật khẩu cũ.');
    }

    try {
      const token = this.getToken();
      const response = await fetch(`${AUTH_API_URL}/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          identifier: user.email || user.phone || user.id,
          oldPassword,
          newPassword,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        throw new Error(errData?.message || 'Mật khẩu hiện tại không chính xác!');
      }

      // Đổi mật khẩu thành công: Cập nhật trạng thái mustChangePassword = false
      user.mustChangePassword = false;
      localStorage.setItem(`pwd_changed_${user.id}`, 'true');
      this.saveSession(user, this.getToken() || undefined);
    } catch (err: unknown) {
      if (err instanceof Error) {
        // Nếu lỗi kết nối backend, thông báo lỗi rõ ràng
        if (err.message.includes('fetch') || err.message.includes('Failed to fetch')) {
          throw new Error('Không thể kết nối đến máy chủ MySQL/Backend. Vui lòng kiểm tra lại dịch vụ.');
        }
        throw err;
      }
      throw new Error('Có lỗi xảy ra khi đổi mật khẩu.');
    }
  },

  /**
   * Cập nhật thông tin hồ sơ người dùng:
   * CHỈ CHO PHÉP THAY ĐỔI HỌ VÀ TÊN.
   * Email, Số điện thoại và Chức vụ (role) được giữ nguyên tuyệt đối, không thể thay đổi.
   */
  async updateProfile(data: { fullName?: string; phone?: string; avatar?: string | null }): Promise<AuthUser> {
    const user = this.getCurrentUser();
    if (!user) throw new Error('Vui lòng đăng nhập để thực hiện cập nhật hồ sơ.');

    const updatedUser: AuthUser = {
      ...user,
      fullName: data.fullName !== undefined ? data.fullName.trim() : user.fullName,
      // Email, Số điện thoại và Role giữ nguyên tuyệt đối
      role: user.role,
      email: user.email,
      phone: user.phone,
      avatar: data.avatar !== undefined ? data.avatar : (user.avatar ?? null),
      avatarUrl: data.avatar !== undefined ? data.avatar : (user.avatarUrl ?? null),
    };

    // 1. Gửi lên Backend để cập nhật trong CSDL MySQL thật
    try {
      const token = this.getToken();
      await fetch(`${AUTH_API_URL}/auth/update-profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          identifier: user.email || user.phone || user.id,
          name: updatedUser.fullName,
        }),
      });
    } catch {
      // Backend offline thì tiếp tục lưu đồng bộ phiên cục bộ
    }

    // 2. Cập nhật vào Storage người dùng (gắn theo userId để không rò rỉ giữa các tài khoản)
    const avatarKey = scopedAvatarKey(updatedUser.role, updatedUser.id);
    if (typeof window !== 'undefined') {
      if (updatedUser.avatar) {
        localStorage.setItem(avatarKey, updatedUser.avatar);
      } else {
        localStorage.removeItem(avatarKey);
      }
    }
    this.saveSession(updatedUser, this.getToken() || undefined);

    // Đồng bộ vào unifiedUserService
    unifiedUserService.updateUser(updatedUser.id, {
      fullName: updatedUser.fullName,
      email: updatedUser.email,
      avatar: updatedUser.avatar ?? undefined,
    });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('userNameChanged'));
      window.dispatchEvent(new Event('avatarChanged'));
      window.dispatchEvent(new Event('storage'));
    }

    return updatedUser;
  },

  /** Gửi email chứa mã xác nhận khôi phục mật khẩu tới email người dùng */
  async forgotPassword(email: string): Promise<{ sent: boolean; senderEmail: string; statusMessage: string }> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Vui lòng nhập địa chỉ email hợp lệ.');
    }

    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
    const response = await fetch(`${AUTH_API_URL}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, origin }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.message || 'Không thể gửi email khôi phục mật khẩu.');
    }
    return data as { sent: boolean; senderEmail: string; statusMessage: string };
  },

  /** Xác nhận mã khôi phục và cập nhật mật khẩu mới trực tiếp vào CSDL */
  async resetPassword(payload: {
    email: string;
    code: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<{ message: string }> {
    const cleanEmail = payload.email.trim().toLowerCase();
    const cleanCode = payload.code.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Vui lòng nhập địa chỉ email hợp lệ.');
    }
    if (!cleanCode) {
      throw new Error('Vui lòng nhập mã xác nhận đã gửi tới email của bạn.');
    }
    if (payload.newPassword !== payload.confirmPassword) {
      throw new Error('Mật khẩu mới và nhập lại mật khẩu mới không khớp.');
    }

    const validation = validateStrongPassword(payload.newPassword);
    if (!validation.isValid) {
      throw new Error(validation.error || 'Mật khẩu mới không đáp ứng tiêu chuẩn an toàn.');
    }

    const response = await fetch(`${AUTH_API_URL}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: cleanEmail,
        code: cleanCode,
        newPassword: payload.newPassword,
        confirmPassword: payload.confirmPassword,
      }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.message || 'Không thể đặt lại mật khẩu. Vui lòng kiểm tra mã xác nhận.');
    }
    return {
      message: data?.message || 'Đặt lại mật khẩu mới thành công!',
    };
  },
};
