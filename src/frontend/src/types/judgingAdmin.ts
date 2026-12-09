import type { JudgingCriterion, JudgingRound } from './judge';

/** Hạng giải, khớp enum PrizeRank của backend */
export type PrizeRank = 'FIRST' | 'SECOND' | 'THIRD' | 'HONORABLE';

export const PRIZE_LABELS: Record<PrizeRank, string> = {
  FIRST: 'Giải Nhất',
  SECOND: 'Giải Nhì',
  THIRD: 'Giải Ba',
  HONORABLE: 'Giải Khuyến khích',
};

/** Phân công giám khảo theo vòng (AssignmentResponse) */
export interface JudgeAssignmentRecord {
  id: string;
  contestId: string;
  contestTitle: string | null;
  roundId: string;
  judgeId: string;
  judgeName: string | null;
  judgeEmail: string | null;
  judgeSpecialty: string | null;
  submissionIds: string[];
  reviewedSubmissionIds: string[];
  remindersSent: number;
  /** yyyy-MM-dd, ngày kết thúc của vòng */
  deadline: string | null;
  updatedAt: string;
  /** Hạng mục dùng ở lần phân công gần nhất; null khi chọn bài lẻ */
  category: string | null;
}

export interface SubmissionSummary {
  id: string;
  code: string;
  title: string;
  category: string | null;
  imageUrl: string | null;
  submittedAt: string;
  filmStock: string | null;
  camera: string | null;
}

export interface CategoryCount {
  name: string;
  submissionCount: number;
}

export interface AssignmentSetup {
  contestId: string;
  contestTitle: string;
  rounds: JudgingRound[];
  criteria: JudgingCriterion[];
  /** Mọi bài đã duyệt của cuộc thi */
  submissions: SubmissionSummary[];
  /** Hạng mục của các bài phân công được ở vòng hiện tại */
  categories: CategoryCount[];
  /** Bài phân công được ở vòng hiện tại (từ vòng hai: chỉ bài đã được chuyển vào vòng) */
  currentRoundSubmissionIds: string[];
}

export interface CriterionDraft {
  name: string;
  description: string;
  maxScore: number;
  weight: number;
}

export interface JudgeScore {
  judgeId: string;
  judgeName: string | null;
  totalScore: number;
  comment: string | null;
  recommendNextRound: boolean;
  finalizedAt: string | null;
}

export interface ScoringEntry {
  submission: SubmissionSummary;
  authorName: string | null;
  roundId: string | null;
  roundName: string | null;
  assignedJudgeCount: number;
  finalizedCount: number;
  averageScore: number | null;
  judgeScores: JudgeScore[];
  ranking: number | null;
  prizeRank: PrizeRank | null;
  /** Thứ hạng trong bảng đang xem (theo vòng/hạng mục nếu có lọc), đã áp quy tắc đồng điểm */
  viewRank: number | null;
}

/** Quy tắc xử lý bài bằng điểm, khớp enum TieBreakRule của backend */
export type TieBreakRule = 'SUBMITTED_EARLIER' | 'TOP_CRITERION' | 'SHARED_RANK';

export const TIE_BREAK_INFO: Record<TieBreakRule, { label: string; description: string }> = {
  SUBMITTED_EARLIER: { label: 'Bài nộp sớm hơn xếp trên', description: 'Hai bài bằng điểm: bài nộp trước được xếp hạng cao hơn.' },
  TOP_CRITERION: { label: 'Xét tiêu chí trọng số cao nhất', description: 'Hai bài bằng điểm: bài có điểm trung bình cao hơn ở tiêu chí có trọng số lớn nhất xếp trên; vẫn bằng thì bài nộp sớm hơn xếp trên.' },
  SHARED_RANK: { label: 'Đồng hạng', description: 'Các bài bằng điểm nhận cùng thứ hạng (1, 1, 3) và cùng giải; bài đồng hạng chỉ tính một suất giải.' },
};

/** Số suất từng hạng giải; configured = false khi cuộc thi đang dùng mặc định 1-1-1-3 */
export interface PrizeStructure {
  first: number;
  second: number;
  third: number;
  honorable: number;
  /** null = mặc định (bài nộp sớm hơn xếp trên) */
  tieBreak: TieBreakRule | null;
  configured: boolean;
}

