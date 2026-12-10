import { useEffect, useState } from 'react';
import { request } from './apiClient';

export const SYSTEM_CONFIG_STORAGE_KEY = 'filmcontest.system-config.v1';
export const SYSTEM_CONFIG_UPDATED_EVENT = 'filmcontest:system-config-updated';

export interface SystemConfig {
  platformName: string;
  description: string;
  supportEmail: string;
  logoDataUrl: string | null;
  language: 'vi' | 'en';
  timezone: 'Asia/Ho_Chi_Minh' | 'Asia/Bangkok' | 'UTC';
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  pageSize: 10 | 20 | 50;
  requireTwoFactor: boolean;
  idleMinutes: 15 | 30 | 60;
  allowMultipleDevices: boolean;
  notifyUserRegistration: boolean;
  notifyContestPublished: boolean;
  notifySecurityEvents: boolean;
}

export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  platformName: 'FilmContest',
  description: 'Nền tảng tổ chức và quản lý cuộc thi nhiếp ảnh phim tích hợp AI',
  supportEmail: 'admin@filmcontest.vn',
  logoDataUrl: null,
  language: 'vi',
  timezone: 'Asia/Ho_Chi_Minh',
  dateFormat: 'DD/MM/YYYY',
  pageSize: 20,
  requireTwoFactor: true,
  idleMinutes: 30,
  allowMultipleDevices: false,
  notifyUserRegistration: true,
  notifyContestPublished: true,
  notifySecurityEvents: true,
};

function pickString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function pickLogoDataUrl(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function pickBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Chuẩn hóa dữ liệu cấu hình nhận từ API hoặc cache trình duyệt. */
export function normalizeSystemConfig(raw: unknown): SystemConfig {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_SYSTEM_CONFIG;
  }
  const source = raw as Partial<Record<keyof SystemConfig, unknown>>;
  return {
    platformName: pickString(source.platformName, DEFAULT_SYSTEM_CONFIG.platformName),
    description: typeof source.description === 'string'
      ? source.description.trim()
      : DEFAULT_SYSTEM_CONFIG.description,
    supportEmail: pickString(source.supportEmail, DEFAULT_SYSTEM_CONFIG.supportEmail),
    logoDataUrl: pickLogoDataUrl(source.logoDataUrl),
    language: source.language === 'en' ? 'en' : 'vi',
    timezone:
      source.timezone === 'Asia/Bangkok' || source.timezone === 'UTC'
        ? source.timezone
        : 'Asia/Ho_Chi_Minh',
    dateFormat:
      source.dateFormat === 'MM/DD/YYYY' || source.dateFormat === 'YYYY-MM-DD'
        ? source.dateFormat
        : 'DD/MM/YYYY',
    pageSize: source.pageSize === 10 || source.pageSize === 50 ? source.pageSize : 20,
    requireTwoFactor: pickBoolean(source.requireTwoFactor, DEFAULT_SYSTEM_CONFIG.requireTwoFactor),
    idleMinutes: source.idleMinutes === 15 || source.idleMinutes === 60 ? source.idleMinutes : 30,
    allowMultipleDevices: pickBoolean(
      source.allowMultipleDevices,
      DEFAULT_SYSTEM_CONFIG.allowMultipleDevices,
    ),
    notifyUserRegistration: pickBoolean(
      source.notifyUserRegistration,
      DEFAULT_SYSTEM_CONFIG.notifyUserRegistration,
    ),
    notifyContestPublished: pickBoolean(
      source.notifyContestPublished,
      DEFAULT_SYSTEM_CONFIG.notifyContestPublished,
    ),
    notifySecurityEvents: pickBoolean(
      source.notifySecurityEvents,
      DEFAULT_SYSTEM_CONFIG.notifySecurityEvents,
    ),
  };
}

