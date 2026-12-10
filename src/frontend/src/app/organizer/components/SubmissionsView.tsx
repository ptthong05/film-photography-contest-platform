import { Tv3Image } from '../../../components/Tv3Image';
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Eye, FileImage, Filter, Search, X } from "lucide-react";
import { StateMessage } from "../../../components/StateMessage";
import { useFetch } from "../../../hooks/useFetch";
import { submissionService } from "../../../services/submissionService";
import type { OrganizerViewProps } from "../../../types/organizer";
import type { Submission } from "../../../types/submission";
import { formatDate } from "../../../utils/formatDate";
import { ContestCover } from "./ContestCover";
import { AiAnalysisSummaryCell } from "./VerifySubmissionCard";
import { OrganizerPageHeader } from "./OrganizerPageHeader";

type ReviewFilter = "ALL" | "PENDING" | "APPROVED" | "REJECTED";
const PAGE_SIZE = 10;
const REVIEW_TABS: { id: ReviewFilter; label: string }[] = [
  { id: "ALL", label: "Tất cả" },
  { id: "PENDING", label: "Chờ duyệt" },
  { id: "APPROVED", label: "Đã duyệt" },
  { id: "REJECTED", label: "Đã từ chối" },
];

/**
 * Trạng thái duyệt lấy thẳng từ backend (đã map ở submissionService):
 * PENDING -> Chờ duyệt, VERIFIED -> Đã duyệt, REJECTED -> Đã từ chối.
 * Không còn đọc/ghi quyết định duyệt ở localStorage.
 */
function reviewStatus(submission: Submission): Exclude<ReviewFilter, "ALL"> {
  const directReview = submission.reviewStatus;
  if (directReview === "APPROVED" || directReview === "REJECTED" || directReview === "PENDING") {
    return directReview;
  }
  return submission.status === "VALID" ? "APPROVED" : "PENDING";
}

const STATUS_STYLE: Record<Exclude<ReviewFilter, "ALL">, string> = {
  PENDING: "bg-amber-50 text-amber-700 ring-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 ring-rose-200",
};
const STATUS_LABEL: Record<Exclude<ReviewFilter, "ALL">, string> = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Đã từ chối",
};

