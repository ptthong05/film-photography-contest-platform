import { request } from './apiClient';

export interface AdminStats {
  totalUsers: number;
  admins: number;
  organizers: number;
  judges: number;
  participants: number;
  lockedUsers: number;
  totalContests: number;
  activeContests: number;
  endedContests: number;
  totalSubmissions: number;
  pendingSubmissions: number;
  verifiedSubmissions: number;
  rejectedSubmissions: number;
}

export interface AdminSystemSettings {
  maxUploadMegabytes: number;
  maxImageMegapixels: number;
  maxSubmissionsPerParticipant: number;
}

export interface AdminManagedUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: 'ADMIN' | 'ORGANIZER' | 'JUDGE' | 'PARTICIPANT';
  status: string;
  mustChangePassword: boolean | null;
}

interface ApiActivityLog {
  id: string;
  actorId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string | null;
  details: string | null;
  createdAt: string;
}

export type LogCategory = 'ACCOUNT' | 'CONTEST' | 'SUBMISSION' | 'JUDGING' | 'SECURITY' | 'SYSTEM';

export interface AdminActivityLog {
  id: string;
  occurredAt: string;
  actorId: string;
  actorRole: string;
  action: string;
  description: string;
  category: LogCategory;
  targetId: string;
}

const ACTION_LABELS: Record<string, string> = {
  ACCOUNT_PROVISIONED: 'Cấp tài khoản',
  USER_DELETED: 'Xóa tài khoản',
  USER_LOCKED: 'Khóa tài khoản',
  USER_ROLE_CHANGED: 'Thay đổi vai trò',
  USER_UPDATED: 'Cập nhật tài khoản',
  USER_UNLOCKED: 'Mở khóa tài khoản',
  SYSTEM_SETTINGS_UPDATED: 'Cập nhật cấu hình hệ thống',
  CONTEST_RESULTS_PUBLISHED: 'Công bố kết quả cuộc thi',
  ADMIN_MESSAGE_SENT: 'Gửi thông báo hệ thống',
  AI_CONFIG_UPDATED: 'Cập nhật cấu hình AI',
  AI_MODULE_CONNECTED: 'Kết nối lại AI Module',
  AI_MODULE_DISCONNECTED: 'Ngắt kết nối AI Module',
};

function getLogCategory(targetType: string, action: string): LogCategory {
  if (targetType === 'USER' || action.startsWith('USER_') || action === 'ACCOUNT_PROVISIONED') {
    return 'ACCOUNT';
  }
  if (targetType === 'CONTEST') return 'CONTEST';
  if (targetType === 'SUBMISSION') return 'SUBMISSION';
  if (action.includes('JUDG')) return 'JUDGING';
  if (action.includes('SECURITY') || action.includes('AUTH')) return 'SECURITY';
  return 'SYSTEM';
}

function mapActivityLog(log: ApiActivityLog): AdminActivityLog {
  return {
    id: log.id,
    occurredAt: log.createdAt,
    actorId: log.actorId ?? 'SYSTEM',
    actorRole: log.actorRole,
    action: ACTION_LABELS[log.action] ?? log.action.replaceAll('_', ' ').toLocaleLowerCase('vi'),
    description: log.details ?? 'Bản ghi không có mô tả.',
    category: getLogCategory(log.targetType, log.action),
    targetId: log.targetId ?? '—',
  };
}

export interface AdminAiStats {
  analyses: number;
  queued: number;
  processing: number;
  completed: number;
  errors: number;
  possibleDuplicates: number;
  aiGeneratedFlags: number;
  missingAiScores: number;
}

export interface AdminAiContestAnalytics {
  contestId: string;
  analyses: number;
  completed: number;
  errors: number;
  possibleDuplicates: number;
  aiGeneratedFlags: number;
  averageAiScore: number | null;
}

export interface AdminAiStatus {
  status: 'UP' | 'DOWN';
  model: string | null;
  tagSuggestionModel: string | null;
  reason: string | null;
  checkedAt: string;
}

