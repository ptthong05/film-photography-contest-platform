import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock3,
  Images,
  Loader2,
  Play,
  RefreshCw,
  ScanSearch,
  ShieldAlert,
  Tags,
} from "lucide-react";
import { useFetch } from "../../../hooks/useFetch";
import { authService } from "../../../services/authService";
import { submissionService } from "../../../services/submissionService";
import type { AiAnalysisResult, AiAnalysisStatus } from "../../../types/aiAnalysis";

const STATUS_LABEL: Record<AiAnalysisStatus, string> = {
  QUEUED: "Đang chờ phân tích",
  PROCESSING: "Đang phân tích",
  COMPLETED: "Đã hoàn tất phân tích",
  ERROR: "Phân tích thất bại",
};

const STATUS_STYLE: Record<AiAnalysisStatus, string> = {
  QUEUED: "bg-amber-50 text-amber-700 ring-amber-200",
  PROCESSING: "bg-blue-50 text-blue-700 ring-blue-200",
  COMPLETED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  ERROR: "bg-rose-50 text-rose-700 ring-rose-200",
};

function formatScore(score: number): string {
  return `${(score * 100).toFixed(1)}%`;
}

function formatCheckedAt(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString("vi-VN");
}

function parseSuggestedTags(json: string | null): string[] {
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((tag): tag is string => typeof tag === "string" && tag.trim() !== "");
  } catch {
    return [];
  }
}

/**
 * Ô tóm tắt AI dùng trong danh sách bài dự thi (SubmissionsView):
 * trạng thái lấy thật từ GET /api/submissions/{id}/ai-analysis theo từng bài.
 * Bài chỉ tồn tại ở dữ liệu local (chưa có ở backend) hoặc chưa từng phân tích
 * sẽ hiện "Chưa có dữ liệu phân tích" — không hiển thị số thay thế.
 */
export function AiAnalysisSummaryCell({ submissionId }: { submissionId: string }) {
  const fetcher = useCallback(() => submissionService.getAiAnalysis(submissionId), [submissionId]);
  const { data, isLoading, error } = useFetch(fetcher);

  if (isLoading) return <span className="text-[11px] text-slate-400">Đang kiểm tra…</span>;
  if (error) return <span className="text-[11px] font-medium text-rose-600">Chưa tải được dữ liệu AI</span>;
  if (!data) return <span className="text-[11px] text-slate-500">Chưa có dữ liệu phân tích</span>;

  if (data.status === "ERROR") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
        <ShieldAlert size={12} aria-hidden="true" /> Phân tích lỗi — cần xác minh thủ công
      </span>
    );
  }
  if (data.status === "QUEUED" || data.status === "PROCESSING") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700">
        <Loader2 size={12} className="animate-spin" aria-hidden="true" /> {STATUS_LABEL[data.status]}
      </span>
    );
  }
  const reasons = Array.isArray(data.flagReasons) ? data.flagReasons.filter(Boolean) : [];
  const hasAnyFlag = reasons.length > 0 || data.possibleDuplicate || data.aiGeneratedFlag === true;

  return (
    <div className="space-y-1.5 max-w-64">
      {hasAnyFlag ? (
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
            <AlertTriangle size={12} aria-hidden="true" />
            Vi phạm AI{reasons.length > 0 ? ` (${reasons.length})` : ""}
          </span>
          {reasons.length > 0 ? (
            <ul className="space-y-0.5 text-[11px] leading-4 text-rose-700">
              {reasons.slice(0, 3).map((reason, idx) => (
                <li key={idx} className="truncate" title={reason}>• {reason}</li>
              ))}
            </ul>
          ) : data.possibleDuplicate ? (
            <span className="block text-[11px] font-semibold text-rose-700">
              Nghi trùng lặp{data.similarityScore != null ? `: ${formatScore(data.similarityScore)}` : ""}
            </span>
          ) : null}
        </div>
      ) : (
        <div className="space-y-0.5">
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
            <CheckCircle2 size={12} aria-hidden="true" /> OK · AI đạt chuẩn
          </span>
          {data.similarityScore != null && (
            <span className="block text-[11px] text-slate-500">
              Tương đồng cao nhất: {formatScore(data.similarityScore)}
            </span>
          )}
        </div>
      )}
      {data.aiDetectionScore != null && (
        <span className="block text-[11px] text-slate-500">
          Nghi ngờ ảnh AI: <strong className="text-slate-700">{formatScore(data.aiDetectionScore)}</strong>
        </span>
      )}
    </div>
  );
}

interface VerifySubmissionCardProps {
  submissionId: string;
  submissionTitle?: string;
  submissionImageUrl?: string;
}

/**
 * Thẻ xác minh AI thật cho trang chi tiết bài dự thi (Organizer).
 * Mọi số liệu đều từ backend (bảng ai_analysis_results qua API):
 * - Task 21: cặp ảnh tương đồng + similarity score khi bị gắn cờ trùng lặp.
 * - Task 22: điểm nghi ngờ ảnh AI + trạng thái phân tích + thẻ gợi ý.
 * - Task 23: nút khởi tạo phân tích qua API khi bài chưa có kết quả.
 * - Task 24: trạng thái chờ/lỗi + nút chạy lại theo quyền + hướng dẫn xác minh thủ công.
 * Kết quả AI chỉ là tín hiệu hỗ trợ — quyết định cuối thuộc về Organizer.
 */
