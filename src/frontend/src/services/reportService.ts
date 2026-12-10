import { request } from "./apiClient";
import { contestService } from "./contestService";
import { submissionService } from "./submissionService";
import type { Contest } from "../types/contest";
import type { Submission } from "../types/submission";

export interface OrganizerStatsDto {
  totalContests: number;
  upcomingContests: number;
  activeContests: number;
  endedContests: number;
  totalSubmissions: number;
  pendingSubmissions: number;
  verifiedSubmissions: number;
  rejectedSubmissions: number;
}

export interface ChartSlice {
  label: string;
  count: number;
  percent: number;
  color: string;
}

export interface TrendPoint {
  label: string;
  count: number;
}

export interface OrganizerReportData {
  stats: OrganizerStatsDto;
  trend: TrendPoint[];
  categories: ChartSlice[];
  contests: ChartSlice[];
  statuses: ChartSlice[];
  totalManagedSubmissions: number;
}

const SLICE_COLORS = ["#2563eb", "#06b6d4", "#8b5cf6", "#f59e0b", "#10b981", "#ec4899"];

function toPercentSlices(counts: Map<string, number>, maxItems = 5): ChartSlice[] {
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, maxItems);
  const restTotal = sorted.slice(maxItems).reduce((acc, [, v]) => acc + v, 0);
  if (restTotal > 0) {
    top.push(["Khác", restTotal]);
  }
  const grandTotal = top.reduce((acc, [, v]) => acc + v, 0);
  if (grandTotal === 0) return [];

  let allocated = 0;
  return top.map(([label, count], idx) => {
    const isLast = idx === top.length - 1;
    const percent = isLast ? Math.max(0, 100 - allocated) : Math.round((count / grandTotal) * 100);
    allocated += percent;
    return {
      label,
      count,
      percent,
      color: SLICE_COLORS[idx % SLICE_COLORS.length],
    };
  });
}

function buildTrend(submissions: Submission[], contests: Contest[]): TrendPoint[] {
  const monthBuckets = new Map<string, number>();
  for (const s of submissions) {
    const d = s.submittedAt || s.createdAt;
    if (d && d.length >= 7) {
      const ym = d.slice(0, 7);
      monthBuckets.set(ym, (monthBuckets.get(ym) ?? 0) + 1);
    }
  }
  if (monthBuckets.size === 0) {
    for (const c of contests) {
      const d = c.startDate;
      if (d && d.length >= 7) {
        const ym = d.slice(0, 7);
        monthBuckets.set(ym, (monthBuckets.get(ym) ?? 0) + 1);
      }
    }
  }
  return [...monthBuckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([ym, count]) => {
      const [year, month] = ym.split("-");
      return { label: `T${Number(month)}/${year.slice(-2)}`, count };
    });
}

export const reportService = {
  getOrganizerStats: () => request<OrganizerStatsDto>("/organizer/stats"),

  getOrganizerReportData: async (): Promise<OrganizerReportData> => {
    const [orgStatsRes, contestsRes, subsRes] = await Promise.allSettled([
      request<OrganizerStatsDto>("/organizer/stats"),
      contestService.getContests(),
      submissionService.getManagedSubmissions(),
    ]);

    const contests = contestsRes.status === "fulfilled" ? contestsRes.value : [];
    const submissions = subsRes.status === "fulfilled" ? subsRes.value : [];
    const rawStats = orgStatsRes.status === "fulfilled" ? orgStatsRes.value : null;

    const derivedTotal = submissions.length;
    const derivedVerified = submissions.filter((s) => s.reviewStatus === "APPROVED").length;
    const derivedRejected = submissions.filter((s) => s.reviewStatus === "REJECTED").length;
    const derivedPending = Math.max(0, derivedTotal - derivedVerified - derivedRejected);

    const stats: OrganizerStatsDto = {
      totalContests: Math.max(contests.length, rawStats?.totalContests ?? 0),
      upcomingContests:
        contests.length > 0
          ? contests.filter((c) => c.status === "UPCOMING").length
          : (rawStats?.upcomingContests ?? 0),
      activeContests:
        contests.length > 0
          ? contests.filter((c) => c.status === "ONGOING").length
          : (rawStats?.activeContests ?? 0),
      endedContests:
        contests.length > 0
          ? contests.filter((c) => c.status === "ENDED").length
          : (rawStats?.endedContests ?? 0),
      totalSubmissions:
        (rawStats?.totalSubmissions ?? 0) > 0 ? rawStats!.totalSubmissions : derivedTotal,
      pendingSubmissions:
        (rawStats?.totalSubmissions ?? 0) > 0 ? rawStats!.pendingSubmissions : derivedPending,
      verifiedSubmissions:
        (rawStats?.totalSubmissions ?? 0) > 0 ? rawStats!.verifiedSubmissions : derivedVerified,
      rejectedSubmissions:
        (rawStats?.totalSubmissions ?? 0) > 0 ? rawStats!.rejectedSubmissions : derivedRejected,
    };

    const catCounts = new Map<string, number>();
    if (submissions.length > 0) {
      for (const s of submissions) {
        const key = s.category?.trim() || "Khác";
        catCounts.set(key, (catCounts.get(key) ?? 0) + 1);
      }
    } else {
      for (const c of contests) {
        for (const t of c.tags ?? []) {
          catCounts.set(t, (catCounts.get(t) ?? 0) + 1);
        }
      }
    }

    const contestCounts = new Map<string, number>();
    for (const s of submissions) {
      const key = s.contestName || s.contestTitle || `Cuộc thi #${s.contestId || "?"}`;
      contestCounts.set(key, (contestCounts.get(key) ?? 0) + 1);
    }

    const statusTotal =
      stats.verifiedSubmissions + stats.pendingSubmissions + stats.rejectedSubmissions;
    const statuses: ChartSlice[] =
      statusTotal > 0
        ? [
            {
              label: "Đã duyệt (Hợp lệ)",
              count: stats.verifiedSubmissions,
              percent: Math.round((stats.verifiedSubmissions / statusTotal) * 100),
              color: "#10b981",
            },
            {
              label: "Chờ kiểm duyệt",
              count: stats.pendingSubmissions,
              percent: Math.round((stats.pendingSubmissions / statusTotal) * 100),
              color: "#f59e0b",
            },
            {
              label: "Từ chối",
              count: stats.rejectedSubmissions,
              percent: Math.max(
                0,
                100 -
                  Math.round((stats.verifiedSubmissions / statusTotal) * 100) -
                  Math.round((stats.pendingSubmissions / statusTotal) * 100),
              ),
              color: "#ef4444",
            },
          ].filter((s) => s.count > 0)
        : [];

    return {
      stats,
      trend: buildTrend(submissions, contests),
      categories: toPercentSlices(catCounts),
      contests: toPercentSlices(contestCounts),
      statuses,
      totalManagedSubmissions: stats.totalSubmissions,
    };
  },
};
