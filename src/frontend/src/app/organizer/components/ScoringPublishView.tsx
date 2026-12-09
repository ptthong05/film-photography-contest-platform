import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, Clock, FileImage, History, Megaphone, RotateCcw, ScrollText, Search, Settings2, ShieldCheck, Trophy, X } from "lucide-react";
import { StateMessage } from "../../../components/StateMessage";
import { Toast, type ToastNotice } from "../../../components/Toast";
import { useFetch } from "../../../hooks/useFetch";
import { organizerJudgingService } from "../../../services/organizerJudgingService";
import {
  PRIZE_LABELS,
  TIE_BREAK_INFO,
  type AssignmentSetup,
  type ContestScoring,
  type PrizeRank,
  type PrizeStructure,
  type PublishReadiness,
  type ResultPublication,
  type ScoringEntry,
  type TieBreakRule,
} from "../../../types/judgingAdmin";
import { formatDate } from "../../../utils/formatDate";
import { EvaluationAuditDialog } from "./EvaluationAuditDialog";
import { OrganizerPageHeader } from "./OrganizerPageHeader";

type StatusFilter = "ALL" | "EVALUATED" | "WAITING";
type Item = ScoringEntry & { contestId: string; contestTitle: string; published: boolean };

const PRIZE_OPTIONS: PrizeRank[] = ["FIRST", "SECOND", "THIRD", "HONORABLE"];
const TIE_BREAK_OPTIONS: TieBreakRule[] = ["SUBMITTED_EARLIER", "TOP_CRITERION", "SHARED_RANK"];
const MIN_REASON_LENGTH = 5;

type SlotCounts = Pick<PrizeStructure, "first" | "second" | "third" | "honorable">;
type StructureDraft = SlotCounts & { tieBreak: TieBreakRule };
/** Lọc bảng điểm của một cuộc thi theo vòng / hạng mục; rỗng = bảng xếp hạng chung để công bố */
type ViewFilter = { roundId: string; category: string };
const NO_FILTER: ViewFilter = { roundId: "", category: "" };
type AuditTarget = { contestId: string; submissionId?: string; title: string };

/** Danh sách giải theo thứ tự trao: các suất Nhất, rồi Nhì, Ba, Khuyến khích */
function prizeSlots(structure: SlotCounts): PrizeRank[] {
  return [
    ...Array<PrizeRank>(structure.first).fill("FIRST"),
    ...Array<PrizeRank>(structure.second).fill("SECOND"),
    ...Array<PrizeRank>(structure.third).fill("THIRD"),
    ...Array<PrizeRank>(structure.honorable).fill("HONORABLE"),
  ];
}

/**
 * Gợi ý giải giống cách backend tự trao: lần lượt theo thứ hạng và cơ cấu giải; quy tắc Đồng hạng thì bài cùng hạng
 * với bài vừa nhận giải nhận cùng giải đó. Ban tổ chức đổi lại trước khi công bố.
 */
function suggestPrizes(scoring: ContestScoring): Record<string, PrizeRank | ""> {
  const slots = prizeSlots(scoring.prizeStructure);
  const shared = scoring.prizeStructure.tieBreak === "SHARED_RANK";
  const suggestions: Record<string, PrizeRank | ""> = {};
  let next = 0;
  let previousRank: number | null = null;
  let previousPrize: PrizeRank | "" = "";
  scoring.entries
    .filter((entry) => entry.viewRank !== null)
    .sort((a, b) => (a.viewRank ?? 0) - (b.viewRank ?? 0))
    .forEach((entry) => {
      const prize = shared && previousPrize && entry.viewRank === previousRank ? previousPrize : slots[next++] ?? "";
      suggestions[entry.submission.id] = prize;
      previousRank = entry.viewRank;
      previousPrize = prize;
    });
  return suggestions;
}

function tieBreakOf(structure: PrizeStructure): TieBreakRule {
  return structure.tieBreak ?? "SUBMITTED_EARLIER";
}

