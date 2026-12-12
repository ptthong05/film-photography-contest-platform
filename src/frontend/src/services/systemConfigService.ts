import { useEffect, useState } from 'react';
import { request } from './apiClient';

export const SYSTEM_CONFIG_STORAGE_KEY = 'filmcontest.system-config.v1';
export const SYSTEM_CONFIG_UPDATED_EVENT = 'filmcontest:system-config-updated';

export interface LegalSectionConfig {
  id: string;
  title: string;
  content: string;
}

export interface TermsPageConfig {
  title: string;
  lastUpdated: string;
  version: string;
  description: string;
  sections: LegalSectionConfig[];
}

export interface PrivacyPageConfig {
  title: string;
  lastUpdated: string;
  version: string;
  description: string;
  dpoEmail: string;
  sections: LegalSectionConfig[];
}

export interface ContactPageConfig {
  title: string;
  subtitle: string;
  hotlineTitle: string;
  hotlineValue: string;
  hotlineSubtext: string;
  supportTitle: string;
  supportEmail: string;
  supportSubtext: string;
  partnerTitle: string;
  partnerEmail: string;
  partnerSubtext: string;
  officeTitle: string;
  officeAddress: string;
  officeSubtext: string;
  workingHours: string;
  hotlineNotice: string;
}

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
  termsPage: TermsPageConfig;
  privacyPage: PrivacyPageConfig;
  contactPage: ContactPageConfig;
}

export const DEFAULT_TERMS_PAGE_CONFIG: TermsPageConfig = {
  title: 'Điều khoản sử dụng dịch vụ',
  lastUpdated: '15/10/2025',
  version: '2.1.0',
  description:
    'Chào mừng bạn đến với FilmContest. Vui lòng đọc kỹ các điều khoản dưới đây trước khi đăng ký tài khoản, gửi tác phẩm dự thi hoặc tham gia tương tác trên nền tảng của chúng tôi.',
  sections: [
    {
      id: 'chap-thuan',
      title: '1. Chấp thuận điều khoản',
      content:
        'Khi truy cập và sử dụng bất kỳ tính năng nào của nền tảng FilmContest, bạn đồng ý tuân thủ toàn bộ các điều khoản, quy chế cuộc thi và chính sách liên quan được công bố trên trang web. Nếu không đồng ý với bất kỳ điều khoản nào, vui lòng ngừng sử dụng dịch vụ ngay lập tức.',
    },
    {
      id: 'tai-khoan',
      title: '2. Tài khoản người dùng & Bảo mật',
      content:
        'Người tham gia cần cung cấp thông tin chính xác, cập nhật khi đăng ký tài khoản. Bạn có trách nhiệm bảo mật mật khẩu và chịu mọi trách nhiệm phát sinh từ các hoạt động diễn ra dưới tài khoản của mình. FilmContest có quyền tạm khóa hoặc chấm dứt tài khoản nếu phát hiện hành vi mạo danh hoặc khai báo gian dối.',
    },
    {
      id: 'tac-pham',
      title: '3. Quy định về tác phẩm ảnh phim dự thi',
      content:
        'Tất cả ảnh gửi tham gia các cuộc thi trên hệ thống bắt buộc phải được chụp bằng máy ảnh cơ/phim quang học (35mm, 120, Large Format, Instant film...). Nghiêm cấm mọi hình thức nộp ảnh tạo bởi AI (trí tuệ nhân tạo tạo sinh) hoặc ảnh chụp kỹ thuật số thuần túy qua filter giả lập phim. Ban tổ chức bảo lưu quyền yêu cầu nộp file scan âm bản hoặc ảnh chụp cuộn film âm bản để đối soát khi cần thiết.',
    },
    {
      id: 'ban-quyen',
      title: '4. Bản quyền tác giả & Quyền sử dụng hình ảnh',
      content:
        'Tác giả dự thi giữ 100% quyền sở hữu trí tuệ và bản quyền đối với tác phẩm của mình. Khi nộp ảnh vào cuộc thi, tác giả cấp cho Ban tổ chức FilmContest quyền sử dụng tác phẩm phi thương mại nhằm mục đích: trưng bày triển lãm, đăng tải vinh danh trên website/mạng xã hội và quảng bá cho cuộc thi (luôn kèm tên tác giả).',
    },
    {
      id: 'cham-diem',
      title: '5. Quy trình chấm điểm & Trao giải',
      content:
        'Hội đồng giám khảo chấm điểm dựa trên tiêu chí nghệ thuật, kỹ thuật phơi sáng và câu chuyện truyền tải. Quyết định cuối cùng của Ban giám khảo và Ban tổ chức là quyết định có hiệu lực cao nhất. Giải thưởng sẽ được trao đúng thể lệ đã công bố sau khi hoàn tất thủ tục xác minh danh tính.',
    },
    {
      id: 'nghiem-cam',
      title: '6. Các hành vi bị nghiêm cấm',
      content:
        'Người dùng không được phép: (a) Sử dụng bot, công cụ tự động để buff lượt bình chọn hoặc tim; (b) Nộp tác phẩm vi phạm thuần phong mỹ tục, pháp luật hiện hành hoặc sao chép của người khác; (c) Quấy rối, công kích các thí sinh hoặc giám khảo khác trên phần bình luận.',
    },
    {
      id: 'trach-nhiem',
      title: '7. Giới hạn trách nhiệm pháp lý',
      content:
        'FilmContest nỗ lực tối đa để duy trì tính liên tục và ổn định của nền tảng, tuy nhiên không chịu trách nhiệm đối với các sự cố bất khả kháng như đường truyền mạng, máy chủ gián đoạn hoặc tổn thất dữ liệu do bên thứ ba gây ra.',
    },
    {
      id: 'thay-doi',
      title: '8. Sửa đổi điều khoản',
      content:
        'Chúng tôi có thể cập nhật các điều khoản này theo thời gian để phù hợp với định hướng phát triển và quy định pháp luật. Mọi thay đổi lớn sẽ được thông báo trên trang chủ và gửi email thông báo tới thành viên.',
    },
  ],
};

