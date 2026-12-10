import { request } from './apiClient';
import type { NotificationItem } from '../components/PortalHeader';
import { formatRelativeTime } from '../utils/formatRelativeTime';

export type UserNotificationType =
  | 'ASSIGNMENT'
  | 'DEADLINE'
  | 'NEW_SUBMISSION'
  | 'CRITERIA_UPDATE'
  | 'SYSTEM_MESSAGE';

export interface UserNotification {
  id: string;
  type: UserNotificationType;
  message: string;
  createdAt: string;
  isRead: boolean;
}

export const NOTIFICATION_TYPE_TITLES: Record<UserNotificationType, string> = {
  ASSIGNMENT: 'Phân công chấm thi',
  DEADLINE: 'Nhắc hạn chấm thi',
  NEW_SUBMISSION: 'Bài dự thi mới',
  CRITERIA_UPDATE: 'Cập nhật tiêu chí chấm',
  SYSTEM_MESSAGE: 'Thông báo từ Quản trị viên',
};

export function toBellNotificationItem(item: UserNotification): NotificationItem {
  return {
    id: item.id,
    title: NOTIFICATION_TYPE_TITLES[item.type] ?? 'Thông báo',
    content: item.message,
    time: formatRelativeTime(item.createdAt),
    type: item.type === 'DEADLINE' ? 'alert' : 'info',
    isRead: item.isRead,
  };
}

function notifyBellSubscribers(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('notificationsChanged'));
    window.dispatchEvent(new Event('filmcontest:judge-notifications-changed'));
  }
}

export const notificationService = {
  getMyNotifications: () => request<UserNotification[]>('/notifications/mine'),

  markAllRead: async (): Promise<void> => {
    await request<void>('/notifications/read-all', { method: 'PATCH' });
    notifyBellSubscribers();
  },

  markRead: async (notificationId: string): Promise<UserNotification> => {
    const updated = await request<UserNotification>(
      `/notifications/${encodeURIComponent(notificationId)}/read`,
      { method: 'PATCH' },
    );
    notifyBellSubscribers();
    return updated;
  },
};