function structureSummary(structure: SlotCounts): string {
  return `${structure.first} Nhất · ${structure.second} Nhì · ${structure.third} Ba · ${structure.honorable} Khuyến khích`;
}

/** Nhãn thứ hạng của một dòng: hạng chính thức sau công bố, hạng tạm tính, hoặc hạng trong phạm vi lọc */
function rankLabel(item: ScoringEntry & { published: boolean }, filterActive: boolean): string | null {
  if (filterActive) return item.viewRank !== null ? `Hạng ${item.viewRank} trong bộ lọc` : null;
  if (item.published) return item.ranking !== null ? `Hạng ${item.ranking}` : null;
  return item.viewRank !== null ? `Tạm xếp hạng ${item.viewRank}` : null;
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function ScoringPublishView() {
  const contestsQuery = useFetch(organizerJudgingService.getContests);
  const [scorings, setScorings] = useState<Record<string, ContestScoring>>({});
  const [prizeDrafts, setPrizeDrafts] = useState<Record<string, Record<string, PrizeRank | "">>>({});
  const [selectedContestId, setSelectedContestId] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [keyword, setKeyword] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [histories, setHistories] = useState<Record<string, ResultPublication[]>>({});
  const [revokeReason, setRevokeReason] = useState<string | null>(null);
  const [structureDraft, setStructureDraft] = useState<StructureDraft | null>(null);
  const [readiness, setReadiness] = useState<Record<string, PublishReadiness>>({});
  const [setups, setSetups] = useState<Record<string, AssignmentSetup>>({});
  const [viewFilter, setViewFilter] = useState<ViewFilter>(NO_FILTER);
  const [filteredScoring, setFilteredScoring] = useState<ContestScoring | null>(null);
  const [auditTarget, setAuditTarget] = useState<AuditTarget | null>(null);

  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    setToast({ id: Date.now(), message, type });
  };

  const loadScoring = useCallback(async (contestId: string) => {
    const scoring = await organizerJudgingService.getScoring(contestId);
    setScorings((current) => ({ ...current, [contestId]: scoring }));
    setPrizeDrafts((current) => ({ ...current, [contestId]: suggestPrizes(scoring) }));
  }, []);

  const loadHistory = useCallback(async (contestId: string) => {
    try {
      const history = await organizerJudgingService.getHistory(contestId);
      setHistories((current) => ({ ...current, [contestId]: history }));
    } catch {
      // Lịch sử chỉ để tham khảo, lỗi thì bỏ trống
    }
  }, []);

  const loadReadiness = useCallback(async (contestId: string) => {
    try {
      const value = await organizerJudgingService.getReadiness(contestId);
      setReadiness((current) => ({ ...current, [contestId]: value }));
    } catch {
      // Không tải được thì không chặn nút công bố; backend vẫn kiểm tra lại điều kiện khi công bố
    }
  }, []);

  useEffect(() => {
    setViewFilter(NO_FILTER);
    setFilteredScoring(null);
    if (selectedContestId === "ALL") return;
    void loadHistory(selectedContestId);
    void loadReadiness(selectedContestId);
    organizerJudgingService
      .getSetup(selectedContestId)
      .then((setup) => setSetups((current) => ({ ...current, [selectedContestId]: setup })))
      .catch(() => undefined);
  }, [selectedContestId, loadHistory, loadReadiness]);

  const filterActive = selectedContestId !== "ALL" && Boolean(viewFilter.roundId || viewFilter.category);

  useEffect(() => {
    if (!filterActive) return;
    let cancelled = false;
    setFilteredScoring(null);
    organizerJudgingService
      .getScoring(selectedContestId, viewFilter)
      .then((scoring) => {
        if (!cancelled) setFilteredScoring(scoring);
      })
      .catch((err: unknown) => {
        if (!cancelled) setToast({ id: Date.now(), message: errorMessage(err, "Không lọc được bảng điểm"), type: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [filterActive, selectedContestId, viewFilter]);

  useEffect(() => {
    if (!contestsQuery.data) return;
    void Promise.all(contestsQuery.data.map((contest) => loadScoring(contest.id).catch(() => undefined)));
  }, [contestsQuery.data, loadScoring]);

  const contests = contestsQuery.data ?? [];
  const items: Item[] = useMemo(() => contests.flatMap((contest) => {
    const scoring = filterActive && contest.id === selectedContestId ? filteredScoring : scorings[contest.id];
    if (!scoring) return [];
    return scoring.entries.map((entry) => ({ ...entry, contestId: contest.id, contestTitle: contest.name, published: scoring.published }));
  }), [contests, scorings, filterActive, selectedContestId, filteredScoring]);

  const filteredItems = items.filter((item) => {
    if (selectedContestId !== "ALL" && item.contestId !== selectedContestId) return false;
    if (statusFilter === "EVALUATED" && item.averageScore === null) return false;
    if (statusFilter === "WAITING" && item.averageScore !== null) return false;
    const query = keyword.trim().toLowerCase();
    return !query || `${item.submission.title} ${item.submission.code} ${item.authorName ?? ""} ${item.contestTitle}`.toLowerCase().includes(query);
  });

  const target = selectedContestId === "ALL" ? items : items.filter((item) => item.contestId === selectedContestId);
  const evaluated = target.filter((item) => item.averageScore !== null);
  const maxScore = evaluated.length ? Math.max(...evaluated.map((item) => item.averageScore ?? 0)) : 0;
  const selectedScoring = selectedContestId === "ALL" ? undefined : scorings[selectedContestId];
  const selectedReadiness = selectedContestId === "ALL" ? undefined : readiness[selectedContestId];
  const selectedSetup = selectedContestId === "ALL" ? undefined : setups[selectedContestId];
  const notReady = Boolean(selectedReadiness && !selectedReadiness.ready);
  const categoryOptions = useMemo(() => {
    const names = (selectedScoring?.entries ?? []).map((entry) => entry.submission.category?.trim()).filter((name): name is string => Boolean(name));
    return [...new Set(names)].sort((a, b) => a.localeCompare(b, "vi"));
  }, [selectedScoring]);
  const drafts = prizeDrafts[selectedContestId] ?? {};

  const setPrize = (contestId: string, submissionId: string, prize: PrizeRank | "") =>
    setPrizeDrafts((current) => ({ ...current, [contestId]: { ...(current[contestId] ?? {}), [submissionId]: prize } }));

  const publish = async () => {
    if (!selectedScoring) return;
    const awards = Object.entries(drafts)
      .filter((entry): entry is [string, PrizeRank] => entry[1] !== "")
      .map(([submissionId, prizeRank]) => ({ submissionId, prizeRank }));
    if (!window.confirm(`Công bố kết quả cuộc thi "${selectedScoring.contestTitle}" với ${awards.length} giải? Sau khi công bố, giám khảo không chấm thêm được.`)) return;
    setIsWorking(true);
    try {
      const scoring = await organizerJudgingService.publish(selectedScoring.contestId, awards);
      setScorings((current) => ({ ...current, [scoring.contestId]: scoring }));
      void loadHistory(scoring.contestId);
      showToast("Đã công bố kết quả cuộc thi và đưa bài đạt giải vào Kho lưu trữ", "success");
    } catch (err: unknown) {
      showToast(errorMessage(err, "Không công bố được kết quả"), "error");
      void loadReadiness(selectedScoring.contestId);
    } finally {
      setIsWorking(false);
    }
  };

  const revoke = async () => {
    if (!selectedScoring || revokeReason === null) return;
    const reason = revokeReason.trim();
    if (reason.length < MIN_REASON_LENGTH) {
      showToast(`Lý do thu hồi cần ít nhất ${MIN_REASON_LENGTH} ký tự`, "error");
      return;
    }
    setIsWorking(true);
    try {
      await organizerJudgingService.revokeResults(selectedScoring.contestId, reason);
      await Promise.all([loadScoring(selectedScoring.contestId), loadHistory(selectedScoring.contestId), loadReadiness(selectedScoring.contestId)]);
      setRevokeReason(null);
      showToast("Đã thu hồi công bố. Điểm và lịch sử vẫn được lưu lại.", "info");
    } catch (err: unknown) {
      showToast(errorMessage(err, "Không thu hồi được công bố"), "error");
    } finally {
      setIsWorking(false);
    }
  };

  const saveStructure = async () => {
    if (!selectedScoring || !structureDraft) return;
    setIsWorking(true);
    try {
      await organizerJudgingService.savePrizeStructure(selectedScoring.contestId, structureDraft);
      await loadScoring(selectedScoring.contestId);
      // Quy tắc đồng điểm đổi thì thứ hạng trong bảng lọc cũng đổi
      if (filterActive) setViewFilter((current) => ({ ...current }));
      setStructureDraft(null);
      showToast("Đã lưu cơ cấu giải", "success");
    } catch (err: unknown) {
      showToast(errorMessage(err, "Không lưu được cơ cấu giải"), "error");
    } finally {
      setIsWorking(false);
    }
  };

  const history = selectedScoring ? histories[selectedScoring.contestId] ?? [] : [];

  const auditButton = selectedScoring && (
    <button type="button" onClick={() => setAuditTarget({ contestId: selectedScoring.contestId, title: `Cuộc thi "${selectedScoring.contestTitle}"` })} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50">
      <ScrollText size={15} /> Nhật ký phiếu chấm
    </button>
  );

  const headerAction = !selectedScoring ? (
    <span className="text-xs text-slate-500">Chọn một cuộc thi để công bố kết quả</span>
  ) : selectedScoring.published ? (
    <div className="flex flex-wrap gap-2">
      {auditButton}
      <button type="button" disabled={isWorking} onClick={() => setRevokeReason("")} className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 shadow-sm hover:bg-rose-100 disabled:opacity-50">
        <RotateCcw size={15} /> Thu hồi công bố
      </button>
    </div>
  ) : (
    <div className="flex flex-wrap gap-2">
      {auditButton}
      <button
        type="button"
        disabled={isWorking || !evaluated.length || notReady}
        title={notReady ? "Chưa đủ điều kiện công bố, xem mục Điều kiện công bố" : undefined}
        onClick={() => void publish()}
        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-md hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50"
      >
        <Megaphone size={16} /> Công bố kết quả cuộc thi này
      </button>
    </div>
  );

  return (
    <section aria-label="Chấm điểm và công bố kết quả" className="space-y-6">
      <Toast toast={toast} onClose={() => setToast(null)} />
      <OrganizerPageHeader
        title="Chấm điểm & Công bố kết quả"
        description="Điểm tính ở hệ thống: trung bình có trọng số các phiếu giám khảo đã chốt ở vòng muộn nhất của bài. Bài vào vòng sau xếp trên bài dừng ở vòng trước."
        action={headerAction}
      />

      {contestsQuery.isLoading && <StateMessage message="Đang tải cuộc thi và bảng điểm..." />}
      {contestsQuery.error && <StateMessage message={contestsQuery.error} isError />}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Bài hợp lệ</p>
          <p className="mt-1 flex items-center gap-2 text-2xl font-black text-[#0B356B]"><FileImage size={20} className="text-blue-600" />{target.length} bài</p>
          <p className="mt-1 text-[11px] text-slate-400">Bài đã duyệt của cuộc thi</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Đã có điểm</p>
          <p className="mt-1 flex items-center gap-2 text-2xl font-black text-emerald-700"><CheckCircle2 size={20} className="text-emerald-600" />{evaluated.length} / {target.length}</p>
          <p className="mt-1 text-[11px] text-slate-400">Có ít nhất 1 phiếu chính thức</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Điểm cao nhất</p>
          <p className="mt-1 flex items-center gap-2 text-2xl font-black text-amber-600"><Trophy size={20} className="text-amber-500" />{maxScore ? `${maxScore.toFixed(1)} / 10` : "Chưa có"}</p>
          <p className="mt-1 text-[11px] text-slate-400">Trung bình các giám khảo</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Trạng thái công bố</p>
          <div className="mt-1.5">
            {selectedScoring?.published ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700"><CheckCircle2 size={13} />Đã công bố</span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700"><Clock size={13} />{selectedScoring ? "Chưa công bố" : "Chọn cuộc thi"}</span>
            )}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">{selectedScoring?.publishedAt ? `Công bố ngày ${formatDate(selectedScoring.publishedAt)}` : "Thí sinh chưa xem được kết quả"}</p>
        </div>
      </div>

      {selectedScoring && !selectedScoring.published && selectedReadiness && (
        <div className={`rounded-2xl border p-5 shadow-sm ${selectedReadiness.ready ? "border-emerald-200 bg-emerald-50/60" : "border-amber-200 bg-amber-50/70"}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h3 className={`flex items-center gap-2 text-sm font-bold ${selectedReadiness.ready ? "text-emerald-800" : "text-amber-800"}`}>
              {selectedReadiness.ready ? <ShieldCheck size={17} /> : <AlertTriangle size={17} />}
              {selectedReadiness.ready ? "Đủ điều kiện công bố" : "Chưa đủ điều kiện công bố"}
            </h3>
            <p className="text-xs text-slate-600">
              Vòng cuối: <b>{selectedReadiness.finalRoundName ?? "chưa có"}</b>
              {selectedReadiness.finalRoundEnd ? ` · kết thúc ${formatDate(selectedReadiness.finalRoundEnd)}${selectedReadiness.finalRoundEnded ? "" : " (chưa hết hạn)"}` : ""}
            </p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <p className="rounded-xl bg-white/80 px-3 py-2"><span className="block text-slate-500">Phiếu đã chốt</span><b className="text-base text-emerald-700">{selectedReadiness.finalizedEvaluations}</b> / {selectedReadiness.assignedEvaluations}</p>
            <p className="rounded-xl bg-white/80 px-3 py-2"><span className="block text-slate-500">Còn nháp</span><b className="text-base text-amber-700">{selectedReadiness.draftEvaluations}</b></p>
            <p className="rounded-xl bg-white/80 px-3 py-2"><span className="block text-slate-500">Chưa chấm</span><b className="text-base text-rose-700">{selectedReadiness.missingEvaluations}</b></p>
            <p className="rounded-xl bg-white/80 px-3 py-2"><span className="block text-slate-500">Bài có điểm</span><b className="text-base text-blue-700">{selectedReadiness.scoredSubmissions}</b></p>
          </div>
          {selectedReadiness.issues.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-900">
              {selectedReadiness.issues.map((issue) => <li key={issue}>{issue}</li>)}
            </ul>
          )}
        </div>
      )}

      {selectedScoring && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#0B356B]"><Trophy size={16} className="text-amber-500" />Cơ cấu giải</h3>
              <button
                type="button"
                disabled={isWorking || selectedScoring.published}
                title={selectedScoring.published ? "Thu hồi công bố trước khi đổi cơ cấu giải" : undefined}
                onClick={() => {
                  const { first, second, third, honorable } = selectedScoring.prizeStructure;
                  setStructureDraft({ first, second, third, honorable, tieBreak: tieBreakOf(selectedScoring.prizeStructure) });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Settings2 size={13} /> Sửa
              </button>
            </div>
            <p className="mt-2 text-sm font-semibold text-slate-800">{structureSummary(selectedScoring.prizeStructure)}</p>
            <p className="mt-1 text-xs text-slate-600">Bằng điểm: <b>{TIE_BREAK_INFO[tieBreakOf(selectedScoring.prizeStructure)].label}</b></p>
            <p className="mt-1 text-[11px] text-slate-400">
              {selectedScoring.prizeStructure.configured ? "Cấu hình riêng của cuộc thi" : "Đang dùng mặc định"} · Gợi ý giải bên dưới theo thứ hạng và cơ cấu này
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#0B356B]"><History size={16} className="text-blue-600" />Lịch sử công bố / thu hồi</h3>
            {history.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">Cuộc thi chưa công bố kết quả lần nào.</p>
            ) : (
              <ol className="mt-2 max-h-48 space-y-2 overflow-y-auto">
                {history.map((item) => (
                  <li key={item.id} className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${item.status === "PUBLISHED" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                        {item.status === "PUBLISHED" ? "Đang công bố" : "Đã thu hồi"}
                      </span>
                      <span>Công bố {formatDate(item.publishedAt)} bởi <b>{item.publishedByName ?? "—"}</b> · {item.resultCount} bài xếp hạng, {item.awardedCount} giải</span>
                    </div>
                    {item.status === "REVOKED" && (
                      <p className="mt-1">Thu hồi {item.revokedAt ? formatDate(item.revokedAt) : ""} bởi <b>{item.revokedByName ?? "—"}</b>: <i>&ldquo;{item.revokeReason}&rdquo;</i></p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <span className="text-slate-500">Cuộc thi:</span>
            <select value={selectedContestId} onChange={(event) => setSelectedContestId(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0B356B] outline-none focus:border-blue-500">
              <option value="ALL">Tất cả cuộc thi ({items.length} bài)</option>
              {contests.map((contest) => <option key={contest.id} value={contest.id}>{contest.name}</option>)}
            </select>
          </label>
          {selectedScoring && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                Vòng:
                <select value={viewFilter.roundId} onChange={(event) => setViewFilter((current) => ({ ...current, roundId: event.target.value }))} className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500">
                  <option value="">Xếp hạng chung</option>
                  {(selectedSetup?.rounds ?? []).map((round) => <option key={round.id} value={round.id}>{round.name}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                Hạng mục:
                <select value={viewFilter.category} onChange={(event) => setViewFilter((current) => ({ ...current, category: event.target.value }))} className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500">
                  <option value="">Tất cả hạng mục</option>
                  {categoryOptions.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
            </div>
          )}
          <div className="relative w-full sm:w-72">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="text" placeholder="Tìm theo tên bài, mã bài, tác giả..." value={keyword} onChange={(event) => setKeyword(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs text-slate-800 outline-none focus:border-blue-500" />
            {keyword && <button type="button" aria-label="Xoá tìm kiếm" onClick={() => setKeyword("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"><X size={14} /></button>}
          </div>
        </div>

        {filterActive && (
          <p className="border-b border-blue-100 bg-blue-50/60 px-4 py-2 text-xs text-blue-800">
            Đang xem thứ hạng riêng trong {viewFilter.roundId ? "vòng" : ""}{viewFilter.roundId && viewFilter.category ? " và " : ""}{viewFilter.category ? `hạng mục "${viewFilter.category}"` : ""} đã chọn, theo quy tắc bằng điểm của cuộc thi.
            Bỏ lọc để chọn giải và công bố.
          </p>
        )}
        <div className="flex gap-2 overflow-x-auto border-b border-slate-100 bg-slate-50/60 px-4 py-2">
          {([{ id: "ALL", label: "Tất cả" }, { id: "EVALUATED", label: "Đã có điểm" }, { id: "WAITING", label: "Chờ giám khảo chấm" }] as const).map((tab) => (
            <button key={tab.id} type="button" onClick={() => setStatusFilter(tab.id)} className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${statusFilter === tab.id ? "border border-slate-200 bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{tab.label}</button>
          ))}
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">Không có bài dự thi nào phù hợp với bộ lọc.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredItems.map((item) => {
              const rowKey = `${item.contestId}-${item.submission.id}`;
              const isExpanded = expandedId === rowKey;
              const prizeDraft = prizeDrafts[item.contestId]?.[item.submission.id] ?? "";
              const canChoosePrize = selectedContestId === item.contestId && !item.published && item.averageScore !== null && !filterActive;
              const rank = rankLabel(item, filterActive);
              return (
                <article key={rowKey} className="p-5 transition hover:bg-slate-50/60">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-4">
                      {item.submission.imageUrl
                        ? <img src={item.submission.imageUrl} alt={item.submission.title} className="size-20 shrink-0 rounded-2xl border border-slate-200 object-cover shadow-sm" />
                        : <div className="size-20 shrink-0 rounded-2xl border border-slate-200 bg-slate-100" />}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">{item.submission.code}</span>
                          <h4 className="truncate text-base font-bold text-[#0B356B]">{item.submission.title}</h4>
                          {item.submission.category && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">{item.submission.category}</span>}
                          {rank && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">{rank}</span>}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Thí sinh: <strong className="text-slate-700">{item.authorName ?? "—"}</strong> · Cuộc thi: <span className="font-semibold text-slate-800">{item.contestTitle}</span>{item.roundName ? ` · ${item.roundName}` : ""}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">Phiếu chính thức: <b>{item.finalizedCount}</b> / {item.assignedJudgeCount} giám khảo được phân công</p>
                        {item.judgeScores.length > 0 && (
                          <button type="button" onClick={() => setExpandedId(isExpanded ? null : rowKey)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                            <ChevronDown size={14} className={isExpanded ? "rotate-180" : ""} /> {isExpanded ? "Ẩn" : "Xem"} điểm và nhận xét từng giám khảo
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-5 border-t border-slate-100 pt-3 lg:justify-end lg:border-t-0 lg:pt-0">
                      <div className="text-right">
                        {item.averageScore !== null ? (
                          <div><span className="text-2xl font-black tabular-nums text-blue-700">{item.averageScore.toFixed(1)}</span><span className="text-xs font-semibold text-slate-400"> / 10</span><p className="text-[10px] font-bold text-emerald-600">Điểm trung bình</p></div>
                        ) : (
                          <div><span className="text-sm font-semibold text-slate-400">Chưa có điểm</span><p className="text-[10px] text-slate-400">Đang chờ chấm</p></div>
                        )}
                      </div>
                      {item.published ? (
                        item.prizeRank
                          ? <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700"><Trophy size={13} />{PRIZE_LABELS[item.prizeRank]}</span>
                          : <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700"><CheckCircle2 size={13} />Đã công bố</span>
                      ) : canChoosePrize ? (
                        <label className="text-xs font-semibold text-slate-600">
                          <span className="sr-only">Giải thưởng</span>
                          <select value={prizeDraft} onChange={(event) => setPrize(item.contestId, item.submission.id, event.target.value as PrizeRank | "")} className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700">
                            <option value="">Không trao giải</option>
                            {PRIZE_OPTIONS.map((prize) => <option key={prize} value={prize}>{PRIZE_LABELS[prize]}</option>)}
                          </select>
                        </label>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-500"><Clock size={13} />{item.averageScore === null ? "Chờ chấm điểm" : "Chưa công bố"}</span>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 space-y-2 rounded-xl border border-blue-100/70 bg-blue-50/50 p-3">
                      {item.judgeScores.map((score) => (
                        <div key={score.judgeId} className="text-xs text-slate-700">
                          <p><b>{score.judgeName ?? "Giám khảo"}</b>: <b className="text-blue-700">{score.totalScore.toFixed(1)}</b>/10{score.recommendNextRound ? " · đề xuất vào vòng sau" : ""}</p>
                          {score.comment && <p className="mt-0.5 italic text-slate-600">&ldquo;{score.comment}&rdquo;</p>}
                        </div>
                      ))}
                      <button type="button" onClick={() => setAuditTarget({ contestId: item.contestId, submissionId: item.submission.id, title: `Bài "${item.submission.title}"` })} className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-blue-700 hover:underline">
                        <ScrollText size={13} /> Nhật ký phiếu chấm của bài này
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
      {revokeReason !== null && selectedScoring && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="revoke-title">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 id="revoke-title" className="text-base font-bold text-[#0B356B]">Thu hồi công bố kết quả</h3>
            <p className="mt-1 text-xs text-slate-500">
              Cuộc thi &ldquo;{selectedScoring.contestTitle}&rdquo;: thí sinh sẽ không còn thấy kết quả, bài đạt giải bị gỡ khỏi Kho lưu trữ công khai và giám khảo được chấm tiếp. Điểm và thứ hạng của lần công bố này vẫn được giữ trong lịch sử.
            </p>
            <label htmlFor="revoke-reason" className="mt-4 block text-xs font-bold text-slate-700">Lý do thu hồi <span className="text-rose-500">*</span></label>
            <textarea
              id="revoke-reason"
              rows={3}
              maxLength={500}
              value={revokeReason}
              onChange={(event) => setRevokeReason(event.target.value)}
              placeholder="Ví dụ: Phát hiện sai điểm bài SUB-1234, cần chấm lại"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" disabled={isWorking} onClick={() => setRevokeReason(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Hủy</button>
              <button type="button" disabled={isWorking || revokeReason.trim().length < MIN_REASON_LENGTH} onClick={() => void revoke()} className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50">
                {isWorking ? "Đang thu hồi..." : "Thu hồi công bố"}
              </button>
            </div>
          </div>
        </div>
      )}

      {structureDraft && selectedScoring && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="structure-title">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <h3 id="structure-title" className="text-base font-bold text-[#0B356B]">Cơ cấu giải: {selectedScoring.contestTitle}</h3>
            <p className="mt-1 text-xs text-slate-500">Số suất từng hạng giải (không bắt buộc đủ 4 giải). Khi công bố, số bài nhận mỗi giải không được vượt quá số suất này.</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {([
                ["first", "Giải Nhất", 5],
                ["second", "Giải Nhì", 5],
                ["third", "Giải Ba", 5],
                ["honorable", "Giải Khuyến khích", 20],
              ] as const).map(([key, label, max]) => (
                <label key={key} className="text-xs font-semibold text-slate-700">
                  {label}
                  <input
                    type="number"
                    min={0}
                    max={max}
                    value={structureDraft[key]}
                    onChange={(event) => setStructureDraft({ ...structureDraft, [key]: Math.max(0, Math.min(max, Number(event.target.value) || 0)) })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </label>
              ))}
            </div>
            <fieldset className="mt-4">
              <legend className="text-xs font-bold text-slate-700">Khi hai bài bằng điểm</legend>
              <div className="mt-2 space-y-2">
                {TIE_BREAK_OPTIONS.map((rule) => (
                  <label key={rule} className={`flex cursor-pointer gap-2.5 rounded-xl border p-3 text-xs ${structureDraft.tieBreak === rule ? "border-blue-500 bg-blue-50/60" : "border-slate-200 hover:border-slate-300"}`}>
                    <input type="radio" name="tie-break" checked={structureDraft.tieBreak === rule} onChange={() => setStructureDraft({ ...structureDraft, tieBreak: rule })} className="mt-0.5 accent-blue-600" />
                    <span><b className="text-slate-800">{TIE_BREAK_INFO[rule].label}</b><span className="mt-0.5 block text-slate-500">{TIE_BREAK_INFO[rule].description}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" disabled={isWorking} onClick={() => setStructureDraft(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">Hủy</button>
              <button type="button" disabled={isWorking || prizeSlots(structureDraft).length === 0} onClick={() => void saveStructure()} className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50">
                {isWorking ? "Đang lưu..." : "Lưu cơ cấu giải"}
              </button>
            </div>
          </div>
        </div>
      )}
      {auditTarget && (
        <EvaluationAuditDialog
          contestId={auditTarget.contestId}
          submissionId={auditTarget.submissionId}
          title={auditTarget.title}
          onClose={() => setAuditTarget(null)}
        />
      )}
    </section>
  );
}
