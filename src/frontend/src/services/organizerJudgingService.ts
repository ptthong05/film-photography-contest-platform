import type { Contest, ContestStatus } from '../types/contest';
import type { JudgingCriterion } from '../types/judge';
import type {
  AssignmentSetup,
  ContestScoring,
  CriterionDraft,
  JudgeAssignmentRecord,
  PrizeRank,
  PublishedResult,
  SubmissionSummary,
} from '../types/judgingAdmin';
import type { Judge } from '../types/organizerUser';
import type { Submission } from '../types/submission';
import { request } from './apiClient';
import { API_BASE_URL } from './apiConfig';

function resolveJudgingAssetUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/api/')) {
    return `${API_BASE_URL.replace(/\/api\/?$/, '')}${url}`;
  }
  return url;
}

/*
 * API chấm thi phía Ban tổ chức: phân công, tiêu chí, tổng hợp điểm và công bố kết quả (backend TV04).
 * Dữ liệu được đổi sang kiểu Contest / Judge / Submission sẵn có để giữ nguyên giao diện.
 */

/** ContestResponse của backend (tv2) */
interface ApiContest {
  id: number;
  title: string;
  description: string | null;
  bannerUrl: string | null;
  organizer: string | null;
  startDate: string;
  endDate: string;
  status: 'UPCOMING' | 'ACTIVE' | 'ENDED';
}

/** UserResponse của backend */
interface ApiUser {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'ORGANIZER' | 'JUDGE' | 'PARTICIPANT';
  status: string;
}

const CONTEST_STATUS: Record<ApiContest['status'], ContestStatus> = {
  UPCOMING: 'UPCOMING',
  ACTIVE: 'ONGOING',
  ENDED: 'ENDED',
};
const MISSING_VALUE = '—';

function toContest(item: ApiContest): Contest {
  return {
    id: String(item.id),
    name: item.title,
    title: item.title,
    startDate: item.startDate,
    endDate: item.endDate,
    // Backend chưa trả số liệu tổng hợp theo cuộc thi
    participantCount: 0,
    submissionCount: 0,
    status: CONTEST_STATUS[item.status] ?? 'UPCOMING',
    description: item.description ?? undefined,
    organizer: item.organizer ?? undefined,
    image: resolveJudgingAssetUrl(item.bannerUrl),
  };
}

function toJudge(user: ApiUser): Judge {
  return {
    id: user.id,
    fullName: user.name,
    email: user.email,
    // User chưa có trường chuyên môn
    specialty: 'Giám khảo',
    contestCount: 0,
    status: user.status === 'ACTIVE' ? 'ACTIVE' : 'LOCKED',
    isDefault: false,
  };
}

/** Đổi bài rút gọn của backend sang kiểu Submission mà các màn hình Ban tổ chức đang dùng */
export function toSubmission(item: SubmissionSummary, contest: { id: string; name: string }): Submission {
  return {
    id: item.id,
    code: item.code,
    title: item.title,
    // Tên thí sinh không gửi kèm khi phân công để tránh lộ danh tính cho khâu chấm
    authorName: MISSING_VALUE,
    contestId: contest.id,
    contestName: contest.name,
    submittedAt: item.submittedAt,
    status: 'VALID',
    category: item.category ?? undefined,
    imageUrl: resolveJudgingAssetUrl(item.imageUrl),
    metadata: {
      filmStock: item.filmStock ?? MISSING_VALUE,
      iso: MISSING_VALUE,
      camera: item.camera ?? MISSING_VALUE,
      lens: MISSING_VALUE,
      format: MISSING_VALUE,
      rollCode: MISSING_VALUE,
      frame: MISSING_VALUE,
      location: MISSING_VALUE,
      lab: MISSING_VALUE,
      scan: MISSING_VALUE,
      negative: MISSING_VALUE,
    },
  };
}

