import { Tv3Image } from '../../../components/Tv3Image';
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, FileImage, Filter, Search } from "lucide-react";
import { StateMessage } from "../../../components/StateMessage";
import { useFetch } from "../../../hooks/useFetch";
import { contestService } from "../../../services/contestService";
import { submissionService } from "../../../services/submissionService";
import type { OrganizerViewProps } from "../../../types/organizer";
import type { Submission } from "../../../types/submission";
import { formatDate } from "../../../utils/formatDate";
import { ContestCover } from "./ContestCover";
import { OrganizerPageHeader } from "./OrganizerPageHeader";

type ReviewStatus = "PENDING" | "APPROVED" | "REJECTED";
const PAGE_SIZE = 10;

/**
 * Trạng thái duyệt lấy thẳng từ backend (đã map ở submissionService):
 * VERIFIED -> Đã duyệt (qua kiểm duyệt AI tự động).
 */
function reviewStatus(submission: Submission): ReviewStatus {
  const directReview = submission.reviewStatus;
  if (directReview === "APPROVED" || directReview === "REJECTED" || directReview === "PENDING") {
    return directReview;
  }
  return submission.status === "VALID" ? "APPROVED" : "PENDING";
}

const STATUS_STYLE: Record<ReviewStatus, string> = {
  PENDING: "bg-amber-50 text-amber-700 ring-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 ring-rose-200",
};
const STATUS_LABEL: Record<ReviewStatus, string> = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Đã từ chối",
};

export function SubmissionsView({ onNavigate }: OrganizerViewProps) {
  const submissions = useFetch(submissionService.getManagedSubmissions);
  const contestsQuery = useFetch(contestService.getContests);
  const [keyword, setKeyword] = useState("");
  const [contestFilter, setContestFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const rows = submissions.data ?? [];
  const contestNames = useMemo(
    () => [
      ...new Set([
        ...(contestsQuery.data ?? []).map((contest) => contest.name || contest.title || "").filter(Boolean),
        ...rows.map((row) => row.contestName).filter(Boolean),
      ]),
    ].sort((a, b) => a.localeCompare(b, "vi")),
    [contestsQuery.data, rows],
  );
  const statusOf = (submission: Submission) => reviewStatus(submission);

  const filteredRows = useMemo(() => {
    const query = keyword.trim().toLocaleLowerCase("vi-VN");
    return rows.filter((row) => {
      const matchesQuery = !query || `${row.title} ${row.authorName} ${row.code}`.toLocaleLowerCase("vi-VN").includes(query);
      const matchesContest = contestFilter === "ALL" || row.contestName === contestFilter;
      return matchesQuery && matchesContest;
    }).sort((a, b) => {
      // Ưu tiên hiển thị bài nộp mới nhất lên đầu trang 1
      return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
    });
  }, [rows, keyword, contestFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    const handleUpdate = () => {
      void submissions.refetch();
      void contestsQuery.refetch();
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
  }, [submissions, contestsQuery]);

  return (
    <section aria-label="Quản lý bài dự thi" className="space-y-5">
      <OrganizerPageHeader title="Quản lý bài dự thi" description="Theo dõi bài dự thi hợp lệ đã qua kiểm tra AI tự động." />

      {submissions.isLoading && <StateMessage message="Đang tải danh sách bài dự thi..." />}
      {submissions.error && <StateMessage message={submissions.error ?? "Không tải được dữ liệu."} isError />}

      {submissions.data && <>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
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
    </section>
  );
}