export const DEFAULT_PRIVACY_PAGE_CONFIG: PrivacyPageConfig = {
  title: 'Chính sách bảo mật thông tin',
  lastUpdated: '15/10/2025',
  version: '2.0.4',
  description:
    'FilmContest cam kết tôn trọng và bảo vệ tối đa quyền riêng tư cùng thông tin cá nhân của các nhiếp ảnh gia và khách truy cập. Chính sách này giải thích cách chúng tôi thu thập, sử dụng và bảo mật dữ liệu của bạn.',
  dpoEmail: 'privacy@filmcontest.vn',
  sections: [
    {
      id: 'thu-thap-du-lieu',
      title: '1. Thông tin chúng tôi thu thập',
      content:
        'Chúng tôi thu thập các thông tin bạn cung cấp trực tiếp khi đăng ký tài khoản (Họ tên, Email, Số điện thoại, Địa chỉ nhận giải thưởng) và thông tin tác phẩm nộp dự thi (Tên tác phẩm, cuộn film sử dụng, dòng máy ảnh, thông số chụp và câu chuyện đi kèm). Hệ thống cũng ghi nhận thông số kỹ thuật như địa chỉ IP, trình duyệt và nhật ký hoạt động nhằm mục đích phòng chống gian lận bình chọn.',
    },
    {
      id: 'muc-dich-su-dung',
      title: '2. Mục đích xử lý thông tin',
      content:
        'Thông tin thu thập được dùng cho các mục đích: (a) Quản lý tài khoản và định danh thí sinh; (b) Tổ chức chấm giải, công bố kết quả và trao giải thưởng; (c) Liên hệ hỗ trợ kỹ thuật và giải đáp thắc mắc; (d) Gửi thông báo về các cuộc thi mới hoặc sự kiện cộng đồng (bạn có thể hủy đăng ký bất cứ lúc nào).',
    },
    {
      id: 'bao-ve-anh-va-exif',
      title: '3. Bảo mật tác phẩm ảnh & Dữ liệu Exif',
      content:
        'Tất cả file ảnh scan phim gốc được lưu trữ trên hạ tầng điện toán đám mây bảo mật có mã hóa. Chúng tôi không chia sẻ file ảnh gốc độ phân giải in ấn cho bất kỳ bên thứ ba thương mại nào nếu không có sự đồng thuận bằng văn bản của tác giả. Dữ liệu metadata (film stock, máy ảnh) được công khai nhằm mục đích học hỏi trong cộng đồng analog.',
    },
    {
      id: 'chia-se-ben-thu-ba',
      title: '4. Chia sẻ thông tin với bên thứ ba',
      content:
        'FilmContest tuyệt đối không bán hoặc trao đổi dữ liệu cá nhân của người dùng cho bên tiếp thị thứ ba. Chúng tôi chỉ chia sẻ thông tin hạn chế cho các đơn vị vận chuyển (để gửi tặng phẩm/giải thưởng) hoặc khi có yêu cầu hợp pháp từ cơ quan thực thi pháp luật.',
    },
    {
      id: 'an-ninh-du-lieu',
      title: '5. An toàn và An ninh dữ liệu',
      content:
        'Toàn bộ kết nối giữa trình duyệt của bạn và hệ thống được mã hóa bằng giao thức SSL/TLS chuẩn ngân hàng. Mật khẩu người dùng được băm (hash) bằng thuật toán an toàn một chiều và đội ngũ kỹ thuật thường xuyên quét lỗ hổng bảo mật.',
    },
    {
      id: 'quyen-nguoi-dung',
      title: '6. Quyền của người dùng đối với dữ liệu',
      content:
        'Bạn có quyền truy cập, chỉnh sửa hoặc yêu cầu xóa vĩnh viễn tài khoản và thông tin cá nhân của mình bất kỳ lúc nào thông qua trang Cài đặt tài khoản hoặc gửi yêu cầu tới ban quản trị qua email privacy@filmcontest.vn.',
    },
    {
      id: 'cookie-va-tracking',
      title: '7. Chính sách Cookie',
      content:
        'Chúng tôi sử dụng cookie cơ bản để duy trì phiên đăng nhập và ghi nhớ tùy chọn giao diện (như câu hỏi FAQ đã xem, chủ đề giao diện). Bạn có thể cấu hình trình duyệt để từ chối cookie, tuy nhiên một số tính năng có thể hoạt động không tối ưu.',
    },
  ],
};

