import type { Contest, ContestDraft, ContestStatus, OverviewStats, Prize } from "../types/contest";
import { request } from "./apiClient";

interface BackendContestResponse {
  id: number;
  title: string;
  description?: string | null;
  bannerUrl?: string | null;
  organizer?: string | null;
  categoryId?: number | null;
  categoryName?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  registrationDeadline?: string | null;
  judgingEndDate?: string | null;
  resultsDate?: string | null;
  rules?: string | null;
  tags?: string | null;
  criteriaJson?: string | null;
  maxPhotosPerPerson?: number | null;
  prizesJson?: string | null;
  judgeIdsJson?: string | null;
  status?: string | null;
}

function parseJsonArray<T>(raw?: string | null): T[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function formatDateOnly(isoDate?: string | null): string {
  if (!isoDate) return "";
  return isoDate.includes("T") ? isoDate.split("T")[0] : isoDate;
}

function toLocalDateTime(dateStr?: string, endOfDay = false): string | null {
  if (!dateStr) return null;
  if (dateStr.includes("T")) return dateStr;
  return `${dateStr}T${endOfDay ? "23:59:59" : "00:00:00"}`;
}

function normalizeStatus(rawStatus?: string | null): ContestStatus {
  if (rawStatus === "ONGOING" || rawStatus === "UPCOMING" || rawStatus === "ENDED") {
    return rawStatus;
  }
  return "UPCOMING";
}

function mapToContest(dto: BackendContestResponse): Contest {
  const parsedTags = parseJsonArray<string>(dto.tags);
  return {
    id: String(dto.id),
    name: dto.title,
    title: dto.title,
    startDate: formatDateOnly(dto.startDate),
    endDate: formatDateOnly(dto.endDate),
    participantCount: 0,
    submissionCount: 0,
    status: normalizeStatus(dto.status),
    tags: parsedTags.length > 0 ? parsedTags : dto.categoryName ? [dto.categoryName] : [],
    description: dto.description ?? undefined,
    prizes: parseJsonArray<Prize>(dto.prizesJson),
    judgeNames: parseJsonArray<string>(dto.judgeIdsJson),
    organizer: dto.organizer ?? undefined,
    image: dto.bannerUrl ?? undefined,
  };
}

export const contestService = {
  getContests: async (): Promise<Contest[]> => {
    const list = await request<BackendContestResponse[]>("/contests");
    return list.map(mapToContest);
  },

  getOverviewStats: async (): Promise<OverviewStats> => {
    const list = await request<BackendContestResponse[]>("/contests");
    return {
      ongoingContests: list.filter((c) => c.status === "ONGOING").length,
      participants: 0,
      submissions: 0,
      judges: 0,
    };
  },

  getContestById: async (id: string): Promise<Contest | null> => {
    const numericId = Number(id);
    if (!Number.isNaN(numericId)) {
      const dto = await request<BackendContestResponse>(`/contests/${numericId}`);
      return mapToContest(dto);
    }
    const list = await request<BackendContestResponse[]>("/contests");
    const found = list.find((c) => c.title.toLowerCase() === id.toLowerCase());
    return found ? mapToContest(found) : null;
  },

  createContest: async (draft: ContestDraft, judgeIds: string[]): Promise<Contest> => {
    const created = await request<BackendContestResponse>("/contests", {
      method: "POST",
      body: JSON.stringify({
        title: draft.name,
        description: draft.description,
        bannerUrl: draft.image,
        organizer: draft.organizer || "FilmContest Studio",
        startDate: toLocalDateTime(draft.startDate, false),
        endDate: toLocalDateTime(draft.endDate, true),
        registrationDeadline: toLocalDateTime(draft.endDate, true),
        judgingEndDate: toLocalDateTime(draft.judgingEndDate, true),
        resultsDate: toLocalDateTime(draft.resultsDate, true),
        rules: draft.rules || "",
        tags: JSON.stringify(draft.tags ?? [draft.category]),
        criteriaJson: JSON.stringify(draft.criteria ?? []),
        maxPhotosPerPerson: draft.maxPhotosPerPerson || 3,
        prizesJson: JSON.stringify(draft.prizes ?? []),
        judgeIdsJson: JSON.stringify(judgeIds ?? []),
      }),
    });
    return mapToContest(created);
  },

  deleteContest: async (id: string): Promise<void> => {
    await request<void>(`/contests/${id}`, {
      method: "DELETE",
    });
  },
};