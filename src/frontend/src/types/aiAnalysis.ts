/**
 * Khớp 1-1 với DTO `AiAnalysisResultResponse` của backend
 * (GET/POST /api/submissions/{id}/ai-analysis).
 * - `aiGeneratedFlag` cố ý có thể null: mô hình ViT chỉ trả điểm nghi ngờ,
 *   backend không tự kết luận ảnh AI — Organizer xác minh cuối cùng.
 * - `suggestedTagsJson` là chuỗi JSON do backend lưu (vd: '["Street","Portrait"]').
 */
export type AiAnalysisStatus = "QUEUED" | "PROCESSING" | "COMPLETED" | "ERROR";

export interface AiAnalysisResult {
  submissionId: string;
  modelName: string | null;
  modelVersion: string | null;
  aiModelName: string | null;
  aiModelVersion: string | null;
  tagModelName: string | null;
  tagModelVersion: string | null;
  similarityScore: number | null;
  matchedSubmissionId: string | null;
  matchedSubmissionImageUrl: string | null;
  possibleDuplicate: boolean;
  aiGeneratedFlag: boolean | null;
  aiDetectionScore: number | null;
  suggestedTagsJson: string | null;
  flagReasons?: string[];
  status: AiAnalysisStatus;
  errorMessage: string | null;
  checkedAt: string | null;
}
