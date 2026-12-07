import { request } from "./apiClient";

export interface RoundItem {
  id: number;
  contestId: number;
  contestTitle?: string | null;
  name: string;
  roundOrder: number;
  startDate: string;
  endDate: string;
  description?: string | null;
  createdAt?: string | null;
}

export interface RoundPayload {
  contestId: number;
  name: string;
  roundOrder: number;
  startDate: string;
  endDate: string;
  description?: string;
}

function toLocalDateTime(dateStr: string, endOfDay = false): string {
  if (!dateStr) return dateStr;
  if (dateStr.includes("T")) return dateStr;
  return `${dateStr}T${endOfDay ? "23:59:59" : "00:00:00"}`;
}

export const roundService = {
  getRoundsByContestId: (contestId: number | string) =>
    request<RoundItem[]>(`/rounds/contest/${contestId}`),

  getRoundById: (id: number) => request<RoundItem>(`/rounds/${id}`),

  createRound: (payload: RoundPayload) =>
    request<RoundItem>("/rounds", {
      method: "POST",
      body: JSON.stringify({
        ...payload,
        startDate: toLocalDateTime(payload.startDate, false),
        endDate: toLocalDateTime(payload.endDate, true),
      }),
    }),

  updateRound: (id: number, payload: RoundPayload) =>
    request<RoundItem>(`/rounds/${id}`, {
      method: "PUT",
      body: JSON.stringify({
        ...payload,
        startDate: toLocalDateTime(payload.startDate, false),
        endDate: toLocalDateTime(payload.endDate, true),
      }),
    }),

  deleteRound: (id: number) =>
    request<void>(`/rounds/${id}`, {
      method: "DELETE",
    }),
};