export interface SystemServiceStatus {
  status: 'UP' | 'DOWN' | 'CONFIGURED' | 'NOT_CONFIGURED';
  detail: string;
}

export interface AdminSystemStatus {
  database: SystemServiceStatus;
  ai: SystemServiceStatus;
  storage: SystemServiceStatus;
  checkedAt: string;
}

/** Khớp DTO NotificationResponse của backend (giống JudgeNotification). */
export type AdminNotificationType = 'ASSIGNMENT' | 'DEADLINE' | 'NEW_SUBMISSION' | 'CRITERIA_UPDATE' | 'SYSTEM_MESSAGE';

export interface AdminSentMessageItem {
  id: string;
  senderId: string;
  targetSummary: string;
  message: string;
  sentAt: string;
}

export interface AdminBroadcastPayload {
  title?: string;
  message: string;
  targetRoles?: Array<'JUDGE' | 'PARTICIPANT' | 'ORGANIZER' | 'ADMIN'>;
  recipientIds?: string[];
}

export interface AdminBroadcastResult {
  id: string;
  senderId: string;
  targetRoles: string[];
  recipientCount: number;
  title: string;
  message: string;
  sentAt: string;
}

export interface AdminNotification {
  id: string;
  type: AdminNotificationType;
  message: string;
  createdAt: string;
  isRead: boolean;
}

export const adminOperationsService = {
  getStats: () => request<AdminStats>('/admin/stats'),
  getAiStats: () => request<AdminAiStats>('/admin/ai-stats'),
  getAiStatus: () => request<AdminAiStatus>('/admin/ai-status'),
  disconnectAi: () => request<AdminAiStatus>('/admin/ai-status/disconnect', { method: 'POST' }),
  connectAi: () => request<AdminAiStatus>('/admin/ai-status/connect', { method: 'POST' }),
  getSystemStatus: () => request<AdminSystemStatus>('/admin/system-status'),
  getAiAnalytics: (contestId?: string) =>
    request<AdminAiContestAnalytics[]>(
      contestId ? `/admin/ai-analytics?contestId=${encodeURIComponent(contestId)}` : '/admin/ai-analytics',
    ),
  getSettings: () => request<AdminSystemSettings>('/admin/settings'),
  updateSettings: (settings: AdminSystemSettings) =>
    request<AdminSystemSettings>('/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(settings),
    }),
  getUsers: () => request<AdminManagedUser[]>('/users'),

  createUser: (body: {
    name: string;
    email: string;
    phone: string | null;
    password: string;
    role: AdminManagedUser['role'];
  }) => request<AdminManagedUser>('/users', {
    method: 'POST',
    body: JSON.stringify(body),
  }),

  provisionStaffAccount: (body: {
    name: string;
    email: string;
    phone: string | null;
    temporaryPassword: string;
    role: 'ORGANIZER' | 'JUDGE';
  }) => request<AdminManagedUser>('/admin/accounts', {
    method: 'POST',
    body: JSON.stringify(body),
  }),

  updateUser: (id: string, body: {
    name: string;
    email: string;
    phone: string | null;
    password?: string;
    role: AdminManagedUser['role'];
  }) => request<AdminManagedUser>(`/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  }),

  updateUserStatus: (id: string, status: 'ACTIVE' | 'LOCKED') =>
    request<AdminManagedUser>(`/users/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  deleteUser: (id: string) => request<void>(`/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  }),

  getNotifications: () => request<AdminNotification[]>('/admin/notifications'),

  markNotificationRead: (id: string) =>
    request<AdminNotification>(`/admin/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    }),

  markAllNotificationsRead: () =>
    request<void>('/admin/notifications/read-all', { method: 'PATCH' }),

  getLogs: async (page = 0, size = 100): Promise<AdminActivityLog[]> => {
    const records = await request<ApiActivityLog[]>(`/admin/logs?page=${page}&size=${size}`);
    return records.map(mapActivityLog);
  },

  getSentMessages: () => request<AdminSentMessageItem[]>('/admin/messages'),

  sendBroadcastMessage: (payload: AdminBroadcastPayload) =>
    request<AdminBroadcastResult>('/admin/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
