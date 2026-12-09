import type { PrizeRank } from './judgingAdmin';

/** GET /participant/me/results — kết quả bài của thí sinh sau khi cuộc thi công bố */
export interface ParticipantResult {
  contestId: string;
  contestTitle: string;
  publishedAt: string;
  submissionId: string;
  code: string;
  title: string;
  category: string | null;
  imageUrl: string | null;
  /** null khi bài chưa có phiếu chấm chính thức nên không được xếp hạng */
  ranking: number | null;
  averageScore: number | null;
  prizeRank: PrizeRank | null;
  roundName: string | null;
  criteria: { name: string; maxScore: number; weight: number; averageScore: number | null }[];
  /** Giám khảo được ẩn danh ("Giám khảo 1"…) */
  judgeFeedback: { judgeLabel: string; totalScore: number; comment: string | null }[];
}
