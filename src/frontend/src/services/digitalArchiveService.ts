import { request } from "./apiClient";

export interface DigitalArchiveItem {
  id: number;
  title: string;
  imageUrl: string;
  archiveYear: number;
  awardName?: string | null;
  contestId?: number | null;
  contestTitle?: string | null;
  authorId?: number | null;
  description?: string | null;
  createdAt?: string | null;
}

export interface DigitalArchivePayload {
  title: string;
  imageUrl: string;
  archiveYear: number;
  awardName?: string;
  contestId?: number | null;
  authorId?: number | null;
  description?: string;
}

export interface ArchiveFilterParams {
  year?: number;
  awardName?: string;
  keyword?: string;
}

export const digitalArchiveService = {
  getAllArchives: (filters?: ArchiveFilterParams) => {
    const params = new URLSearchParams();
    if (filters?.year !== undefined) params.set("year", String(filters.year));
    if (filters?.awardName) params.set("awardName", filters.awardName);
    if (filters?.keyword) params.set("keyword", filters.keyword);
    const query = params.toString() ? `?${params.toString()}` : "";
    return request<DigitalArchiveItem[]>(`/archives${query}`);
  },

  getArchiveById: (id: number | string) => request<DigitalArchiveItem>(`/archives/${id}`),

  createArchive: (payload: DigitalArchivePayload) =>
    request<DigitalArchiveItem>("/archives", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateArchive: (id: number | string, payload: DigitalArchivePayload) =>
    request<DigitalArchiveItem>(`/archives/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteArchive: (id: number | string) =>
    request<void>(`/archives/${id}`, {
      method: "DELETE",
    }),
};