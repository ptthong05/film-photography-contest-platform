import type { Contest, ContestDraft, ContestStatus, OverviewStats, Prize } from "../types/contest";
import { request } from "./apiClient";

const API_ORIGIN = (import.meta.env.VITE_API_URL ?? "http://localhost:8081/api").replace(/\/api\/?$/, "");

export function resolveContestAssetUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("/api/")) return `${API_ORIGIN}${url}`;
  return url;
}

function normalizeBannerUrlForSave(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (trimmed.startsWith(`${API_ORIGIN}/api/`)) {
    return trimmed.slice(API_ORIGIN.length);
  }
  return trimmed;
}

interface BackendContestResponse {
  id: number;
  title: string;
  description?: string | null;
  bannerUrl?: string | null;
  organizer?: string | null;
  createdById?: string | null;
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
  participantCount?: number | null;
  submissionCount?: number | null;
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
  if (rawStatus === "ACTIVE" || rawStatus === "ONGOING") return "ONGOING";
  if (rawStatus === "ENDED") return "ENDED";
  return "UPCOMING";
}

function mapToContest(dto: BackendContestResponse): Contest {
  const parsedTags = parseJsonArray<string>(dto.tags);
  const parsedCriteria = parseJsonArray<string>(dto.criteriaJson);
  return {
    id: String(dto.id),
    name: dto.title,
    title: dto.title,
    startDate: formatDateOnly(dto.startDate),
    endDate: formatDateOnly(dto.endDate),
    registrationDeadline: formatDateOnly(dto.registrationDeadline) || undefined,
    judgingEndDate: formatDateOnly(dto.judgingEndDate) || undefined,
    resultsDate: formatDateOnly(dto.resultsDate) || undefined,
    participantCount: dto.participantCount ?? 0,
    submissionCount: dto.submissionCount ?? 0,
    status: normalizeStatus(dto.status),
    categoryName: dto.categoryName ?? undefined,
    tags: parsedTags.length > 0 ? parsedTags : dto.categoryName ? [dto.categoryName] : [],
    description: dto.description ?? undefined,
    rules: dto.rules ?? undefined,
    criteria: parsedCriteria.length > 0 ? parsedCriteria : undefined,
    maxPhotosPerPerson: dto.maxPhotosPerPerson ?? undefined,
    prizes: parseJsonArray<Prize>(dto.prizesJson),
    judgeNames: parseJsonArray<string>(dto.judgeIdsJson),
    organizer: dto.organizer ?? undefined,
    createdById: dto.createdById ?? null,
    image: resolveContestAssetUrl(dto.bannerUrl),
  };
}

export const contestService = {
  uploadBanner: async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append("file", file);
    const res = await request<{ url: string }>("/contests/banner", {
      method: "POST",
      body: formData,
    });
    return res.url;
  },
  getContests: async (): Promise<Contest[]> => {
    const list = await request<BackendContestResponse[]>("/contests");
    return list.map(mapToContest);
  },

  getOverviewStats: async (): Promise<OverviewStats> => {
    interface ApiUserSummary {
      id: string;
      role?: string;
    }
    interface ApiOrganizerStats {
      totalContests: number;
      activeContests: number;
      totalSubmissions: number;
    }
    const [contestsRes, orgStatsRes, usersRes, submissionsRes] = await Promise.allSettled([
      request<BackendContestResponse[]>("/contests"),
      request<ApiOrganizerStats>("/organizer/stats"),
      request<ApiUserSummary[]>("/users"),
      request<unknown[]>("/submissions"),
    ]);

    const contestList = contestsRes.status === "fulfilled" ? contestsRes.value : [];
    const orgStats = orgStatsRes.status === "fulfilled" ? orgStatsRes.value : null;
    const users = usersRes.status === "fulfilled" ? usersRes.value : [];
    const managedSubs = submissionsRes.status === "fulfilled" ? submissionsRes.value : [];

    const activeCount = contestList.filter(
      (c) => c.status === "ACTIVE" || c.status === "ONGOING",
    ).length;

    return {
      ongoingContests: activeCount || orgStats?.activeContests || 0,
      participants: users.filter((u) => u.role === "PARTICIPANT").length,
      submissions:
        managedSubs.length > 0 ? managedSubs.length : (orgStats?.totalSubmissions ?? 0),
      judges: users.filter((u) => u.role === "JUDGE").length,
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
        bannerUrl: normalizeBannerUrlForSave(draft.image),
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
    const mapped = mapToContest(created);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("filmcontest:contests-updated"));
      window.dispatchEvent(new Event("storage"));
    }
    return mapped;
  },

  deleteContest: async (id: string): Promise<void> => {
    await request<void>(`/contests/${id}`, {
      method: "DELETE",
    });
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("filmcontest:contests-updated"));
      window.dispatchEvent(new Event("storage"));
    }
  },
};