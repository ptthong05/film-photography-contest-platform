import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, CircleSlash, GitBranch, History, ListChecks, Medal, Trophy } from "lucide-react";
import { organizerJudgingService } from "../../../services/organizerJudgingService";
import type { Contest } from "../../../types/contest";
import type { JudgingRound } from "../../../types/judge";
import type { AdvancementCandidate, AdvancementMode, AdvancementOverview, AdvancementRecord } from "../../../types/judgingAdmin";
import { formatDate } from "../../../utils/formatDate";
import { PageHeader } from "./PageHeader";

interface RoundAdvancementPageProps {
  contests: Contest[];
  initialContestId: string;
  onBack: () => void;
  /** Gọi sau khi ghi quyết định để màn phân công tải lại bài hợp lệ của vòng mới */
  onDecided: (contestId: string) => void;
  onNotify: (message: string, type: "success" | "error" | "info") => void;
}

const SCORE_EPSILON = 1e-9;
const MAX_REASON_LENGTH = 500;

const MODES: { id: AdvancementMode; label: string; description: string }[] = [
  { id: "TOP_N", label: "Lấy N bài điểm cao nhất", description: "Bài bằng điểm ở ngưỡng cắt cùng qua vòng." },
  { id: "MIN_SCORE", label: "Theo điểm tối thiểu", description: "Bài có điểm trung bình từ mức này trở lên qua vòng." },
  { id: "MANUAL", label: "Chọn thủ công", description: "Đánh dấu từng bài qua vòng trong danh sách." },
];

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function daysFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

/** "TOP_N:3" → "Top 3"; "MIN_SCORE:8.0" → "Điểm từ 8.0"; "MANUAL" → "Chọn thủ công" */
function ruleLabel(rule: string | null): string {
  if (!rule) return "—";
  const [kind, value] = rule.split(":");
  if (kind === "TOP_N") return `Top ${value}`;
  if (kind === "MIN_SCORE") return `Điểm từ ${value}`;
  return "Chọn thủ công";
}

function byScoreDesc(a: AdvancementCandidate, b: AdvancementCandidate): number {
  if (a.averageScore === null) return b.averageScore === null ? 0 : 1;
  if (b.averageScore === null) return -1;
  return b.averageScore - a.averageScore;
}

/** Dự kiến bài qua vòng, cùng cách backend chọn (TOP_N giữ cả bài bằng điểm ở ngưỡng cắt) */
function previewAdvanced(eligible: AdvancementCandidate[], mode: AdvancementMode, topN: number, minScore: number, selected: Set<string>): Set<string> {
  if (mode === "MANUAL") return new Set(eligible.filter((item) => selected.has(item.submissionId)).map((item) => item.submissionId));
  if (mode === "MIN_SCORE") {
    return new Set(eligible.filter((item) => item.averageScore !== null && item.averageScore >= minScore - SCORE_EPSILON).map((item) => item.submissionId));
  }
  const sorted = [...eligible].sort(byScoreDesc);
  const n = Math.min(Math.max(0, Math.floor(topN)), sorted.length);
  if (n === 0) return new Set();
  const cutoff = sorted[n - 1].averageScore;
  if (cutoff === null) return new Set();
  return new Set(sorted.filter((item) => item.averageScore !== null && item.averageScore >= cutoff - SCORE_EPSILON).map((item) => item.submissionId));
}

