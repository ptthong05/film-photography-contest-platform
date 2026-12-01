import type { Contest, ContestDraft } from "../types/contest";
import { request } from "./apiClient";
import { mockRequest } from "./mockClient";
import {
  getAllUnifiedContests,
  createNewUnifiedContest,
} from "./contestSyncService";

const CONTEST_ID_ALIASES: Record<string, string> = {
  c1: "CT-2026-001",
  c2: "CT-2026-002",
  c3: "CT-2026-003",
  c4: "CT-2026-004",
  c5: "CT-2026-005",
};

function toLocalDateTime(dateStr?: string, endOfDay = false): string | null {
  if (!dateStr) return null;
  if (dateStr.includes("T")) return dateStr;
  return `${dateStr}T${endOfDay ? "23:59:59" : "00:00:00"}`;
}

export const contestService = {
  getContests: () => mockRequest(getAllUnifiedContests()),
  getOverviewStats: () => {
    const all = getAllUnifiedContests();
    return mockRequest({
      ongoingContests: all.filter((c) => c.status === "ONGOING").length,
      participants: 1386 + all.length * 45,
      submissions: 1845 + all.length * 80,
      judges: 28,
    });
  },
  getContestById: (id: string) => {
    const resolvedId = CONTEST_ID_ALIASES[id] ?? id;
    const all = getAllUnifiedContests();
    const found = all.find((c) => c.id === resolvedId || c.id === id || c.name.toLowerCase() === id.toLowerCase()) ?? null;
    return mockRequest(found);
  },
  createContest: async (draft: ContestDraft, judgeIds: string[]): Promise<Contest> => {
    const contest = createNewUnifiedContest(draft, judgeIds);
    try {
      await request("/contests", {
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
    } catch {
      // Giữ bản lưu đồng bộ cục bộ nếu backend tạm thời offline
    }
    return mockRequest(contest);
  },
};