export const DEFAULT_CONTACT_PAGE_CONFIG: ContactPageConfig = {
  title: 'Liên hệ & Trung tâm Hỗ trợ',
  subtitle:
    'Đội ngũ FilmContest luôn sẵn sàng lắng nghe, giải đáp thắc mắc về thể lệ cuộc thi, hỗ trợ kỹ thuật nộp bài và kết nối hợp tác tài trợ.',
  hotlineTitle: 'Hotline Hỗ trợ thí sinh',
  hotlineValue: '1900 6868 - (028) 3822 9999',
  hotlineSubtext: 'Hoạt động 8:30 - 18:00 (Thứ 2 đến Thứ 7)',
  supportTitle: 'Email Hỗ trợ kỹ thuật',
  supportEmail: 'support@filmcontest.vn',
  supportSubtext: 'Phản hồi trong vòng 2 - 4 giờ làm việc',
  partnerTitle: 'Hợp tác & Tài trợ',
  partnerEmail: 'partner@filmcontest.vn',
  partnerSubtext: 'Dành cho các thương hiệu film, lab tráng và bảo trợ truyền thông',
  officeTitle: 'Văn phòng chính',
  officeAddress: 'Tầng 6, Creative Arts Tower, 128 Nguyễn Đình Chiểu, Q.3, TP.HCM',
  officeSubtext: 'Chi nhánh Hà Nội: 45 Tràng Tiền, Q. Hoàn Kiếm, Hà Nội',
  workingHours: 'Thứ 2 - Thứ 7: 08:30 - 18:00 (Nghỉ Chủ nhật & Ngày lễ)',
  hotlineNotice:
    'Trong các ngày cuối cùng nhận bài của cuộc thi, đường dây hotline sẽ mở hỗ trợ thêm tới 21:00 để hỗ trợ thí sinh tải bài dự thi.',
};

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
  termsPage: DEFAULT_TERMS_PAGE_CONFIG,
  privacyPage: DEFAULT_PRIVACY_PAGE_CONFIG,
  contactPage: DEFAULT_CONTACT_PAGE_CONFIG,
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

function normalizeSections(raw: unknown, fallback: LegalSectionConfig[]): LegalSectionConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  const cleaned = raw
    .filter((item): item is Partial<LegalSectionConfig> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: pickString(item.id, `section-${idx + 1}`),
      title: typeof item.title === 'string' ? item.title.trim() : `Mục ${idx + 1}`,
      content: typeof item.content === 'string' ? item.content.trim() : '',
    }))
    .filter((item) => item.title.length > 0 || item.content.length > 0);
  return cleaned.length > 0 ? cleaned : fallback;
}