/** Cập nhật tiêu đề tab trình duyệt theo tên hệ thống hiện hành. */
export function applyDocumentTitle(config: SystemConfig): void {
  if (typeof document === 'undefined') {
    return;
  }
  const brand = config.platformName.trim() || DEFAULT_SYSTEM_CONFIG.platformName;
  document.title = `${brand} — Nền tảng Cuộc thi Nhiếp ảnh Phim`;
}

/** Đọc cấu hình đã cache trên trình duyệt (dùng để render tức thì trước khi API phản hồi). */
export function getCachedSystemConfig(): SystemConfig {
  if (typeof window === 'undefined') {
    return DEFAULT_SYSTEM_CONFIG;
  }
  try {
    const raw = window.localStorage.getItem(SYSTEM_CONFIG_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_SYSTEM_CONFIG;
    }
    return normalizeSystemConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_SYSTEM_CONFIG;
  }
}

function persistAndBroadcast(config: SystemConfig): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SYSTEM_CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Bỏ qua khi quota trình duyệt đầy.
    }
    window.dispatchEvent(new CustomEvent<SystemConfig>(SYSTEM_CONFIG_UPDATED_EVENT, { detail: config }));
  }
  applyDocumentTitle(config);
}

let inflightFetch: Promise<SystemConfig> | null = null;

/** Tải cấu hình thật từ CSDL qua endpoint công khai /api/system-config. */
export async function fetchSystemConfig(force = false): Promise<SystemConfig> {
  if (!force && inflightFetch) {
    return inflightFetch;
  }
  const job = request<SystemConfig>('/system-config')
    .then((data) => {
      const normalized = normalizeSystemConfig(data);
      persistAndBroadcast(normalized);
      return normalized;
    })
    .catch(() => {
      const fallback = getCachedSystemConfig();
      applyDocumentTitle(fallback);
      return fallback;
    })
    .finally(() => {
      if (inflightFetch === job) {
        inflightFetch = null;
      }
    });
  inflightFetch = job;
  return job;
}

/** Lưu cấu hình vào MySQL và đồng bộ tức thì tới toàn bộ giao diện đang mở. */
export async function saveSystemConfig(next: SystemConfig): Promise<SystemConfig> {
  const payload = normalizeSystemConfig(next);
  const saved = await request<SystemConfig>('/admin/system-config', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  const normalized = normalizeSystemConfig(saved);
  persistAndBroadcast(normalized);
  return normalized;
}

/**
 * Hook đọc cấu hình hệ thống dùng chung cho Home, Admin, Ban tổ chức, Thí sinh và Giám khảo.
 * Tự động cập nhật ngay khi Admin lưu cấu hình mới hoặc ở tab trình duyệt khác.
 */
export function useSystemConfig(): SystemConfig {
  const [config, setConfig] = useState<SystemConfig>(() => {
    const cached = getCachedSystemConfig();
    applyDocumentTitle(cached);
    return cached;
  });

  useEffect(() => {
    let active = true;
    void fetchSystemConfig().then((latest) => {
      if (active) {
        setConfig(latest);
      }
    });

    const handleUpdated = (event: Event) => {
      const custom = event as CustomEvent<SystemConfig>;
      if (custom.detail) {
        const normalized = normalizeSystemConfig(custom.detail);
        setConfig(normalized);
        applyDocumentTitle(normalized);
      } else {
        setConfig(getCachedSystemConfig());
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === SYSTEM_CONFIG_STORAGE_KEY && event.newValue) {
        try {
          const normalized = normalizeSystemConfig(JSON.parse(event.newValue));
          setConfig(normalized);
          applyDocumentTitle(normalized);
        } catch {
          // Bỏ qua dữ liệu hỏng.
        }
      }
    };

    window.addEventListener(SYSTEM_CONFIG_UPDATED_EVENT, handleUpdated);
    window.addEventListener('storage', handleStorage);
    return () => {
      active = false;
      window.removeEventListener(SYSTEM_CONFIG_UPDATED_EVENT, handleUpdated);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return config;
}
