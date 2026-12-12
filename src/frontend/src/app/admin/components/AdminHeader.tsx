import { useState, useEffect, useCallback, type ReactNode } from 'react';
import { Bell, ChevronDown, Clock, House, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import type { AdminView } from './AdminSidebar';
import { readAdminDemoProfile } from '../views/ProfileView';
import { authService } from '../../../services/authService';
import {
  adminOperationsService,
  type AdminNotification,
  type AdminNotificationType,
} from '../../../services/adminOperationsService';
import { formatRelativeTime } from '../../../utils/formatRelativeTime';
import { parseNotificationContent, resolveAdminNotificationView } from '../../../services/notificationService';

// Backend NotificationResponse chỉ có type/message/createdAt/isRead — tiêu đề suy từ type.
const NOTIF_TITLES: Record<AdminNotificationType, string> = {
  ASSIGNMENT: 'Phân công chấm thi',
  DEADLINE: 'Nhắc hạn chấm thi',
  NEW_SUBMISSION: 'Bài dự thi mới',
  CRITERIA_UPDATE: 'Cập nhật tiêu chí chấm',
  SYSTEM_MESSAGE: 'Thông báo từ Quản trị viên',
};

// Tiêu đề và mô tả của các màn hình Admin.
const ADMIN_PAGE_INFO: Record<AdminView, { title: string; description: string }> = {
  dashboard: {
    title: '1. Tổng quan',
    description: 'Theo dõi hoạt động và thống kê cuộc thi nhiếp ảnh phim',
  },
  users: {
    title: '2. Quản lý người dùng',
    description: 'Quản lý tài khoản, phân quyền và trạng thái người dùng',
  },
  contests: {
    title: '3. Quản lý cuộc thi',
    description: 'Theo dõi danh sách, cấu hình và trạng thái cuộc thi',
  },
  submissions: {
    title: '4. Quản lý bài dự thi',
    description: 'Theo dõi và xem tình trạng các bài dự thi',
  },
  events: {
    title: '5. Quản lý sự kiện',
    description: 'Tạo, chỉnh sửa sự kiện hiển thị trên Trang chủ và theo dõi thư mời đăng ký',
  },
  archive: {
    title: '6. Kho dữ liệu',
    description: 'Lưu trữ và tra cứu các bài dự thi đạt giải',
  },
  'ai-settings': {
    title: '7. Cấu hình AI',
    description: 'Thiết lập các tính năng AI hỗ trợ quản lý cuộc thi',
  },
  settings: {
    title: '8. Cài đặt hệ thống',
    description: 'Quản lý cấu hình chung và nội dung Trang chủ của nền tảng',
  },
  logs: {
    title: '9. Nhật ký log',
    description: 'Theo dõi các hoạt động trong hệ thống',
  },
  profile: {
    title: '10. Hồ sơ cá nhân',
    description: 'Quản lý thông tin tài khoản của bạn',
  },
};

export interface AdminHeaderProps {
  activeView: AdminView;
  actions?: ReactNode;
  className?: string;
  overrideTitle?: string;
  overrideDescription?: string;
  adminName?: string;
  onNavigate?: (view: AdminView) => void;
}

function getInitials(name: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'A';
  return clean.slice(0, 1).toUpperCase();
}

export function AdminHeader({
  activeView,
  actions,
  className = '',
  overrideTitle,
  overrideDescription,
  adminName,
  onNavigate,
}: AdminHeaderProps) {
  const { title: defaultTitle, description: defaultDescription } = ADMIN_PAGE_INFO[activeView];
  const title = overrideTitle ?? defaultTitle;
  const description = overrideDescription ?? defaultDescription;

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  // Thông báo thật từ GET /api/admin/notifications (P5). Trạng thái đã đọc do
  // server quản lý qua field isRead — không còn dữ liệu cứng hay localStorage.
  // Hiện chưa có producer nào gửi thông báo cho admin nên danh sách rỗng là
  // kết quả đúng kỳ vọng, UI hiện "Chưa có thông báo".
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [notifLoading, setNotifLoading] = useState(true);
  const [notifError, setNotifError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setNotifLoading(true);
    setNotifError(null);
    try {
      setNotifications(await adminOperationsService.getNotifications());
    } catch (err) {
      setNotifError(err instanceof Error ? err.message : 'Không tải được thông báo');
    } finally {
      setNotifLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    const onRefresh = () => {
      void loadNotifications();
    };
    const timer = window.setInterval(onRefresh, 30000);
    window.addEventListener('notificationsChanged', onRefresh);
    window.addEventListener('authChanged', onRefresh);
    window.addEventListener('entrySubmitted', onRefresh);
    window.addEventListener('filmcontest:submissions-updated', onRefresh);
    window.addEventListener('filmcontest:registrations-updated', onRefresh);
    window.addEventListener('filmcontest:contests-updated', onRefresh);
    window.addEventListener('focus', onRefresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('notificationsChanged', onRefresh);
      window.removeEventListener('authChanged', onRefresh);
      window.removeEventListener('entrySubmitted', onRefresh);
      window.removeEventListener('filmcontest:submissions-updated', onRefresh);
      window.removeEventListener('filmcontest:registrations-updated', onRefresh);
      window.removeEventListener('filmcontest:contests-updated', onRefresh);
      window.removeEventListener('focus', onRefresh);
    };
  }, [loadNotifications]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  // Lấy thông tin admin từ profile đã lưu và đồng bộ tức thì khi có cập nhật
  const [profile, setProfile] = useState(() => readAdminDemoProfile());
  const displayName = adminName ?? profile.fullName ?? 'Nguyễn Văn B';
  const avatarUrl = profile.avatarDataUrl;

  useEffect(() => {
    const handleProfileSync = () => {
      setProfile(readAdminDemoProfile());
    };
    window.addEventListener('adminProfileUpdated', handleProfileSync);
    window.addEventListener('userNameChanged', handleProfileSync);
    window.addEventListener('storage', handleProfileSync);
    return () => {
      window.removeEventListener('adminProfileUpdated', handleProfileSync);
      window.removeEventListener('userNameChanged', handleProfileSync);
      window.removeEventListener('storage', handleProfileSync);
    };
  }, []);

  const handleUserMenuAction = (action: () => void) => {
    setIsUserMenuOpen(false);
    action();
  };

  const markAllRead = async () => {
    try {
      await adminOperationsService.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch {
      setNotifError('Không đánh dấu đã đọc được. Thử lại sau.');
    }
  };

  const markItemRead = async (id: string) => {
    const target = notifications.find((n) => n.id === id);
    if (!target || target.isRead) return;
    try {
      const updated = await adminOperationsService.markNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? updated : n)));
    } catch {
      setNotifError('Không đánh dấu đã đọc được. Thử lại sau.');
    }
  };

  return (
    <header
      className={`sticky top-0 z-30 flex flex-col gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-xs px-5 py-4 shadow-xs sm:flex-row sm:items-center sm:justify-between lg:px-7 ${className}`}
    >
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-[#0B356B]">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-3 sm:gap-4 sm:justify-end">
        {actions != null && (
          <div className="flex items-center gap-2">
            {actions}
          </div>
        )}

        {/* Chuông thông báo */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setIsNotifOpen((v) => !v);
              setIsUserMenuOpen(false);
            }}
            className="relative cursor-pointer rounded-full p-2 text-blue-700 transition hover:bg-blue-50"
            aria-label={`Thông báo (${unreadCount} chưa đọc)`}
            aria-expanded={isNotifOpen}
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-sm">
                {unreadCount}
              </span>
            )}
          </button>

          {isNotifOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsNotifOpen(false)}
                aria-hidden="true"
              />
              <div
                className="absolute right-0 z-50 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl"
                role="region"
                aria-label="Hộp thông báo quản trị"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 px-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800 text-sm">Thông báo hệ thống</span>
                    {unreadCount > 0 && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                        {unreadCount} mới
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void markAllRead()}
                      className="cursor-pointer text-xs font-medium text-blue-600 hover:text-blue-800"
                    >
                      Đã đọc
                    </button>
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 py-1">
                  {notifLoading && (
                    <p className="px-2 py-4 text-center text-xs text-slate-500" role="status">
                      Đang tải thông báo...
                    </p>
                  )}
                  {!notifLoading && notifError && (
                    <div className="px-2 py-3 text-center" role="alert">
                      <p className="text-xs text-rose-600">{notifError}</p>
                      <button
                        type="button"
                        onClick={() => void loadNotifications()}
                        className="mt-1.5 cursor-pointer text-xs font-semibold text-blue-600 hover:text-blue-800"
                      >
                        Thử lại
                      </button>
                    </div>
                  )}
                  {!notifLoading && !notifError && notifications.length === 0 && (
                    <p className="px-2 py-4 text-center text-xs text-slate-500" role="status">
                      Chưa có thông báo
                    </p>
                  )}
                  {!notifLoading && notifications.map((notif) => {
                    const isRead = notif.isRead;
                    const isSubmission = notif.type === 'NEW_SUBMISSION';
                    const parsed = parseNotificationContent(
                      notif.message,
                      NOTIF_TITLES[notif.type] ?? 'Thông báo',
                    );
                    return (
                      <div
                        key={notif.id}
                        onClick={() => {
                          void markItemRead(notif.id);
                          const targetView = resolveAdminNotificationView(notif);
                          if (targetView && onNavigate) {
                            setIsNotifOpen(false);
                            onNavigate(targetView);
                          }
                        }}
                        className={`flex items-start gap-3 p-2.5 rounded-lg cursor-pointer transition ${
                          isRead ? 'opacity-60 bg-white hover:bg-slate-50' : 'bg-blue-50/40 hover:bg-blue-50'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                            isSubmission
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-blue-100 text-blue-600'
                          }`}
                        >
                          {isSubmission ? <Bell size={15} /> : <ShieldCheck size={15} />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className={`text-xs font-semibold ${isRead ? 'text-slate-600' : 'text-slate-800'}`}>
                            {parsed.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">{parsed.content}</p>
                          <span className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                            <Clock size={11} /> {formatRelativeTime(notif.createdAt)}
                          </span>
                        </div>
                        {!isRead && (
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label="Chưa đọc" />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-slate-100 pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setIsNotifOpen(false);
                      onNavigate?.('logs');
                    }}
                    className="w-full rounded-lg py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
                  >
                    Xem tất cả trong Nhật ký log
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Khối Người dùng: Avatar + Tên + Chức vụ + Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setIsUserMenuOpen((value) => !value);
              setIsNotifOpen(false);
            }}
            aria-expanded={isUserMenuOpen}
            className="flex cursor-pointer items-center gap-3 text-left rounded-xl p-1 hover:bg-slate-50 transition"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt="Ảnh đại diện"
                className="h-10 w-10 shrink-0 rounded-full object-cover shadow-sm border border-slate-200"
              />
            ) : (
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 font-semibold text-sm text-white shadow-sm"
                aria-hidden="true"
              >
                {getInitials(displayName)}
              </span>
            )}

            <div className="hidden sm:block">
              <p className="text-sm font-semibold text-slate-800 leading-tight">{displayName}</p>
              <p className="text-xs text-slate-500 leading-tight">Quản trị viên</p>
            </div>
            <ChevronDown className="hidden h-4 w-4 text-slate-500 sm:block" />
          </button>

          {isUserMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsUserMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                className="absolute right-0 z-50 mt-2 w-48 rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl animate-in fade-in"
                role="menu"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleUserMenuAction(() => onNavigate?.('profile'))}
                  className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-700 transition"
                >
                  <UserRound className="h-4 w-4" />
                  <span>Hồ sơ cá nhân</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleUserMenuAction(() => { window.location.hash = '#/'; })}
                  className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-blue-700 transition"
                >
                  <House className="h-4 w-4" />
                  <span>Về trang chủ</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    handleUserMenuAction(() => {
                      authService.logout();
                      window.location.hash = '#/';
                    })
                  }
                  className="flex w-full cursor-pointer items-center gap-2.5 px-3.5 py-2 text-sm text-rose-600 hover:bg-rose-50 transition border-t border-slate-100"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
