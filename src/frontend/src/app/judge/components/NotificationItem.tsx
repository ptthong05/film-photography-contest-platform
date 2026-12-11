import { CalendarClock, ClipboardCheck, ImagePlus, ListChecks, Megaphone } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { JudgeNotification, JudgeNotificationType } from '../../../types/judge';
import { parseNotificationContent } from '../../../services/notificationService';
import { formatRelativeTime } from '../../../utils/formatRelativeTime';

const TYPE_CONFIG: Record<JudgeNotificationType, { icon: LucideIcon; className: string }> = {
  ASSIGNMENT: { icon: ClipboardCheck, className: 'bg-blue-50 text-blue-600' },
  DEADLINE: { icon: CalendarClock, className: 'bg-orange-50 text-orange-600' },
  NEW_SUBMISSION: { icon: ImagePlus, className: 'bg-indigo-50 text-indigo-600' },
  CRITERIA_UPDATE: { icon: ListChecks, className: 'bg-emerald-50 text-emerald-600' },
  SYSTEM_MESSAGE: { icon: Megaphone, className: 'bg-violet-50 text-violet-600' },
};

interface NotificationItemProps {
  notification: JudgeNotification;
  /** Có thì thông báo chưa đọc bấm được để đánh dấu đã đọc */
  onMarkRead?: (id: string) => void;
  hasNavigationTarget?: boolean;
  onClick?: () => void;
}

export function NotificationItem({
  notification,
  onMarkRead,
  hasNavigationTarget = false,
  onClick,
}: NotificationItemProps) {
  const { icon: Icon, className } = TYPE_CONFIG[notification.type] ?? TYPE_CONFIG.ASSIGNMENT;
  const canMarkRead = Boolean(onMarkRead) && !notification.isRead;
  const isClickable = canMarkRead || hasNavigationTarget;
  const parsed = parseNotificationContent(notification.message, '');

  return (
    <li
      className={`flex gap-3 py-3 ${isClickable ? '-mx-2 cursor-pointer rounded-lg px-2 hover:bg-slate-50' : ''}`}
      onClick={isClickable ? () => {
        if (canMarkRead) onMarkRead?.(notification.id);
        onClick?.();
      } : undefined}
      title={hasNavigationTarget ? 'Bấm để mở mục liên quan' : canMarkRead ? 'Bấm để đánh dấu đã đọc' : undefined}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${className}`}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm ${notification.isRead ? 'text-slate-600' : 'font-semibold text-slate-900'}`}>
          {parsed.title ? `${parsed.title}: ${parsed.content}` : parsed.content}
        </p>
        <p className="mt-0.5 text-xs text-slate-400">{formatRelativeTime(notification.createdAt)}</p>
      </div>
      {!notification.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label="Chưa đọc" />}
    </li>
  );
}
