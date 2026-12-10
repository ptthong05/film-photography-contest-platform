import { request } from "./apiClient";

export type RegistrationStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface RegistrationItem {
  id: number;
  contestId: number;
  contestTitle?: string | null;
  userId: string | number;
  status: RegistrationStatus;
  note?: string | null;
  registeredAt?: string | null;
  reviewedAt?: string | null;
}

export interface RegistrationPayload {
  contestId: number;
  userId: string;
  note?: string;
}

export const registrationService = {
  registerForContest: (payload: RegistrationPayload) =>
    request<RegistrationItem>("/registrations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getRegistrationsByContest: (contestId: number | string, status?: RegistrationStatus) => {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return request<RegistrationItem[]>(`/registrations/contest/${contestId}${query}`);
  },

  getRegistrationsByUser: (userId: number | string) =>
    request<RegistrationItem[]>(`/registrations/user/${userId}`),

  reviewRegistration: (id: number, status: RegistrationStatus, note?: string) => {
    const params = new URLSearchParams({ status });
    if (note) params.set("note", note);
    return request<RegistrationItem>(`/registrations/${id}/review?${params.toString()}`, {
      method: "PATCH",
    });
  },

  approveAllRegistrations: (contestId?: number | string) => {
    const query = contestId ? `?contestId=${encodeURIComponent(String(contestId))}` : "";
    return request<RegistrationItem[]>(`/registrations/approve-all${query}`, {
      method: "PATCH",
    });
  },

  cancelRegistration: (contestId: number | string) =>
    request<void>(`/registrations/contest/${contestId}`, {
      method: "DELETE",
    }),
};