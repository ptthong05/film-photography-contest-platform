import { request } from './apiClient';

export type EventCategory = 'Workshop' | 'Photowalk' | 'Triển lãm' | 'Gala trao giải';
export type EventStatus = 'Đang mở đăng ký' | 'Sắp diễn ra' | 'Đã hết chỗ';

export interface EventScheduleItem {
  time: string;
  title: string;
  description: string;
}

export interface FilmEvent {
  id: string;
  title: string;
  category: EventCategory | string;
  date: string;
  time: string;
  location: string;
  address: string;
  thumbnail: string;
  fee: string;
  currentSlots: number;
  maxSlots: number;
  unit: string;
  slots: string;
  status: EventStatus | string;
  description: string;
  speaker?: string;
  invitationMessage?: string;
  schedule?: EventScheduleItem[];
  createdAt?: string;
}

export interface SaveEventPayload {
  title: string;
  category: string;
  date: string;
  time: string;
  location: string;
  address: string;
  thumbnail?: string;
  fee: string;
  maxSlots: number;
  unit: string;
  status: string;
  description: string;
  speaker?: string;
  invitationMessage?: string;
  schedule?: EventScheduleItem[];
}

export interface EventRegistrationRecord {
  id: number;
  eventId: string;
  fullName: string;
  email: string;
  phone: string;
  ticketCode: string;
  emailSent: boolean;
  senderEmail?: string;
  emailStatusMessage?: string;
  registeredAt: string;
}

export interface RegisterEventResponse {
  event: FilmEvent;
  registration: EventRegistrationRecord;
}

export const ADMIN_SENDER_EMAIL = 'ptthong.www@gmail.com';

export interface SenderEmailConfig {
  senderEmail: string;
  hasAppPassword?: boolean;
}

export interface EmailTestResult {
  sent: boolean;
  senderEmail: string;
  statusMessage: string;
}

function emitEventsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('filmcontest:events-updated'));
  }
}

export const eventService = {
  getPublicEvents: (): Promise<FilmEvent[]> => request<FilmEvent[]>('/events'),

  getPublicEventById: (eventId: string): Promise<FilmEvent> =>
    request<FilmEvent>(`/events/${encodeURIComponent(eventId)}`),

  registerForEvent: async (
    eventId: string,
    payload: { fullName: string; email: string; phone: string },
  ): Promise<RegisterEventResponse> => {
    const res = await request<RegisterEventResponse>(`/events/${encodeURIComponent(eventId)}/register`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    emitEventsUpdated();
    return res;
  },

  getAdminEvents: (): Promise<FilmEvent[]> => request<FilmEvent[]>('/admin/events'),

  createEvent: async (payload: SaveEventPayload): Promise<FilmEvent> => {
    const created = await request<FilmEvent>('/admin/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    emitEventsUpdated();
    return created;
  },

  updateEvent: async (eventId: string, payload: SaveEventPayload): Promise<FilmEvent> => {
    const updated = await request<FilmEvent>(`/admin/events/${encodeURIComponent(eventId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    emitEventsUpdated();
    return updated;
  },

  deleteEvent: async (eventId: string): Promise<void> => {
    await request<void>(`/admin/events/${encodeURIComponent(eventId)}`, {
      method: 'DELETE',
    });
    emitEventsUpdated();
  },

  getRegistrations: (eventId: string): Promise<EventRegistrationRecord[]> =>
    request<EventRegistrationRecord[]>(`/admin/events/${encodeURIComponent(eventId)}/registrations`),

  getSenderEmail: (): Promise<SenderEmailConfig> =>
    request<SenderEmailConfig>('/admin/events/sender-email'),

  getPublicSenderEmail: (): Promise<SenderEmailConfig> =>
    request<SenderEmailConfig>('/events/sender-email'),

  updateSenderEmail: (senderEmail: string, appPassword?: string): Promise<SenderEmailConfig> =>
    request<SenderEmailConfig>('/admin/events/sender-email', {
      method: 'PUT',
      body: JSON.stringify({
        senderEmail,
        ...(appPassword && appPassword.trim() ? { appPassword: appPassword.trim() } : {}),
      }),
    }),

  sendTestEmail: (recipientEmail: string): Promise<EmailTestResult> =>
    request<EmailTestResult>('/admin/events/test-email', {
      method: 'POST',
      body: JSON.stringify({ recipientEmail }),
    }),
};