export function VerifySubmissionCard({ submissionId, submissionTitle, submissionImageUrl }: VerifySubmissionCardProps) {
  const [analysis, setAnalysis] = useState<AiAnalysisResult | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const canManage = authService.hasRole("ORGANIZER", "ADMIN");

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      setAnalysis(await submissionService.getAiAnalysis(submissionId));
      setHasLoaded(true);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Không tải được kết quả phân tích AI.");
    } finally {
      setIsLoading(false);
    }
  }, [submissionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRunAnalysis = async (isRetry: boolean) => {
    setIsRunning(true);
    setActionError(null);
    try {
      const result = isRetry
        ? await submissionService.retryAiAnalysis(submissionId)
        : await submissionService.startAiAnalysis(submissionId);
      setAnalysis(result);
      setHasLoaded(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Không khởi tạo được phân tích AI.");
    } finally {
      setIsRunning(false);
    }
  };

  const tags = parseSuggestedTags(analysis?.suggestedTagsJson ?? null);
  const isPending = analysis?.status === "QUEUED" || analysis?.status === "PROCESSING";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#0B356B]">
          <ScanSearch size={20} aria-hidden="true" /> Xác minh AI
        </h2>
        {analysis && (
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${STATUS_STYLE[analysis.status]}`}>
            {analysis.status === "COMPLETED" ? <CheckCircle2 size={13} aria-hidden="true" /> : analysis.status === "ERROR" ? <ShieldAlert size={13} aria-hidden="true" /> : <Clock3 size={13} aria-hidden="true" />}
            {STATUS_LABEL[analysis.status]}
          </span>
        )}
      </div>

      {isLoading && <p className="text-sm text-slate-500">Đang tải kết quả phân tích AI…</p>}

      {!isLoading && loadError && (
        <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <p className="font-semibold">Không tải được kết quả phân tích AI</p>
          <p className="mt-1">{loadError}</p>
          <button type="button" onClick={() => void load()} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer">
            <RefreshCw size={13} aria-hidden="true" /> Thử lại
          </button>
        </div>
      )}

      {!isLoading && !loadError && hasLoaded && !analysis && (
        <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <p className="font-semibold text-slate-700">Chưa có dữ liệu phân tích AI cho bài này</p>
          <p className="mt-1">
            Bài chưa từng được phân tích, hoặc chỉ tồn tại ở dữ liệu phía frontend nên backend chưa có kết quả.
            {canManage ? " Organizer có thể khởi tạo phân tích qua API:" : ""}
          </p>
          {canManage && (
            <button type="button" onClick={() => void handleRunAnalysis(false)} disabled={isRunning} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer">
              {isRunning ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              Chạy phân tích AI
            </button>
          )}
        </div>
      )}

      {!isLoading && !loadError && analysis && (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            {(analysis.aiModelName ?? analysis.modelName)
              ? <>Mô hình: <span className="font-semibold text-slate-700">{analysis.aiModelName ?? analysis.modelName}{analysis.aiModelVersion ? ` (${analysis.aiModelVersion})` : analysis.modelVersion ? ` (${analysis.modelVersion})` : ""}</span> · </>
              : null}
            {analysis.checkedAt ? <>Phân tích lúc: <span className="font-medium text-slate-700">{formatCheckedAt(analysis.checkedAt)}</span></> : "Chưa có thời điểm phân tích"}
          </p>

          {analysis.flagReasons && analysis.flagReasons.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-900">
              <p className="flex items-center gap-1.5 font-semibold text-amber-800">
                <AlertTriangle size={15} aria-hidden="true" /> Cảnh báo vi phạm quy tắc AI ({analysis.flagReasons.length})
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-amber-900">
                {analysis.flagReasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          )}

          {isPending && (
            <div className="flex items-start gap-2 rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800">
              <Loader2 size={16} className="mt-0.5 shrink-0 animate-spin" aria-hidden="true" />
              <p>Phân tích đang được xử lý ở backend (kiểm tra trùng lặp bằng perceptual hash và điểm nghi ngờ ảnh AI qua AI module). Bấm “Cập nhật trạng thái” sau ít giây để xem kết quả.</p>
            </div>
          )}

          {analysis.status === "ERROR" && (
            <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle size={15} aria-hidden="true" /> Phân tích AI thất bại</p>
              <p className="mt-1">{analysis.errorMessage ?? "AI module không phản hồi hoặc ảnh không tải được."}</p>
              <p className="mt-2 text-slate-700">
                <span className="font-semibold">Hướng dẫn kiểm tra:</span> Khi AI module đã sẵn sàng, bấm “Phân tích lại” để chạy lại kiểm tra ảnh tự động.
              </p>
            </div>
          )}

          {/* Task 21 — so sánh ảnh tương đồng */}
          <div className="rounded-xl bg-slate-50 px-4 py-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#0B356B]"><Images size={16} aria-hidden="true" /> Kiểm tra trùng lặp (perceptual hash)</h3>
            {analysis.similarityScore == null && !analysis.possibleDuplicate ? (
              <p className="mt-2 text-sm text-slate-600">Chưa có điểm tương đồng — phân tích chưa hoàn tất hoặc chưa chạy kiểm tra trùng lặp.</p>
            ) : analysis.possibleDuplicate ? (
              <div className="mt-2 space-y-3">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-rose-700">
                  <AlertTriangle size={15} aria-hidden="true" />
                  Nghi trùng lặp{analysis.similarityScore != null ? ` — độ tương đồng ${formatScore(analysis.similarityScore)}` : ""}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <figure>
                    {submissionImageUrl
                      ? <img src={submissionImageUrl} alt={submissionTitle ?? "Ảnh bài dự thi"} className="h-44 w-full rounded-lg border border-slate-200 object-cover" />
                      : <div className="flex h-44 w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-xs text-slate-500">Không có ảnh xem trước</div>}
                    <figcaption className="mt-1 text-xs font-medium text-slate-600">Ảnh của bài này</figcaption>
                  </figure>
                  <figure>
                    {analysis.matchedSubmissionImageUrl
                      ? <img src={analysis.matchedSubmissionImageUrl} alt="Ảnh bị nghi trùng lặp" className="h-44 w-full rounded-lg border border-rose-200 object-cover" />
                      : <div className="flex h-44 w-full items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-3 text-center text-xs text-rose-700">Chưa lấy được ảnh trùng khớp{analysis.matchedSubmissionId ? ` (mã bài: ${analysis.matchedSubmissionId})` : ""}</div>}
                    <figcaption className="mt-1 text-xs font-medium text-slate-600">Ảnh trùng khớp{analysis.matchedSubmissionId ? ` — bài ${analysis.matchedSubmissionId}` : ""}</figcaption>
                  </figure>
                </div>
                <p className="text-xs text-slate-500">Cờ trùng lặp chỉ là tín hiệu để Organizer điều tra thêm (cùng góc chụp không đủ kết luận) — hệ thống không tự loại bài.</p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-600">
                Chưa phát hiện ảnh trùng lặp trong cùng cuộc thi
                {analysis.similarityScore != null ? <> — độ tương đồng cao nhất ghi nhận: <strong className="text-slate-700">{formatScore(analysis.similarityScore)}</strong> (ngưỡng gắn cờ: 90.0%)</> : ""}.
              </p>
            )}
          </div>

          {/* Task 22 — phát hiện ảnh AI + thẻ gợi ý */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#0B356B]"><Bot size={16} aria-hidden="true" /> Phát hiện ảnh do AI tạo</h3>
              {analysis.aiDetectionScore != null ? (
                <p className="mt-2 text-sm text-slate-600">
                  Điểm nghi ngờ: <strong className="text-slate-800">{formatScore(analysis.aiDetectionScore)}</strong>
                </p>
              ) : (
                <p className="mt-2 text-sm text-slate-600">Chưa có điểm nghi ngờ từ mô hình.</p>
              )}
              {analysis.aiGeneratedFlag === true && <p className="mt-1 text-sm font-semibold text-rose-700">Đã gắn cờ nghi ngờ ảnh AI — cần Organizer xác minh.</p>}
              {analysis.aiGeneratedFlag === false && <p className="mt-1 text-sm text-slate-600">Mô hình không gắn cờ ảnh AI cho bài này.</p>}
              {analysis.aiGeneratedFlag == null && (
                <p className="mt-1 text-xs text-slate-500">Mô hình chỉ trả điểm nghi ngờ, không tự kết luận — Organizer là người xác minh cuối cùng.</p>
              )}
            </div>
            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#0B356B]"><Tags size={16} aria-hidden="true" /> Thẻ / thể loại gợi ý</h3>
              {tags.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <span key={tag} className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-200">{tag.startsWith("#") ? tag : `#${tag}`}</span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-600">Chưa có thẻ gợi ý.</p>
              )}
              <p className="mt-2 text-xs text-slate-500">Thẻ do mô hình gợi ý (CLIP zero-shot) — chỉ tham khảo, không tự gán thể loại cho bài.</p>
            </div>
          </div>

          {actionError && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{actionError}</p>}

          {canManage && (
            <div className="flex flex-wrap gap-2">
              {analysis.flagReasons && analysis.flagReasons.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-900">
              <p className="flex items-center gap-1.5 font-semibold text-amber-800">
                <AlertTriangle size={15} aria-hidden="true" /> Cảnh báo vi phạm quy tắc AI ({analysis.flagReasons.length})
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-amber-900">
                {analysis.flagReasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          )}

          {isPending && (
                <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer">
                  <RefreshCw size={14} aria-hidden="true" /> Cập nhật trạng thái
                </button>
              )}
              {(analysis.status === "ERROR" || analysis.status === "COMPLETED") && (
                <button type="button" onClick={() => void handleRunAnalysis(true)} disabled={isRunning} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer">
                  {isRunning ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
                  Phân tích lại
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