/** Chuyển vòng: xem bài đủ điều kiện ở một vòng, chọn bài qua vòng sau và xem lịch sử quyết định */
export function RoundAdvancementPage({ contests, initialContestId, onBack, onDecided, onNotify }: RoundAdvancementPageProps) {
  const [contestId, setContestId] = useState(initialContestId || contests[0]?.id || "");
  const [rounds, setRounds] = useState<JudgingRound[]>([]);
  const [roundId, setRoundId] = useState("");
  const [overview, setOverview] = useState<AdvancementOverview | null>(null);
  const [history, setHistory] = useState<AdvancementRecord[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<AdvancementMode>("TOP_N");
  const [topN, setTopN] = useState(3);
  const [minScore, setMinScore] = useState(8);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState("");
  const [newRoundName, setNewRoundName] = useState("");
  const [newRoundDeadline, setNewRoundDeadline] = useState(() => daysFromToday(14));
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Vòng của cuộc thi; mặc định xét vòng mới nhất
  useEffect(() => {
    if (!contestId) return;
    let cancelled = false;
    setRounds([]);
    setRoundId("");
    setOverview(null);
    setLoadError(null);
    organizerJudgingService
      .getSetup(contestId)
      .then((setup) => {
        if (cancelled) return;
        const sorted = [...setup.rounds].sort((a, b) => a.order - b.order);
        setRounds(sorted);
        setRoundId(sorted[sorted.length - 1]?.id ?? "");
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(errorMessage(err, "Không tải được vòng chấm của cuộc thi"));
      });
    return () => {
      cancelled = true;
    };
  }, [contestId]);

  const loadOverview = useCallback(async () => {
    if (!contestId || !roundId) return;
    try {
      const [nextOverview, nextHistory] = await Promise.all([
        organizerJudgingService.getAdvancement(contestId, roundId),
        organizerJudgingService.getAdvancementHistory(contestId),
      ]);
      setOverview(nextOverview);
      setHistory(nextHistory);
      setLoadError(null);
    } catch (err: unknown) {
      setLoadError(errorMessage(err, "Không tải được danh sách bài của vòng"));
    }
  }, [contestId, roundId]);

  useEffect(() => {
    setOverview(null);
    setSelected(new Set());
    void loadOverview();
  }, [loadOverview]);

  const candidates = overview?.candidates ?? [];
  const eligible = useMemo(() => candidates.filter((item) => item.eligible), [candidates]);
  const advanced = useMemo(() => previewAdvanced(eligible, mode, topN, minScore, selected), [eligible, mode, topN, minScore, selected]);
  const isLastRound = Boolean(overview && !overview.nextRoundId);
  const nextRoundLabel = overview?.nextRoundName ?? (newRoundName.trim() || `Vòng chấm ${rounds.length + 1}`);
  const deadlineInvalid = isLastRound && (!newRoundDeadline || newRoundDeadline < daysFromToday(0));
  const inputInvalid = (mode === "TOP_N" && !(topN >= 1)) || (mode === "MIN_SCORE" && !(minScore >= 0 && minScore <= 10));
  const canSubmit = Boolean(overview) && eligible.length > 0 && !inputInvalid && !deadlineInvalid && !isSubmitting;

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = async () => {
    if (!overview || !canSubmit) return;
    const stopped = eligible.length - advanced.size;
    const target = isLastRound ? `vòng mới "${nextRoundLabel}" (hạn chấm ${formatDate(newRoundDeadline)})` : `"${nextRoundLabel}"`;
    if (!window.confirm(`${advanced.size} bài qua ${target}, ${stopped} bài dừng ở "${overview.fromRoundName}". Quyết định cũ của các bài này (nếu có) được giữ lại trong lịch sử. Tiếp tục?`)) return;
    setIsSubmitting(true);
    try {
      await organizerJudgingService.decideAdvancement(contestId, roundId, {
        mode,
        topN: mode === "TOP_N" ? topN : undefined,
        minScore: mode === "MIN_SCORE" ? minScore : undefined,
        submissionIds: mode === "MANUAL" ? [...advanced] : undefined,
        reason: reason.trim() || undefined,
        newRoundName: isLastRound ? newRoundName.trim() || undefined : undefined,
        newRoundDeadline: isLastRound ? newRoundDeadline : undefined,
      });
      onNotify(`Đã chuyển ${advanced.size} bài sang ${isLastRound ? `vòng mới "${nextRoundLabel}"` : `"${nextRoundLabel}"`}. Hãy phân công giám khảo cho vòng này.`, "success");
      setReason("");
      onDecided(contestId);
      if (isLastRound) {
        // Vòng mới vừa được tạo: tải lại danh sách vòng nhưng vẫn ở vòng đang xét
        const setup = await organizerJudgingService.getSetup(contestId);
        setRounds([...setup.rounds].sort((a, b) => a.order - b.order));
      }
      await loadOverview();
    } catch (err: unknown) {
      onNotify(errorMessage(err, "Không chuyển vòng được"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentAdvanced = candidates.filter((item) => item.currentDecision === "ADVANCED").length;
  const currentEliminated = candidates.filter((item) => item.currentDecision === "ELIMINATED").length;

  return (
    <div className="space-y-6 pb-12">
      <PageHeader
        eyebrow="CHUYỂN VÒNG"
        title="Chuyển bài sang vòng sau"
        subtitle="Chỉ xét bài mà mọi giám khảo được phân công đã chốt phiếu. Bài qua vòng mới được phân công và chấm ở vòng sau."
        onBack={onBack}
      />

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
          <label className="text-xs font-semibold text-slate-700">
            Cuộc thi
            <select value={contestId} onChange={(event) => setContestId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500">
              {contests.map((contest) => <option key={contest.id} value={contest.id}>{contest.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Vòng đang xét
            <select value={roundId} onChange={(event) => setRoundId(event.target.value)} disabled={!rounds.length} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-blue-500 disabled:bg-slate-50">
              {!rounds.length && <option value="">Chưa có vòng chấm</option>}
              {rounds.map((round) => <option key={round.id} value={round.id}>{round.order}. {round.name}</option>)}
            </select>
          </label>
          {overview && (
            <p className="flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2.5 text-sm font-semibold text-blue-800">
              {overview.fromRoundName} <ArrowRight size={16} /> {overview.nextRoundName ?? "Vòng mới (tạo khi chuyển vòng)"}
            </p>
          )}
        </div>
        {!rounds.length && !loadError && contestId && (
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Cuộc thi chưa có vòng chấm. Vòng chấm 1 được tạo khi phân công giám khảo lần đầu.</p>
        )}
        {loadError && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{loadError}</p>}
      </section>

      {overview && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Bài ở vòng</p><p className="mt-1 text-2xl font-black text-[#0B356B]">{candidates.length}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Đủ điều kiện xét</p><p className="mt-1 text-2xl font-black text-emerald-700">{overview.eligibleCount}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Đã qua vòng</p><p className="mt-1 text-2xl font-black text-blue-700">{currentAdvanced}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs text-slate-500">Dừng ở vòng này</p><p className="mt-1 text-2xl font-black text-slate-600">{currentEliminated}</p></div>
        </div>
      )}

      {overview && (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-8">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="flex items-center gap-2 font-bold text-[#0B356B]"><ListChecks size={18} className="text-blue-600" />Bài dự thi ở {overview.fromRoundName}</h2>
              <p className="mt-0.5 text-xs text-slate-500">Xếp theo điểm trung bình phiếu đã chốt. Cột &ldquo;Dự kiến&rdquo; cập nhật theo cách xét bạn chọn bên phải.</p>
            </div>
            {candidates.length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-slate-500">Vòng này chưa có bài hợp lệ.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      {mode === "MANUAL" && <th className="w-10 px-3 py-3"><span className="sr-only">Chọn</span></th>}
                      <th className="px-3 py-3">Bài dự thi</th>
                      <th className="px-3 py-3 text-right">Điểm TB</th>
                      <th className="px-3 py-3 text-center">Phiếu đã chốt</th>
                      <th className="px-3 py-3 text-center">Đề xuất qua vòng</th>
                      <th className="px-3 py-3">Quyết định hiện hành</th>
                      <th className="px-3 py-3">Dự kiến</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {candidates.map((item) => {
                      const willAdvance = advanced.has(item.submissionId);
                      return (
                        <tr key={item.submissionId} className={item.eligible ? "hover:bg-blue-50/30" : "bg-slate-50/60 text-slate-500"}>
                          {mode === "MANUAL" && (
                            <td className="px-3 py-3">
                              <input type="checkbox" disabled={!item.eligible} checked={selected.has(item.submissionId)} onChange={() => toggle(item.submissionId)} aria-label={`Chọn bài ${item.title} qua vòng`} className="size-4 accent-blue-600" />
                            </td>
                          )}
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-3">
                              {item.imageUrl ? <img src={item.imageUrl} alt="" className="size-11 shrink-0 rounded-lg border border-slate-200 object-cover" /> : <div className="size-11 shrink-0 rounded-lg bg-slate-100" />}
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-800">{item.title}</p>
                                <p className="text-xs text-slate-500">{item.code}{item.category ? ` · ${item.category}` : ""}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-bold tabular-nums text-blue-700">{item.averageScore !== null ? item.averageScore.toFixed(1) : "—"}</td>
                          <td className="px-3 py-3 text-center text-xs">
                            {item.finalizedCount}/{item.assignedJudgeCount}
                            {!item.eligible && item.ineligibleReason && <p className="mt-0.5 text-[11px] font-semibold text-amber-700">{item.ineligibleReason}</p>}
                          </td>
                          <td className="px-3 py-3 text-center text-xs">{item.recommendCount > 0 ? `${item.recommendCount} giám khảo` : "—"}</td>
                          <td className="px-3 py-3 text-xs">
                            {item.currentDecision === "ADVANCED" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-1 font-semibold text-blue-700"><CheckCircle2 size={12} />Đã qua {item.currentToRoundName ?? "vòng sau"}</span>
                            ) : item.currentDecision === "ELIMINATED" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-600"><CircleSlash size={12} />Dừng ở vòng này</span>
                            ) : (
                              <span className="text-slate-400">Chưa xét</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-xs">
                            {!item.eligible ? (
                              <span className="text-slate-400">Chưa đủ điều kiện</span>
                            ) : willAdvance ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 font-bold text-emerald-700"><ArrowRight size={12} />Qua vòng</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-1 font-semibold text-rose-700">Dừng</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-6 lg:col-span-4">
            <h2 className="flex items-center gap-2 font-bold text-[#0B356B]"><GitBranch size={18} className="text-blue-600" />Cách xét qua vòng</h2>
            <div className="space-y-2">
              {MODES.map((item) => (
                <label key={item.id} className={`flex cursor-pointer gap-2.5 rounded-xl border p-3 text-xs ${mode === item.id ? "border-blue-500 bg-blue-50/60" : "border-slate-200 hover:border-slate-300"}`}>
                  <input type="radio" name="advancement-mode" checked={mode === item.id} onChange={() => setMode(item.id)} className="mt-0.5 accent-blue-600" />
                  <span><b className="text-slate-800">{item.label}</b><span className="mt-0.5 block text-slate-500">{item.description}</span></span>
                </label>
              ))}
            </div>
            {mode === "TOP_N" && (
              <label className="block text-xs font-semibold text-slate-700">
                Số bài qua vòng
                <input type="number" min={1} value={topN} onChange={(event) => setTopN(Number(event.target.value))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500" />
              </label>
            )}
            {mode === "MIN_SCORE" && (
              <label className="block text-xs font-semibold text-slate-700">
                Điểm trung bình tối thiểu (0–10)
                <input type="number" min={0} max={10} step={0.5} value={minScore} onChange={(event) => setMinScore(Number(event.target.value))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500" />
              </label>
            )}
            {isLastRound && (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                <p className="text-xs text-amber-900"><b>{overview.fromRoundName}</b> đang là vòng cuối. Hệ thống tạo vòng chấm mới cùng lúc với quyết định này.</p>
                <label className="block text-xs font-semibold text-slate-700">
                  Tên vòng mới
                  <input value={newRoundName} maxLength={150} onChange={(event) => setNewRoundName(event.target.value)} placeholder={`Vòng chấm ${rounds.length + 1}`} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Hạn chấm vòng mới <span className="text-rose-500">*</span>
                  <input type="date" value={newRoundDeadline} min={daysFromToday(0)} onChange={(event) => setNewRoundDeadline(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500" />
                </label>
              </div>
            )}
            <label className="block text-xs font-semibold text-slate-700">
              Lý do / ghi chú (không bắt buộc)
              <textarea rows={2} maxLength={MAX_REASON_LENGTH} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Ví dụ: Hội đồng thống nhất chọn 10 bài vào chung khảo" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500" />
            </label>
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
              <p className="flex justify-between"><span>Qua <b>{nextRoundLabel}</b></span><b className="text-emerald-700">{advanced.size} bài</b></p>
              <p className="mt-1 flex justify-between"><span>Dừng ở {overview.fromRoundName}</span><b className="text-rose-700">{eligible.length - advanced.size} bài</b></p>
              {candidates.length > eligible.length && <p className="mt-1 text-[11px] text-slate-500">{candidates.length - eligible.length} bài chưa đủ điều kiện sẽ không bị ghi quyết định.</p>}
            </div>
            <button type="button" disabled={!canSubmit} onClick={() => void submit()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-md hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              <Medal size={16} /> {isSubmitting ? "Đang lưu quyết định..." : "Xác nhận chuyển vòng"}
            </button>
            {eligible.length === 0 && <p className="text-[11px] text-amber-700">Chưa có bài đủ điều kiện: mọi giám khảo được phân công phải chốt phiếu ở vòng này.</p>}
          </section>
        </div>
      )}

      {overview && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="flex items-center gap-2 font-bold text-[#0B356B]"><History size={18} className="text-blue-600" />Lịch sử quyết định chuyển vòng</h2>
            <p className="mt-0.5 text-xs text-slate-500">Quyết định mới không xoá quyết định cũ; bản bị thay thế được đánh dấu.</p>
          </div>
          {history.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">Cuộc thi chưa có quyết định chuyển vòng nào.</p>
          ) : (
            <div className="max-h-96 overflow-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Thời điểm</th>
                    <th className="px-4 py-2.5">Bài dự thi</th>
                    <th className="px-4 py-2.5">Vòng</th>
                    <th className="px-4 py-2.5">Quyết định</th>
                    <th className="px-4 py-2.5 text-right">Điểm TB</th>
                    <th className="px-4 py-2.5">Cách xét / lý do</th>
                    <th className="px-4 py-2.5">Người quyết định</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((item) => (
                    <tr key={item.id} className={item.current ? "" : "text-slate-400"}>
                      <td className="whitespace-nowrap px-4 py-2.5">{formatDate(item.decidedAt)}</td>
                      <td className="px-4 py-2.5 font-semibold">{item.submissionTitle ?? "—"}</td>
                      <td className="whitespace-nowrap px-4 py-2.5">{item.fromRoundName} → {item.toRoundName}</td>
                      <td className="px-4 py-2.5">
                        <span className={`rounded-full px-2 py-0.5 font-bold ${item.decision === "ADVANCED" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{item.decision === "ADVANCED" ? "Qua vòng" : "Dừng"}</span>
                        {!item.current && <span className="ml-1.5 text-[11px] italic">(đã thay thế)</span>}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{item.averageScore !== null ? item.averageScore.toFixed(1) : "—"}</td>
                      <td className="px-4 py-2.5">{ruleLabel(item.rule)}{item.reason ? <span className="block italic">&ldquo;{item.reason}&rdquo;</span> : null}</td>
                      <td className="px-4 py-2.5">{item.decidedByName ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {!overview && !loadError && rounds.length > 0 && <p role="status" className="text-sm text-slate-500"><Trophy size={14} className="mr-1 inline" />Đang tải bài của vòng...</p>}
    </div>
  );
}
