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

export function parseNotificationContent(
  rawMessage: string,
  fallbackTitle: string,
): { title: string; content: string } {
  const cleaned = (rawMessage || '')
    .replace(/\s*\[(?:HAN-NOP|HET-HAN-NOP|SAP-HET-HAN-CHAM|HET-HAN-CHAM|DON-CHO-DUYET|BTC-SAP-HET-HAN-NOP|BTC-CONG-BO|ADMIN-DON-CHO|ADMIN-CHO-CONG-BO):[^\]]+\]/g, '')
    .replace(/\s+\./g, '.')
    .trim();
  const match = cleaned.match(/^\[([^\]]+)\]\s*([\s\S]*)$/);
  if (match && match[1].trim()) {
    return {
      title: match[1].trim(),
      content: match[2].trim() || cleaned,
    };
  }
  return {
    title: fallbackTitle,
    content: cleaned,
  };
}

export function toBellNotificationItem(item: UserNotification): NotificationItem {
  const parsed = parseNotificationContent(
    item.message,
    NOTIFICATION_TYPE_TITLES[item.type] ?? 'Thông báo',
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

function notificationTextOf(notif: { title?: string; message?: string; content?: string }): string {
  return `${notif.title ?? ''} ${notif.message ?? ''} ${notif.content ?? ''}`.toLocaleLowerCase('vi-VN');
}

export function resolveOrganizerNotificationView(notif: {
  type?: string;
  title?: string;
  message?: string;
  content?: string;
}): 'SUBMISSIONS' | 'PARTICIPANTS' | 'CONTESTS' | 'SCORING_PUBLISH' | null {
  const text = notificationTextOf(notif);
  if (
    text.includes('giám khảo đã chấm') ||
    text.includes('hoàn tất chấm bài') ||
    text.includes('công bố kết quả') ||
    text.includes('hạn chấm')
  ) {
    return 'SCORING_PUBLISH';
  }
  if (notif.type === 'NEW_SUBMISSION' || text.includes('bài dự thi') || text.includes('nộp tác phẩm')) {
    return 'SUBMISSIONS';
  }
  if (text.includes('đơn đăng ký') || text.includes('đăng ký thí sinh') || text.includes('chờ duyệt')) {
    return 'PARTICIPANTS';
  }
  if (text.includes('hết hạn nhận bài') || text.includes('cuộc thi mới')) {
    return 'CONTESTS';
  }
  return null;
}

export function resolveParticipantNotificationTab(notif: {
  type?: string;
  title?: string;
  message?: string;
  content?: string;
}): 'submit' | 'my-entries' | 'my-registrations' | 'contests' | 'results' | null {
  const text = notificationTextOf(notif);
  if (text.includes('sắp hết hạn nộp')) {
    return 'submit';
  }
  if (text.includes('hết hạn nộp') || text.includes('bài dự thi')) {
    return 'my-entries';
  }
  if (text.includes('duyệt đăng ký') || text.includes('từ chối đơn đăng ký') || text.includes('đơn đăng ký')) {
    return 'my-registrations';
  }
  if (text.includes('cuộc thi mới')) {
    return 'contests';
  }
  if (text.includes('công bố kết quả')) {
    return 'results';
  }
  return null;
}

export function resolveJudgeNotificationView(notif: {
  type?: string;
  title?: string;
  message?: string;
  content?: string;
}): 'ASSIGNED' | 'CONTESTS' | 'RESULTS' | null {
  const text = notificationTextOf(notif);
  if (text.includes('công bố kết quả') || text.includes('hoàn tất chấm bài') || text.includes('mục kết quả')) {
    return 'RESULTS';
  }
  if (notif.type === 'CRITERIA_UPDATE' || text.includes('tiêu chí') || text.includes('phân công cuộc thi mới')) {
    return 'CONTESTS';
  }
  if (
    notif.type === 'ASSIGNMENT' ||
    notif.type === 'DEADLINE' ||
    notif.type === 'NEW_SUBMISSION' ||
    text.includes('phân công chấm') ||
    text.includes('hết hạn chấm')
  ) {
    return 'ASSIGNED';
  }
  return null;
}

export function resolveAdminNotificationView(notif: {
  type?: string;
  title?: string;
  message?: string;
  content?: string;
}): 'submissions' | 'users' | 'contests' | null {
  const text = notificationTextOf(notif);
  if (notif.type === 'NEW_SUBMISSION' || text.includes('bài dự thi')) {
    return 'submissions';
  }
  if (text.includes('thí sinh mới đăng ký') || text.includes('tài khoản') || text.includes('người dùng')) {
    return 'users';
  }
  if (text.includes('cuộc thi') || text.includes('đơn đăng ký') || text.includes('công bố kết quả')) {
    return 'contests';
  }
  return null;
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