/** GET /contests/{id}/results/readiness — điều kiện công bố ở vòng cuối */
export interface PublishReadiness {
  ready: boolean;
  finalRoundId: string | null;
  finalRoundName: string | null;
  finalRoundEnd: string | null;
  finalRoundEnded: boolean;
  assignedEvaluations: number;
  finalizedEvaluations: number;
  draftEvaluations: number;
  missingEvaluations: number;
  scoredSubmissions: number;
  issues: string[];
}

export interface ContestScoring {
  contestId: string;
  contestTitle: string;
  published: boolean;
  /** Của lần công bố đang hiệu lực; null khi chưa công bố hoặc đã thu hồi */
  publishedAt: string | null;
  publicationId: string | null;
  prizeStructure: PrizeStructure;
  entries: ScoringEntry[];
}

/** GET /contests/{id}/results/history — mỗi lần công bố, mới nhất trước */
export interface ResultPublication {
  id: string;
  status: 'PUBLISHED' | 'REVOKED';
  publishedAt: string;
  publishedByName: string | null;
  revokedAt: string | null;
  revokedByName: string | null;
  revokeReason: string | null;
  resultCount: number;
  awardedCount: number;
}

export interface PublishedResult {
  ranking: number;
  submissionId: string;
  code: string;
  title: string;
  authorName: string | null;
  category: string | null;
  imageUrl: string | null;
  averageScore: number;
  prizeRank: PrizeRank | null;
  publishedAt: string;
}

/** Chuyển vòng */
export type AdvancementDecision = 'ADVANCED' | 'ELIMINATED';
export type AdvancementMode = 'MANUAL' | 'TOP_N' | 'MIN_SCORE';

export interface AdvancementCandidate {
  submissionId: string;
  code: string;
  title: string;
  category: string | null;
  imageUrl: string | null;
  averageScore: number | null;
  finalizedCount: number;
  assignedJudgeCount: number;
  recommendCount: number;
  eligible: boolean;
  ineligibleReason: string | null;
  currentDecision: AdvancementDecision | null;
  currentToRoundName: string | null;
}

export interface AdvancementOverview {
  fromRoundId: string;
  fromRoundName: string;
  /** null khi đây là vòng cuối */
  nextRoundId: string | null;
  nextRoundName: string | null;
  eligibleCount: number;
  candidates: AdvancementCandidate[];
}

export interface AdvancementRequest {
  toRoundId?: string;
  mode: AdvancementMode;
  submissionIds?: string[];
  topN?: number;
  minScore?: number;
  reason?: string;
  /** Chỉ khi vòng đang xét là vòng cuối: tên vòng chấm mới (bỏ trống = "Vòng chấm N") */
  newRoundName?: string;
  /** Chỉ khi vòng đang xét là vòng cuối: hạn chấm (yyyy-MM-dd) để hệ thống tạo vòng kế tiếp */
  newRoundDeadline?: string;
}

export interface AdvancementRecord {
  id: string;
  submissionId: string;
  submissionTitle: string | null;
  fromRoundName: string | null;
  toRoundName: string | null;
  decision: AdvancementDecision;
  averageScore: number | null;
  finalizedCount: number;
  recommendCount: number;
  rule: string | null;
  reason: string | null;
  decidedByName: string | null;
  decidedAt: string;
  /** false khi đã có quyết định mới hơn thay thế */
  current: boolean;
}

/** Bộ tiêu chí mẫu (Admin quản lý, Ban tổ chức áp vào cuộc thi) */
export interface CriteriaTemplate {
  id: string;
  name: string;
  description: string | null;
  /** Bộ mặc định đặc thù ảnh phim: sửa được, không xoá được */
  defaultTemplate: boolean;
  criteria: CriterionDraft[];
  updatedAt: string | null;
}

export interface CriteriaTemplateDraft {
  name: string;
  description: string;
  criteria: CriterionDraft[];
}

/** Nhật ký phiếu chấm */
export type EvaluationAuditAction = 'DRAFT_CREATED' | 'DRAFT_UPDATED' | 'FINALIZED';

export const AUDIT_ACTION_LABELS: Record<EvaluationAuditAction, string> = {
  DRAFT_CREATED: 'Tạo bản nháp',
  DRAFT_UPDATED: 'Sửa bản nháp',
  FINALIZED: 'Chốt phiếu',
};

export interface EvaluationAuditEntry {
  id: string;
  at: string;
  action: EvaluationAuditAction;
  evaluationId: string;
  submissionId: string;
  submissionTitle: string | null;
  roundName: string | null;
  judgeId: string;
  judgeName: string | null;
  totalScore: number | null;
  /** "criterionId=score;…" */
  scoresSnapshot: string | null;
  evaluationVersion: number;
}