export interface AwardArchiveRecord {
  submissionId: string;
  code: string;
  contestId: string;
  contestTitle: string;
  year: number;
  ranking: number;
  prizeRank: PrizeRank;
  averageScore: number;
  title: string;
  authorName: string | null;
  category: string | null;
  imageUrl: string | null;
  metadata: {
    filmBrand?: string | null;
    filmStock?: string | null;
    iso?: number | null;
    camera?: string | null;
    lens?: string | null;
    filmFormat?: string | null;
    frameNumber?: number | null;
    shootingDate?: string | null;
    shootingLocation?: string | null;
    developingLab?: string | null;
    scanningSpecs?: string | null;
  } | null;
  publishedAt: string;
}

function contestPath(contestId: string, suffix: string): string {
  return `/contests/${encodeURIComponent(contestId)}${suffix}`;
}

export const organizerJudgingService = {
  getContests: async (): Promise<Contest[]> => (await request<ApiContest[]>('/contests')).map(toContest),

  getJudges: async (): Promise<Judge[]> =>
    (await request<ApiUser[]>('/users')).filter((user) => user.role === 'JUDGE').map(toJudge),

  getAssignments: (): Promise<JudgeAssignmentRecord[]> => request<JudgeAssignmentRecord[]>('/assignments'),

  getSetup: async (contestId: string): Promise<AssignmentSetup> => {
    const setup = await request<AssignmentSetup>(`/assignments/setup?contestId=${encodeURIComponent(contestId)}`);
    return {
      ...setup,
      submissions: setup.submissions.map((item) => ({
        ...item,
        imageUrl: resolveJudgingAssetUrl(item.imageUrl) ?? null,
      })),
    };
  },

  /** deadline (yyyy-MM-dd): tạo vòng chấm nếu cuộc thi chưa có, hoặc dời ngày kết thúc của vòng */
  assign: (body: { contestId: string; judgeId: string; submissionIds: string[]; deadline?: string }) =>
    request<JudgeAssignmentRecord>('/assignments', { method: 'POST', body: JSON.stringify(body) }),

  reassign: (assignmentId: string, judgeId: string) =>
    request<JudgeAssignmentRecord>(`/assignments/${encodeURIComponent(assignmentId)}/judge`, {
      method: 'PUT',
      body: JSON.stringify({ judgeId }),
    }),

  remind: (assignmentId: string) =>
    request<JudgeAssignmentRecord>(`/assignments/${encodeURIComponent(assignmentId)}/remind`, { method: 'POST' }),

  revoke: (assignmentId: string) =>
    request<void>(`/assignments/${encodeURIComponent(assignmentId)}`, { method: 'DELETE' }),

  saveCriteria: (contestId: string, criteria: CriterionDraft[]) =>
    request<JudgingCriterion[]>(contestPath(contestId, '/criteria'), {
      method: 'PUT',
      body: JSON.stringify({ criteria }),
    }),

  getScoring: async (contestId: string) => {
    const scoring = await request<ContestScoring>(contestPath(contestId, '/scoring'));
    return {
      ...scoring,
      entries: scoring.entries.map((entry) => ({
        ...entry,
        submission: {
          ...entry.submission,
          imageUrl: resolveJudgingAssetUrl(entry.submission.imageUrl) ?? null,
        },
      })),
    };
  },

  publish: (contestId: string, awards: { submissionId: string; prizeRank: PrizeRank }[]) =>
    request<ContestScoring>(contestPath(contestId, '/results'), {
      method: 'POST',
      body: JSON.stringify({ awards }),
    }),

  unpublish: (contestId: string) => request<void>(contestPath(contestId, '/results'), { method: 'DELETE' }),

  getResults: async (contestId: string): Promise<PublishedResult[]> => {
    const rows = await request<PublishedResult[]>(contestPath(contestId, '/results'));
    return rows.map((row) => ({
      ...row,
      imageUrl: resolveJudgingAssetUrl(row.imageUrl) ?? null,
    }));
  },

  getAwardArchive: async (): Promise<AwardArchiveRecord[]> => {
    const items = await request<AwardArchiveRecord[]>('/results/awards');
    return items.map((item) => ({
      ...item,
      imageUrl: resolveJudgingAssetUrl(item.imageUrl) ?? null,
    }));
  },
};
