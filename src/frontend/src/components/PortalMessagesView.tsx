import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCheck,
  ClipboardCheck,
  ImagePlus,
  ListChecks,
  Mail,
  Megaphone,
  type LucideIcon,
} from 'lucide-react';
import { authService } from '../services/authService';
import {
  NOTIFICATION_TYPE_TITLES,
  notificationService,
  parseNotificationContent,
  type UserNotification,
  type UserNotificationType,
} from '../services/notificationService';
import { formatRelativeTime } from '../utils/formatRelativeTime';

const TYPE_CONFIG: Record<UserNotificationType, { icon: LucideIcon; className: string }> = {
  ASSIGNMENT: { icon: ClipboardCheck, className: 'bg-blue-50 text-blue-600' },
  DEADLINE: { icon: CalendarClock, className: 'bg-orange-50 text-orange-600' },
  NEW_SUBMISSION: { icon: ImagePlus, className: 'bg-indigo-50 text-indigo-600' },
  CRITERIA_UPDATE: { icon: ListChecks, className: 'bg-emerald-50 text-emerald-600' },
  SYSTEM_MESSAGE: { icon: Megaphone, className: 'bg-violet-50 text-violet-600' },
};

interface PortalMessagesViewProps {
  notifications?: UserNotification[];
  onReload?: () => void | Promise<void>;
  onNavigateNotification?: (item: UserNotification) => boolean | void;
  canNavigateNotification?: (item: UserNotification) => boolean;
}

export function PortalMessagesView({
  notifications: externalNotifications,
  onReload,
  onNavigateNotification,
  canNavigateNotification,
}: PortalMessagesViewProps) {
  const isControlled = externalNotifications !== undefined;
  const [internalNotifications, setInternalNotifications] = useState<UserNotification[]>([]);
  const [isLoading, setIsLoading] = useState(!isControlled);
  const [filterMode, setFilterMode] = useState<'ALL' | 'UNREAD'>('ALL');
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInternal = useCallback(async () => {
    if (isControlled) return;
    if (!authService.getToken()) {
      setInternalNotifications([]);
      setIsLoading(false);
      return;
    }
    try {
      const list = await notificationService.getMyNotifications();
      setInternalNotifications(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được danh sách tin nhắn.');
    } finally {
      setIsLoading(false);
    }
  }, [isControlled]);

  useEffect(() => {
    if (isControlled) return;
    void loadInternal();
    const onRefresh = () => {
      void loadInternal();
    };
    window.addEventListener('notificationsChanged', onRefresh);
    window.addEventListener('authChanged', onRefresh);
    window.addEventListener('entrySubmitted', onRefresh);
    window.addEventListener('filmcontest:submissions-updated', onRefresh);
    window.addEventListener('filmcontest:registrations-updated', onRefresh);
    window.addEventListener('contestRegistrationChanged', onRefresh);
    window.addEventListener('filmcontest:contests-updated', onRefresh);
    window.addEventListener('assignmentChanged', onRefresh);
    window.addEventListener('focus', onRefresh);
    return () => {
      window.removeEventListener('notificationsChanged', onRefresh);
      window.removeEventListener('authChanged', onRefresh);
      window.removeEventListener('entrySubmitted', onRefresh);
      window.removeEventListener('filmcontest:submissions-updated', onRefresh);
      window.removeEventListener('filmcontest:registrations-updated', onRefresh);
      window.removeEventListener('contestRegistrationChanged', onRefresh);
      window.removeEventListener('filmcontest:contests-updated', onRefresh);
      window.removeEventListener('assignmentChanged', onRefresh);
      window.removeEventListener('focus', onRefresh);
    };
  }, [isControlled, loadInternal]);

  const notifications = isControlled ? externalNotifications : internalNotifications;
  const unreadCount = notifications.filter((item) => !item.isRead).length;
  const visibleItems = filterMode === 'UNREAD'
    ? notifications.filter((item) => !item.isRead)
    : notifications;

  const refreshParentOrSelf = async () => {
    if (onReload) {
      await onReload();
    } else {
      await loadInternal();
    }
  };

  const handleMarkAllRead = async () => {
    setIsUpdating(true);
    setError(null);
    try {
      await notificationService.markAllRead();
      await refreshParentOrSelf();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đánh dấu tất cả đã đọc.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    setError(null);
    try {
      await notificationService.markRead(id);
      await refreshParentOrSelf();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đã đọc.');
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <Mail className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#0B356B]">Tất cả tin nhắn & thông báo</h2>
            <p className="text-xs text-slate-500">
              {unreadCount > 0 ? `Bạn có ${unreadCount} thông báo chưa đọc` : 'Bạn đã đọc hết thông báo'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setFilterMode('ALL')}
              className={`rounded-md px-3 py-1.5 transition cursor-pointer ${
                filterMode === 'ALL' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tất cả ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('UNREAD')}
              className={`rounded-md px-3 py-1.5 transition cursor-pointer ${
                filterMode === 'UNREAD' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Chưa đọc ({unreadCount})
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            disabled={unreadCount === 0 || isUpdating}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4 text-blue-600" />
            Đánh dấu tất cả đã đọc
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      {isLoading ? (
        <p className="py-12 text-center text-sm text-slate-500">Đang tải thông báo...</p>
      ) : visibleItems.length === 0 ? (
        <div className="py-14 text-center space-y-2">
          <Mail className="mx-auto h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">
            {filterMode === 'UNREAD' ? 'Không có tin nhắn chưa đọc' : 'Bạn chưa có tin nhắn hay thông báo nào'}
          </p>
          <p className="text-xs text-slate-500">
            Các thông báo từ Quản trị viên, đơn đăng ký, bài dự thi và nhắc hạn sẽ tự động hiển thị tại đây.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {visibleItems.map((item) => {
            const config = TYPE_CONFIG[item.type] ?? TYPE_CONFIG.SYSTEM_MESSAGE;
            const Icon = config.icon;
            const parsed = parseNotificationContent(
              item.message,
              NOTIFICATION_TYPE_TITLES[item.type] ?? 'Thông báo',
            );
            const canMarkRead = !item.isRead;
            const hasTarget = Boolean(canNavigateNotification?.(item));
            const clickable = canMarkRead || hasTarget;
            return (
              <li
                key={item.id}
                onClick={clickable ? () => {
                  if (canMarkRead) {
                    void handleMarkRead(item.id);
                  }
                  onNavigateNotification?.(item);
                } : undefined}
                title={hasTarget ? 'Bấm để mở mục liên quan' : canMarkRead ? 'Bấm để đánh dấu đã đọc' : undefined}
                className={`flex items-start gap-3.5 rounded-xl px-3 py-3.5 transition ${
                  canMarkRead
                    ? 'cursor-pointer bg-blue-50/40 hover:bg-blue-50'
                    : hasTarget
                    ? 'cursor-pointer bg-white hover:bg-blue-50/40'
                    : 'bg-white hover:bg-slate-50/70'
                }`}
              >
                <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${config.className}`}>
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className={`text-sm ${canMarkRead ? 'font-bold text-[#0B356B]' : 'font-semibold text-slate-700'}`}>
                      {parsed.title}
                    </p>
                    <span className="text-[11px] text-slate-400">{formatRelativeTime(item.createdAt)}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{parsed.content}</p>
                </div>
                {canMarkRead && (
                  <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-600" aria-label="Chưa đọc" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
