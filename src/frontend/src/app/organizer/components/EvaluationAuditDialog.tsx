import { useEffect, useState } from "react";
import { ScrollText, X } from "lucide-react";
import { organizerJudgingService } from "../../../services/organizerJudgingService";
import { AUDIT_ACTION_LABELS, type EvaluationAuditAction, type EvaluationAuditEntry } from "../../../types/judgingAdmin";

interface EvaluationAuditDialogProps {
  contestId: string;
  /** Bỏ trống = nhật ký của cả cuộc thi */
  submissionId?: string;
  title: string;
  onClose: () => void;
}

const ACTION_STYLE: Record<EvaluationAuditAction, string> = {
  DRAFT_CREATED: "bg-slate-100 text-slate-700",
  DRAFT_UPDATED: "bg-blue-50 text-blue-700",
  FINALIZED: "bg-emerald-50 text-emerald-700",
};

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** "criterionId=score;…" → "Bố cục: 8 · Ánh sáng: 7.5"; tiêu chí đã bị xoá hiện là "Tiêu chí cũ" */
function snapshotText(snapshot: string | null, names: Map<string, string>): string {
  if (!snapshot) return "";
  return snapshot
    .split(";")
    .filter(Boolean)
    .map((part) => {
      const [id, score] = part.split("=");
      return `${names.get(id) ?? "Tiêu chí cũ"}: ${score}`;
    })
    .join(" · ");
}

/** Nhật ký phiếu chấm (task Chốt phiếu chấm): mỗi lần lưu nháp / chốt phiếu kèm điểm từng tiêu chí và phiên bản */
export function EvaluationAuditDialog({ contestId, submissionId, title, onClose }: EvaluationAuditDialogProps) {
  const [entries, setEntries] = useState<EvaluationAuditEntry[] | null>(null);
  const [criterionNames, setCriterionNames] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    organizerJudgingService
      .getEvaluationAudits(contestId, submissionId)
      .then((items) => {
        if (!cancelled) setEntries([...items].sort((a, b) => b.at.localeCompare(a.at)));
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Không tải được nhật ký phiếu chấm");
      });
    // Tên tiêu chí chỉ để hiển thị điểm chi tiết; lỗi thì vẫn xem được nhật ký
    organizerJudgingService
      .getSetup(contestId)
      .then((setup) => {
        if (!cancelled) setCriterionNames(new Map(setup.criteria.map((item) => [item.id, item.name])));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [contestId, submissionId]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="audit-title" onClick={onClose}>
      <div className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-5">
          <div>
            <h3 id="audit-title" className="flex items-center gap-2 text-base font-bold text-[#0B356B]"><ScrollText size={18} className="text-blue-600" />Nhật ký phiếu chấm</h3>
            <p className="mt-1 text-xs text-slate-500">{title} · Mỗi lần giám khảo lưu nháp hoặc chốt phiếu đều được ghi lại. Phiếu đã chốt không sửa được.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {error ? (
            <p role="alert" className="p-6 text-sm text-rose-600">{error}</p>
          ) : entries === null ? (
            <p role="status" className="p-6 text-sm text-slate-500">Đang tải nhật ký...</p>
          ) : entries.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">Chưa có phiếu chấm nào được lưu.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Thời điểm</th>
                  <th className="px-4 py-2.5">Thao tác</th>
                  <th className="px-4 py-2.5">Giám khảo</th>
                  {!submissionId && <th className="px-4 py-2.5">Bài dự thi</th>}
                  <th className="px-4 py-2.5">Điểm</th>
                  <th className="px-4 py-2.5 text-right">Phiên bản</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => (
                  <tr key={entry.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-600">{formatDateTime(entry.at)}</td>
                    <td className="px-4 py-2.5"><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${ACTION_STYLE[entry.action]}`}>{AUDIT_ACTION_LABELS[entry.action]}</span></td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{entry.judgeName ?? "Giám khảo"}<p className="font-normal text-slate-400">{entry.roundName ?? ""}</p></td>
                    {!submissionId && <td className="px-4 py-2.5 text-slate-700">{entry.submissionTitle ?? "—"}</td>}
                    <td className="px-4 py-2.5">
                      <b className="text-blue-700">{entry.totalScore !== null ? entry.totalScore.toFixed(1) : "—"}</b>
                      <p className="mt-0.5 text-slate-500">{snapshotText(entry.scoresSnapshot, criterionNames)}</p>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate-500">v{entry.evaluationVersion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