export function SubmissionsView({ onNavigate }: OrganizerViewProps) {
  const submissions = useFetch(submissionService.getManagedSubmissions);
  const [keyword, setKeyword] = useState("");
  const [contestFilter, setContestFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<ReviewFilter>("ALL");
  const [page, setPage] = useState(1);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Submission | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const rows = submissions.data ?? [];
  const contestNames = [...new Set(rows.map((row) => row.contestName))].sort((a, b) => a.localeCompare(b, "vi"));
  const statusOf = (submission: Submission) => reviewStatus(submission);

  const counts = useMemo(() => {
    const result: Record<ReviewFilter, number> = { ALL: rows.length, PENDING: 0, APPROVED: 0, REJECTED: 0 };
    for (const row of rows) {
      result[statusOf(row)] += 1;
    }
    return result;
  }, [rows]);

  const filteredRows = useMemo(() => {
    const query = keyword.trim().toLocaleLowerCase("vi-VN");
    return rows.filter((row) => {
      const matchesQuery = !query || `${row.title} ${row.authorName} ${row.code}`.toLocaleLowerCase("vi-VN").includes(query);
      const matchesContest = contestFilter === "ALL" || row.contestName === contestFilter;
      const matchesStatus = statusFilter === "ALL" || statusOf(row) === statusFilter;
      return matchesQuery && matchesContest && matchesStatus;
    }).sort((a, b) => {
      // Ưu tiên hiển thị bài nộp mới nhất lên đầu trang 1
      return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
    });
  }, [rows, keyword, contestFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  /**
   * Gửi quyết định duyệt lên backend thật (PATCH /api/submissions/{id}/status).
   * Backend chỉ cho duyệt/từ chối bài đang PENDING và REJECTED bắt buộc có lý do;
   * sau khi thành công, danh sách được tải lại từ API để hiển thị trạng thái mới nhất.
   */
  const applyReview = async (submission: Submission, status: "VERIFIED" | "REJECTED", reason?: string): Promise<boolean> => {
    setReviewingId(submission.id);
    setReviewError(null);
    try {
      await submissionService.reviewManagedSubmission(submission.id, status, reason);
      await submissions.refetch();
      window.dispatchEvent(new Event("filmcontest:submissions-updated"));
      return true;
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : "Không cập nhật được trạng thái duyệt bài.");
      return false;
    } finally {
      setReviewingId(null);
    }
  };

  const openRejectDialog = (submission: Submission) => {
    setReviewError(null);
    setRejectReason("");
    setRejectTarget(submission);
  };

  const confirmReject = async () => {
    if (!rejectTarget || !rejectReason.trim()) return;
    const ok = await applyReview(rejectTarget, "REJECTED", rejectReason.trim());
    if (ok) setRejectTarget(null);
  };

  useEffect(() => {
    const handleUpdate = () => {
      void submissions.refetch();
    };
    window.addEventListener("filmcontest:submissions-updated", handleUpdate);
    window.addEventListener("entrySubmitted", handleUpdate);
    window.addEventListener("filmcontest:contests-updated", handleUpdate);
    window.addEventListener("storage", handleUpdate);
    return () => {
      window.removeEventListener("filmcontest:submissions-updated", handleUpdate);
      window.removeEventListener("entrySubmitted", handleUpdate);
      window.removeEventListener("filmcontest:contests-updated", handleUpdate);
      window.removeEventListener("storage", handleUpdate);
    };
  }, [submissions]);

  return (
    <section aria-label="Quản lý bài dự thi" className="space-y-5">
      <OrganizerPageHeader title="Quản lý bài dự thi" description="Theo dõi bài gửi về, kiểm tra thông tin và xử lý duyệt bài." />

      {submissions.isLoading && <StateMessage message="Đang tải danh sách bài dự thi..." />}
      {submissions.error && <StateMessage message={submissions.error ?? "Không tải được dữ liệu."} isError />}
      {reviewError && !rejectTarget && <StateMessage message={reviewError} isError />}

      {submissions.data && <>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div role="tablist" aria-label="Lọc bài theo trạng thái duyệt" className="flex gap-1 overflow-x-auto border-b border-slate-200 px-4 pt-2">
            {REVIEW_TABS.map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={statusFilter === tab.id} onClick={() => { setStatusFilter(tab.id); setPage(1); }} className={`shrink-0 border-b-2 px-3 py-3 text-xs font-semibold transition sm:text-sm ${statusFilter === tab.id ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-blue-700"}`}>{tab.label} ({counts[tab.id]})</button>)}
          </div>

          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row">
            <label className="relative min-w-0 flex-1"><span className="sr-only">Tìm bài dự thi</span><Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input value={keyword} onChange={(event) => { setKeyword(event.target.value); setPage(1); }} placeholder="Tìm theo tên tác phẩm, thí sinh hoặc mã bài..." className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /></label>
            <label className="flex min-w-52 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm text-slate-600"><Filter size={16} className="shrink-0 text-blue-600" aria-hidden="true" /><span className="sr-only">Lọc theo cuộc thi</span><select value={contestFilter} onChange={(event) => { setContestFilter(event.target.value); setPage(1); }} className="min-w-0 flex-1 bg-transparent py-2.5 outline-none"><option value="ALL">Tất cả cuộc thi</option>{contestNames.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Ảnh dự thi</th>
                  <th scope="col" className="px-4 py-3">Thông tin thí sinh</th>
                  <th scope="col" className="px-4 py-3">Thông số kỹ thuật phim (SRS 4.1)</th>
                  <th scope="col" className="px-4 py-3">Kiểm tra AI</th>
                  <th scope="col" className="px-4 py-3">Trạng thái</th>
                  <th scope="col" className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map((submission) => {
                  const status = statusOf(submission);
                  const imgUrl = submission.imageUrl || submission.thumbnailUrls?.[0] || submission.imageUrls?.[0];
                  const hasCustomImg = imgUrl && (imgUrl.startsWith("data:image") || imgUrl.startsWith("http") || imgUrl.startsWith("/api/"));

                  return (
                    <tr key={submission.id} className="align-middle hover:bg-blue-50/30">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {hasCustomImg ? (
                            <Tv3Image
                              path={imgUrl}
                              alt={submission.title}
                              className="h-[68px] w-20 shrink-0 rounded-lg object-cover shadow-sm border border-slate-200"
                            />
                          ) : (
                            <ContestCover
                              title={submission.contestName}
                              seed={Number(submission.code.replace(/\D/g, "").slice(-2)) || 0}
                              className="h-[68px] w-20 shrink-0 rounded-lg shadow-sm"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="max-w-60 truncate font-semibold text-[#0B356B]" title={submission.title}>
                              {submission.title}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 font-mono">{submission.code}</p>
                            <p className="mt-1 max-w-56 truncate text-xs text-blue-700 font-medium">{submission.contestName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-700">{submission.authorName}</p>
                        <p className="mt-1 text-xs text-slate-500">Nộp ngày {formatDate(submission.submittedAt)}</p>
                      </td>
                      <td className="px-4 py-3 text-xs leading-5 text-slate-600">
                        <p><span className="font-semibold text-slate-700">Phim:</span> {submission.metadata.filmStock} · ISO {submission.metadata.iso}</p>
                        <p><span className="font-semibold text-slate-700">Thiết bị:</span> {submission.metadata.camera} · {submission.metadata.lens}</p>
                        <p><span className="font-semibold text-slate-700">Định dạng:</span> {submission.metadata.format} · Frame: #{submission.metadata.frame || '01'}</p>
                        <p className="text-[11px] text-slate-500"><span className="font-semibold text-slate-600">Lab & Scan:</span> {submission.metadata.lab || 'Lab Film'} · {submission.metadata.scan || 'Noritsu'}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {/* Trạng thái AI lấy thật từ backend theo từng bài — bài chưa
                            được phân tích sẽ hiện "Chưa có dữ liệu phân tích" */}
                        <AiAnalysisSummaryCell submissionId={submission.id} />
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${STATUS_STYLE[status]}`}>
                          <span className="size-1.5 rounded-full bg-current" />
                          {STATUS_LABEL[status]}
                        </span>
                        {status === "REJECTED" && submission.rejectionReason && (
                          <p className="mt-1.5 max-w-52 text-[11px] leading-4 text-rose-600" title={submission.rejectionReason}>
                            Lý do: {submission.rejectionReason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onNavigate({ view: "SUBMISSION_DETAIL", id: submission.id, backTo: "SUBMISSIONS" })}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
                            aria-label={`Xem chi tiết ${submission.title}`}
                          >
                            <Eye size={14} aria-hidden="true" />
                            Chi tiết
                          </button>
                          {status === "PENDING" && (
                            <>
                              <button
                                type="button"
                                disabled={reviewingId === submission.id}
                                onClick={() => void applyReview(submission, "VERIFIED")}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer shadow-xs active:scale-95 disabled:cursor-wait disabled:opacity-60"
                              >
                                <Check size={14} aria-hidden="true" />
                                {reviewingId === submission.id ? "Đang lưu..." : "Duyệt bài"}
                              </button>
                              <button
                                type="button"
                                disabled={reviewingId === submission.id}
                                onClick={() => openRejectDialog(submission)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer shadow-xs active:scale-95 disabled:cursor-wait disabled:opacity-60"
                              >
                                <X size={14} aria-hidden="true" />
                                Từ chối
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filteredRows.length === 0 && (
              <div className="flex flex-col items-center px-4 py-14 text-center">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><FileImage size={23} aria-hidden="true" /></span>
                <p className="mt-3 font-semibold text-slate-700">
                  {rows.length === 0 ? "Chưa có bài dự thi nào" : "Không tìm thấy bài dự thi phù hợp"}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {rows.length === 0
                    ? "Khi có thí sinh nộp bài vào cuộc thi do bạn phụ trách, bài dự thi sẽ tự động hiển thị tại đây."
                    : "Thử đổi từ khóa hoặc bộ lọc trạng thái, cuộc thi."}
                </p>
              </div>
            )}
          </div>

          <footer className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between"><p>Hiển thị {filteredRows.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredRows.length)} trong {filteredRows.length} bài dự thi</p><div className="flex items-center gap-2"><span className="mr-1">Trang {currentPage} / {pageCount}</span><button type="button" onClick={() => setPage(Math.max(1, currentPage - 1))} disabled={currentPage <= 1} aria-label="Trang trước" className="rounded-lg border border-slate-200 p-2 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16} /></button><button type="button" onClick={() => setPage(Math.min(pageCount, currentPage + 1))} disabled={currentPage >= pageCount} aria-label="Trang sau" className="rounded-lg border border-slate-200 p-2 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronRight size={16} /></button></div></footer>
        </div>
      </>}

      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-label="Nhập lý do từ chối bài dự thi">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-bold text-[#0B356B]">Từ chối bài dự thi</h3>
            <p className="mt-1 text-sm text-slate-600">
              Bài “{rejectTarget.title}” ({rejectTarget.code}) của {rejectTarget.authorName}. Backend yêu cầu lý do từ chối để thí sinh biết cần sửa gì.
            </p>
            <label className="mt-4 block">
              <span className="sr-only">Lý do từ chối</span>
              <textarea
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                rows={4}
                autoFocus
                placeholder="Nhập lý do từ chối..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
              />
            </label>
            {reviewError && <p className="mt-2 text-sm font-medium text-rose-600">{reviewError}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!rejectReason.trim() || reviewingId === rejectTarget.id}
                onClick={() => void confirmReject()}
                className="rounded-lg bg-rose-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-rose-700 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                {reviewingId === rejectTarget.id ? "Đang lưu..." : "Xác nhận từ chối"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
