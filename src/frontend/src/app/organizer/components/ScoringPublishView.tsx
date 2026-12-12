import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, FileImage, Megaphone, RefreshCw, Search, Trophy, X } from "lucide-react";
import { StateMessage } from "../../../components/StateMessage";
import { Toast, type ToastNotice } from "../../../components/Toast";
import { DEFAULT_PAGE_SIZE, Pagination, paginateItems } from "../../../components/Pagination";
import { useFetch } from "../../../hooks/useFetch";
import { organizerJudgingService } from "../../../services/organizerJudgingService";
import type { ContestScoring, ScoringEntry } from "../../../types/judgingAdmin";
import { formatDate } from "../../../utils/formatDate";
import { OrganizerPageHeader } from "./OrganizerPageHeader";

type StatusFilter = "ALL" | "EVALUATED" | "WAITING";
type Item = ScoringEntry & { contestId: string; contestTitle: string; published: boolean };

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function ScoringPublishView() {
  const contestsQuery = useFetch(organizerJudgingService.getContests);
  const [scorings, setScorings] = useState<Record<string, ContestScoring>>({});
  const [selectedContestId, setSelectedContestId] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [isWorking, setIsWorking] = useState(false);
  const [scoringError, setScoringError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    setToast({ id: Date.now(), message, type });
  };

  const loadScoring = useCallback(async (contestId: string) => {
    const scoring = await organizerJudgingService.getScoring(contestId);
    setScoringError(null);
    setScorings((current) => ({ ...current, [contestId]: scoring }));
  }, []);

  const loadAllScorings = useCallback(async (contestList: { id: string }[]) => {
    const results = await Promise.allSettled(contestList.map((contest) => loadScoring(contest.id)));
    if (results.length > 0 && results.every((res) => res.status === "rejected")) {
      const firstErr = results[0].reason;
      setScoringError(errorMessage(firstErr, "Không tải được bảng điểm cuộc thi từ máy chủ."));
    }
  }, [loadScoring]);

  useEffect(() => {
    if (!contestsQuery.data) return;
    void loadAllScorings(contestsQuery.data);
  }, [contestsQuery.data, loadAllScorings]);

  useEffect(() => {
    const refresh = () => {
      void contestsQuery.refetch();
      if (contestsQuery.data) {
        void loadAllScorings(contestsQuery.data);
      }
    };
    window.addEventListener("filmcontest:submissions-updated", refresh);
    window.addEventListener("filmcontest:contests-updated", refresh);
    window.addEventListener("filmcontest:judging-updated", refresh);
    window.addEventListener("assignmentChanged", refresh);
    window.addEventListener("notificationsChanged", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("filmcontest:submissions-updated", refresh);
      window.removeEventListener("filmcontest:contests-updated", refresh);
      window.removeEventListener("filmcontest:judging-updated", refresh);
      window.removeEventListener("assignmentChanged", refresh);
      window.removeEventListener("notificationsChanged", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [contestsQuery, loadAllScorings]);

  const contests = contestsQuery.data ?? [];
  const items: Item[] = useMemo(() => contests.flatMap((contest) => {
    const scoring = scorings[contest.id];
    if (!scoring) return [];
    return scoring.entries.map((entry) => ({ ...entry, contestId: contest.id, contestTitle: contest.name, published: scoring.published }));
  }), [contests, scorings]);

  const filteredItems = items.filter((item) => {
    if (selectedContestId !== "ALL" && item.contestId !== selectedContestId) return false;
    if (statusFilter === "EVALUATED" && item.averageScore === null) return false;
    if (statusFilter === "WAITING" && item.averageScore !== null) return false;
    const query = keyword.trim().toLowerCase();
    return !query || `${item.submission.title} ${item.submission.code} ${item.authorName ?? ""} ${item.contestTitle}`.toLowerCase().includes(query);
  });

  useEffect(() => {
    setPage(1);
  }, [selectedContestId, statusFilter, keyword, items.length]);

  useEffect(() => {
    setConfirmPublish(false);
  }, [selectedContestId]);

  const {
    currentPage,
    pageCount,
    pageItems: pagedItems,
  } = paginateItems(filteredItems, page, DEFAULT_PAGE_SIZE);

  const target = selectedContestId === "ALL" ? items : items.filter((item) => item.contestId === selectedContestId);
  const evaluated = target.filter((item) => item.averageScore !== null);
  const maxScore = evaluated.length ? Math.max(...evaluated.map((item) => item.averageScore ?? 0)) : 0;
  const selectedScoring = selectedContestId === "ALL" ? undefined : scorings[selectedContestId];

  const publish = async () => {
    if (!selectedScoring) return;
    setIsWorking(true);
    try {
      const scoring = await organizerJudgingService.publish(selectedScoring.contestId, []);
      setScorings((current) => ({ ...current, [scoring.contestId]: scoring }));
      setConfirmPublish(false);
      window.dispatchEvent(new Event("filmcontest:published-results-updated"));
      window.dispatchEvent(new Event("filmcontest:submissions-updated"));
      showToast("Đã công bố điểm cho Thí sinh & Giám khảo và lưu vào Kho dữ liệu", "success");
    } catch (err: unknown) {
      showToast(errorMessage(err, "Không công bố được điểm cuộc thi"), "error");
    } finally {
      setIsWorking(false);
    }
  };

  const headerAction = !selectedScoring ? (
    <span className="text-xs text-slate-500">Chọn một cuộc thi để công bố điểm</span>
  ) : selectedScoring.published ? (
    <span className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-700 shadow-xs">
      <CheckCircle2 size={15} /> Đã công bố
    </span>
  ) : confirmPublish ? (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={isWorking}
        onClick={() => setConfirmPublish(false)}
        className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
      >
        Huỷ bỏ
      </button>
      <button
        type="button"
        disabled={isWorking}
        onClick={() => void publish()}
        className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-500/25 transition hover:from-emerald-600 hover:to-teal-700 active:scale-[0.98] disabled:opacity-50"
      >
        <CheckCircle2 size={15} /> {isWorking ? "Đang công bố..." : `Xác nhận công bố (${evaluated.length} bài)`}
      </button>
    </div>
  ) : (
    <button type="button" disabled={isWorking || !evaluated.length} onClick={() => setConfirmPublish(true)} className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-500/20 transition hover:from-blue-700 hover:to-indigo-700 active:scale-[0.98] disabled:opacity-50">
      <Megaphone size={16} /> Công bố điểm cuộc thi này
    </button>
  );

  return (
    <section aria-label="Chấm điểm và công bố kết quả" className="space-y-6">
      <Toast toast={toast} onClose={() => setToast(null)} />
      <OrganizerPageHeader
        title="Chấm điểm & Công bố điểm"
        description="Theo dõi điểm trung bình và nhận xét từ Giám khảo. Sau khi bấm Công bố điểm, kết quả xếp hạng được công bố tới Thí sinh & Giám khảo và 4 giải đầu (Giải 1–4) được lưu vào Kho dữ liệu."
        action={headerAction}
      />

      {selectedScoring && confirmPublish && (
        <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
              <Megaphone size={18} />
            </span>
            <div>
              <p className="text-sm font-bold text-emerald-950">
                Xác nhận công bố điểm cuộc thi &ldquo;{selectedScoring.contestTitle}&rdquo;
              </p>
              <p className="mt-0.5 text-xs text-emerald-800">
                Công bố công khai <strong>{evaluated.length} bài đã chấm</strong> tới Thí sinh &amp; Giám khảo, đồng thời lưu <strong>Top 1–4 (Giải 1, 2, 3, 4)</strong> vào Kho dữ liệu.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
            <button
              type="button"
              disabled={isWorking}
              onClick={() => setConfirmPublish(false)}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Huỷ
            </button>
            <button
              type="button"
              disabled={isWorking}
              onClick={() => void publish()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2 text-xs font-bold text-white shadow-md shadow-emerald-600/20 transition hover:from-emerald-700 hover:to-teal-700 active:scale-[0.98] disabled:opacity-50"
            >
              <CheckCircle2 size={15} /> {isWorking ? "Đang công bố..." : "Xác nhận công bố ngay"}
            </button>
          </div>
        </div>
      )}

      {contestsQuery.isLoading && <StateMessage message="Đang tải cuộc thi và bảng điểm..." />}
      {(contestsQuery.error || scoringError) && <StateMessage message={contestsQuery.error ?? scoringError ?? "Không tải được dữ liệu."} isError />}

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

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <span className="text-slate-500">Cuộc thi:</span>
              <select value={selectedContestId} onChange={(event) => setSelectedContestId(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0B356B] outline-none focus:border-blue-500">
                <option value="ALL">Tất cả cuộc thi ({items.length} bài)</option>
                {contests.map((contest) => <option key={contest.id} value={contest.id}>{contest.name}</option>)}
              </select>
            </label>
            <button
              type="button"
              onClick={() => contestsQuery.data && void loadAllScorings(contestsQuery.data)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw size={13} /> Làm mới
            </button>
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="text" placeholder="Tìm theo tên bài, mã bài, tác giả..." value={keyword} onChange={(event) => setKeyword(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs text-slate-800 outline-none focus:border-blue-500" />
            {keyword && <button type="button" aria-label="Xoá tìm kiếm" onClick={() => setKeyword("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"><X size={14} /></button>}
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto border-b border-slate-100 bg-slate-50/60 px-4 py-2">
          {([{ id: "ALL", label: "Tất cả" }, { id: "EVALUATED", label: "Đã có điểm" }, { id: "WAITING", label: "Chờ giám khảo chấm" }] as const).map((tab) => (
            <button key={tab.id} type="button" onClick={() => setStatusFilter(tab.id)} className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${statusFilter === tab.id ? "border border-slate-200 bg-white text-blue-700 shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{tab.label}</button>
          ))}
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">Không có bài dự thi nào phù hợp với bộ lọc.</div>
        ) : (
          <div>
            <div className="divide-y divide-slate-100">
              {pagedItems.map((item) => {
              const rowKey = `${item.contestId}-${item.submission.id}`;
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
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          Thí sinh: <strong className="text-slate-700">{item.authorName ?? "—"}</strong> · Cuộc thi: <span className="font-semibold text-slate-800">{item.contestTitle}</span>
                        </p>
                        <p className="mt-1 text-xs text-slate-500">Phiếu chính thức: <b>{item.finalizedCount}</b> / {item.assignedJudgeCount} giám khảo được phân công</p>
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
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700"><CheckCircle2 size={13} />Đã công bố</span>
                      ) : item.averageScore !== null ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700"><CheckCircle2 size={13} />Đã có điểm</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-500"><Clock size={13} />Chờ chấm điểm</span>
                      )}
                    </div>
                  </div>

                  {item.judgeScores.length > 0 && (
                    <div className="mt-3 space-y-2 rounded-xl border border-blue-100/70 bg-blue-50/50 p-3">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-blue-800">Điểm &amp; nhận xét của Giám khảo</p>
                      {item.judgeScores.map((score) => (
                        <div key={score.judgeId} className="text-xs text-slate-700">
                          <p><b>{score.judgeName ?? "Giám khảo"}</b>: <b className="text-blue-700">{score.totalScore.toFixed(1)}</b>/10</p>
                          {score.comment && <p className="mt-0.5 italic text-slate-600">&ldquo;{score.comment}&rdquo;</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
            </div>
            <div className="border-t border-slate-100 px-4 py-3">
              <Pagination
                page={currentPage}
                totalPages={pageCount}
                totalItems={filteredItems.length}
                pageSize={DEFAULT_PAGE_SIZE}
                itemLabel="bài dự thi"
                onChange={setPage}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
