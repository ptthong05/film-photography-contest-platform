import { useMemo } from 'react';
import type { JudgeNotification, JudgeNotificationType, JudgeProfile } from '../../../types/judge';
import { PortalHeader, type NotificationItem } from '../../../components/PortalHeader';
import { judgeService } from '../../../services/judgeService';
import { parseNotificationContent, resolveJudgeNotificationView } from '../../../services/notificationService';
import { formatRelativeTime } from '../../../utils/formatRelativeTime';

/** Chuông chỉ hiện vài thông báo mới nhất, đầy đủ ở trang Tin nhắn */
const BELL_LIMIT = 5;

const TYPE_TITLES: Record<JudgeNotificationType, string> = {
  ASSIGNMENT: 'Phân công chấm',
  DEADLINE: 'Nhắc hạn chấm',
  NEW_SUBMISSION: 'Bài dự thi mới',
  CRITERIA_UPDATE: 'Cập nhật tiêu chí',
  SYSTEM_MESSAGE: 'Thông báo từ Quản trị viên',
};

interface JudgeHeaderProps {
  title: string;
  subtitle: string;
  profile: JudgeProfile | null;
  notifications: JudgeNotification[];
  onOpenMenu: () => void;
  onOpenNotifications: () => void;
  onNavigateView?: (view: 'ASSIGNED' | 'CONTESTS' | 'RESULTS') => void;
  onOpenProfile: () => void;
  onExit: () => void;
}

function toBellItem(item: JudgeNotification): NotificationItem {
  const parsed = parseNotificationContent(
    item.message,
    TYPE_TITLES[item.type] ?? 'Thông báo',
  );
  return {
    id: item.id,
    title: parsed.title,
    content: parsed.content,
    time: formatRelativeTime(item.createdAt),
    type: item.type === 'DEADLINE' ? 'alert' : 'info',
    isRead: item.isRead,
  };
}

export function JudgeHeader({
  title,
  subtitle,
  profile,
  notifications,
  onOpenMenu,
  onOpenNotifications,
  onNavigateView,
  onOpenProfile,
  onExit,
}: JudgeHeaderProps) {
  const bellItems = useMemo(() => notifications.slice(0, BELL_LIMIT).map(toBellItem), [notifications]);
  // Đếm trên toàn bộ danh sách, không chỉ phần hiện trong chuông
  const unreadCount = notifications.filter((item) => !item.isRead).length;

  return (
    <PortalHeader
      title={title}
      subtitle={subtitle}
      userName={profile?.fullName ?? ''}
      userRole="Giám khảo"
      avatarUrl={profile?.avatarUrl || null}
      notifications={bellItems}
      unreadCount={unreadCount}
      onMarkAllRead={() => void judgeService.markAllNotificationsRead().catch(() => {})}
      onMarkItemRead={(id) => void judgeService.markNotificationRead(id).catch(() => {})}
      onNotificationClick={(item) => {
        const raw = notifications.find((n) => n.id === item.id);
        const target = resolveJudgeNotificationView({
          type: raw?.type,
          title: item.title,
          content: item.content,
          message: raw?.message,
        });
        if (target && onNavigateView) {
          onNavigateView(target);
          return true;
        }
        return false;
      }}
      onOpenProfile={onOpenProfile}
      onGoHome={onExit}
      onOpenMenu={onOpenMenu}
      onViewAllNotifications={onOpenNotifications}
    />
  );
}
