import { Tv3Image } from '../../../components/Tv3Image';
import { tv3 } from '../../../services/tv3Service';
import { useCallback } from "react";
import { Trophy } from "lucide-react";
import { StateMessage } from "../../../components/StateMessage";
import { StatusBadge } from "../../../components/StatusBadge";
import { useFetch } from "../../../hooks/useFetch";
import { submissionService } from "../../../services/submissionService";
import type { FilmMetadata } from "../../../types/submission";
import { formatDate } from "../../../utils/formatDate";
import { SUBMISSION_STATUS } from "../../../utils/statusBadges";
import { PageHeader } from "./PageHeader";
import { ContestCover } from "./ContestCover";

const METADATA_FIELDS: { key: keyof FilmMetadata; label: string }[] = [
  { key: "filmStock", label: "Loại phim (Film stock)" },
  { key: "iso", label: "ISO" },
  { key: "camera", label: "Thân máy (Camera)" },
  { key: "lens", label: "Ống kính (Lens)" },
  { key: "format", label: "Định dạng phim" },
  { key: "rollCode", label: "Mã cuộn phim" },
  { key: "frame", label: "Khung hình (Frame)" },
  { key: "location", label: "Địa điểm chụp" },
  { key: "lab", label: "Lab tráng phim" },
  { key: "scan", label: "Thông số scan" },
  { key: "negative", label: "Phim âm bản / contact sheet" },
];

interface SubmissionDetailPageProps {
  submissionId: string;
  onBack: () => void;
  onViewContest?: (contestId: string) => void;
}

export function SubmissionDetailPage({ submissionId, onBack, onViewContest }: SubmissionDetailPageProps) {
  // Ưu tiên lấy bài từ backend thật (GET /api/submissions/{id});
  // bài chỉ có ở dữ liệu local thì service tự fallback.
  const fetcher = useCallback(() => submissionService.getManagedSubmissionById(submissionId), [submissionId]);
  const { data: submission, isLoading, error } = useFetch(fetcher);

  const loadAssets = useCallback(() => tv3.entry(submissionId), [submissionId]);
  const assets = useFetch(loadAssets);

  return (
    <section className="space-y-5">
      <PageHeader
        title={submission?.title ?? "Chi tiết bài dự thi"}
        subtitle={submission ? `Mã bài dự thi: ${submission.code}` : undefined}
        onBack={onBack}
        action={
          submission?.contestId && onViewContest ? (
            <button
              type="button"
              onClick={() => onViewContest(submission.contestId!)}
              title={`Chuyển tới cuộc thi ${submission.contestName || ""}`.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition cursor-pointer shadow-xs active:scale-95"
            >
              <Trophy size={14} aria-hidden="true" />
              Xem cuộc thi
            </button>
          ) : undefined
        }
      />
      {isLoading && <StateMessage message="Đang tải dữ liệu..." />}
      {error && <StateMessage message={error} isError />}
      {!isLoading && !error && !submission && <StateMessage message="Không tìm thấy bài dự thi." isError />}
      {submission && (
        <div className="space-y-5">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {submission.imageUrl ? (
              <div className="relative aspect-video max-h-96 w-full overflow-hidden bg-slate-900">
                <Tv3Image
                  path={submission.imageUrl}
                  alt={submission.title}
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <ContestCover title={submission.contestName} seed={Number(submission.code.slice(-1)) || 1} className="h-64 w-full" />
            )}
            <div className="flex flex-col gap-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge {...SUBMISSION_STATUS[submission.status]} />
                {submission.reviewStatus === "REJECTED" && (
                  <span className="rounded-full bg-rose-50 px-3 py-1 text-sm font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">Đã từ chối</span>
                )}
                <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-600">{submission.contestName}</span>
              </div>
              <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
                <div className="flex gap-2"><dt className="text-slate-500">Tác giả:</dt><dd className="font-bold text-[#0B356B]">{submission.authorName}</dd></div>
                <div className="flex gap-2"><dt className="text-slate-500">Ngày nộp:</dt><dd className="font-medium text-[#0B356B]">{formatDate(submission.submittedAt)}</dd></div>
                {submission.reviewStatus === "REJECTED" && submission.rejectionReason && (
                  <div className="flex gap-2"><dt className="text-slate-500">Lý do từ chối:</dt><dd className="font-medium text-rose-700">{submission.rejectionReason}</dd></div>
                )}
              </dl>
            </div>
          </div>

          {assets.data && (
            <>
              {[...assets.data.negativeUrls, ...(assets.data.contactSheetUrl ? [assets.data.contactSheetUrl] : [])].map(path =>
                <Tv3Image key={path} path={path} alt="Ảnh bằng chứng của bài" className="max-h-64 object-contain" />)}
            </>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-4 text-lg font-bold text-[#0B356B]">Thông tin kỹ thuật ảnh phim</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {METADATA_FIELDS.map(({ key, label }) => (
                <div key={key} className="rounded-xl bg-slate-50 px-4 py-3">
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="font-bold text-[#0B356B]">{submission.metadata[key]}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