function normalizeTermsPage(raw: unknown): TermsPageConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_TERMS_PAGE_CONFIG;
  const s = raw as Partial<TermsPageConfig>;
  return {
    title: pickString(s.title, DEFAULT_TERMS_PAGE_CONFIG.title),
    lastUpdated: pickString(s.lastUpdated, DEFAULT_TERMS_PAGE_CONFIG.lastUpdated),
    version: pickString(s.version, DEFAULT_TERMS_PAGE_CONFIG.version),
    description: typeof s.description === 'string' ? s.description.trim() : DEFAULT_TERMS_PAGE_CONFIG.description,
    sections: normalizeSections(s.sections, DEFAULT_TERMS_PAGE_CONFIG.sections),
  };
}

function normalizePrivacyPage(raw: unknown): PrivacyPageConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_PRIVACY_PAGE_CONFIG;
  const s = raw as Partial<PrivacyPageConfig>;
  return {
    title: pickString(s.title, DEFAULT_PRIVACY_PAGE_CONFIG.title),
    lastUpdated: pickString(s.lastUpdated, DEFAULT_PRIVACY_PAGE_CONFIG.lastUpdated),
    version: pickString(s.version, DEFAULT_PRIVACY_PAGE_CONFIG.version),
    description: typeof s.description === 'string' ? s.description.trim() : DEFAULT_PRIVACY_PAGE_CONFIG.description,
    dpoEmail: pickString(s.dpoEmail, DEFAULT_PRIVACY_PAGE_CONFIG.dpoEmail),
    sections: normalizeSections(s.sections, DEFAULT_PRIVACY_PAGE_CONFIG.sections),
  };
}

function normalizeContactPage(raw: unknown): ContactPageConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_CONTACT_PAGE_CONFIG;
  const s = raw as Partial<ContactPageConfig>;
  return {
    title: pickString(s.title, DEFAULT_CONTACT_PAGE_CONFIG.title),
    subtitle: typeof s.subtitle === 'string' ? s.subtitle.trim() : DEFAULT_CONTACT_PAGE_CONFIG.subtitle,
    hotlineTitle: pickString(s.hotlineTitle, DEFAULT_CONTACT_PAGE_CONFIG.hotlineTitle),
    hotlineValue: pickString(s.hotlineValue, DEFAULT_CONTACT_PAGE_CONFIG.hotlineValue),
    hotlineSubtext: typeof s.hotlineSubtext === 'string' ? s.hotlineSubtext.trim() : DEFAULT_CONTACT_PAGE_CONFIG.hotlineSubtext,
    supportTitle: pickString(s.supportTitle, DEFAULT_CONTACT_PAGE_CONFIG.supportTitle),
    supportEmail: pickString(s.supportEmail, DEFAULT_CONTACT_PAGE_CONFIG.supportEmail),
    supportSubtext: typeof s.supportSubtext === 'string' ? s.supportSubtext.trim() : DEFAULT_CONTACT_PAGE_CONFIG.supportSubtext,
    partnerTitle: pickString(s.partnerTitle, DEFAULT_CONTACT_PAGE_CONFIG.partnerTitle),
    partnerEmail: pickString(s.partnerEmail, DEFAULT_CONTACT_PAGE_CONFIG.partnerEmail),
    partnerSubtext: typeof s.partnerSubtext === 'string' ? s.partnerSubtext.trim() : DEFAULT_CONTACT_PAGE_CONFIG.partnerSubtext,
    officeTitle: pickString(s.officeTitle, DEFAULT_CONTACT_PAGE_CONFIG.officeTitle),
    officeAddress: pickString(s.officeAddress, DEFAULT_CONTACT_PAGE_CONFIG.officeAddress),
    officeSubtext: typeof s.officeSubtext === 'string' ? s.officeSubtext.trim() : DEFAULT_CONTACT_PAGE_CONFIG.officeSubtext,
    workingHours: pickString(s.workingHours, DEFAULT_CONTACT_PAGE_CONFIG.workingHours),
    hotlineNotice: typeof s.hotlineNotice === 'string' ? s.hotlineNotice.trim() : DEFAULT_CONTACT_PAGE_CONFIG.hotlineNotice,
  };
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
    termsPage: normalizeTermsPage(source.termsPage),
    privacyPage: normalizePrivacyPage(source.privacyPage),
    contactPage: normalizeContactPage(source.contactPage),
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
