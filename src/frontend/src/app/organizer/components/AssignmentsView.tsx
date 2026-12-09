import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bell, Check, ChevronLeft, ChevronRight, ClipboardList, Clock3, Eye, Filter, GitBranch, Plus, Search, UserRoundCheck, X } from "lucide-react";
import { Modal } from "../../../components/Modal";
import { StateMessage } from "../../../components/StateMessage";
import { Toast, type ToastNotice } from "../../../components/Toast";
import { useFetch } from "../../../hooks/useFetch";
import { organizerJudgingService, toSubmission } from "../../../services/organizerJudgingService";
import type { Contest } from "../../../types/contest";
import type { AssignmentSetup, CriterionDraft, JudgeAssignmentRecord } from "../../../types/judgingAdmin";
import type { Judge } from "../../../types/organizerUser";
import type { OrganizerViewProps } from "../../../types/organizer";
import type { Submission } from "../../../types/submission";
import { formatDate } from "../../../utils/formatDate";
import { OrganizerAvatar } from "./OrganizerAvatar";
import { OrganizerPageHeader } from "./OrganizerPageHeader";
import { PageHeader } from "./PageHeader";
import { AssignmentCreatePage, type AssignmentPlanItem } from "./AssignmentCreatePage";
import { RoundAdvancementPage } from "./RoundAdvancementPage";

type AssignmentStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE";
type AssignmentFilter = "ALL" | AssignmentStatus;
type AssignmentRow = {
  assignment: JudgeAssignmentRecord;
  contest: Contest;
  judge: Judge;
  submissionIds: string[];
  reviewedIds: string[];
  deadline: string;
  status: AssignmentStatus;
  progress: number;
};

const PAGE_SIZE = 10;
const FILTERS: { id: AssignmentFilter; label: string }[] = [
  { id: "ALL", label: "Tất cả" },
  { id: "NOT_STARTED", label: "Chưa bắt đầu" },
  { id: "IN_PROGRESS", label: "Đang chấm" },
  { id: "COMPLETED", label: "Hoàn thành" },
  { id: "OVERDUE", label: "Quá hạn" },
];
const STATUS_TEXT: Record<AssignmentStatus, string> = {
  NOT_STARTED: "Chưa bắt đầu",
  IN_PROGRESS: "Đang chấm",
  COMPLETED: "Hoàn thành",
  OVERDUE: "Quá hạn",
};
const STATUS_STYLE: Record<AssignmentStatus, string> = {
  NOT_STARTED: "bg-slate-100 text-slate-700",
  IN_PROGRESS: "bg-blue-50 text-blue-700",
  COMPLETED: "bg-emerald-50 text-emerald-700",
  OVERDUE: "bg-rose-50 text-rose-700",
};

function statusOf(reviewed: number, assigned: number, deadline: string): AssignmentStatus {
  if (assigned > 0 && reviewed >= assigned) return "COMPLETED";
  if (deadline && deadline < new Date().toISOString().slice(0, 10)) return "OVERDUE";
  return reviewed > 0 ? "IN_PROGRESS" : "NOT_STARTED";
}

/** Vòng có thứ tự lớn nhất là vòng chấm hiện tại (cùng quy ước với backend) */
function currentRoundOf(setup?: AssignmentSetup) {
  if (!setup?.rounds.length) return null;
  return [...setup.rounds].sort((a, b) => b.order - a.order)[0];
}

/** Phân công của giám khảo đã bị khoá/xoá vẫn hiển thị bằng thông tin backend gửi kèm */
function fallbackJudge(assignment: JudgeAssignmentRecord): Judge {
  return {
    id: assignment.judgeId,
    fullName: assignment.judgeName ?? "Giám khảo",
    email: assignment.judgeEmail ?? "",
    specialty: assignment.judgeSpecialty ?? "Giám khảo",
    contestCount: 0,
    status: "LOCKED",
    isDefault: false,
  };
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function AssignmentDetail({ row, submissions, onBack, onRemind }: {
  row: AssignmentRow;
  submissions: Submission[];
  onBack: () => void;
  onRemind: () => void;
}) {
  const items = row.submissionIds.map((id) => submissions.find((submission) => submission.id === id)).filter((submission): submission is Submission => Boolean(submission));
  return <section className="relative space-y-5">
    <PageHeader title={row.judge.fullName} subtitle={`${row.judge.specialty} · ${row.contest.name}`} eyebrow="CHI TIẾT PHÂN CÔNG" onBack={onBack} action={<button type="button" onClick={onRemind} className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50"><Bell size={16} />Gửi nhắc chấm</button>} />
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-4"><div className="flex items-center gap-3"><OrganizerAvatar name={row.judge.fullName} /><div><p className="font-semibold text-[#0B356B]">{row.judge.fullName}</p><p className="text-sm text-slate-500">{row.judge.specialty} · {row.contest.name}</p></div></div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLE[row.status]}`}>{STATUS_TEXT[row.status]}</span></div><div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Bài được giao</p><p className="mt-1 text-xl font-bold text-[#0B356B]">{row.submissionIds.length}</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Đã chấm</p><p className="mt-1 text-xl font-bold text-[#0B356B]">{row.reviewedIds.length} / {row.submissionIds.length}</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Hạn chấm</p><p className="mt-1 text-sm font-semibold text-[#0B356B]">{row.deadline ? formatDate(row.deadline) : "Chưa thiết lập"}</p></div></div></article>
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-200 px-5 py-4"><h2 className="font-bold text-[#0B356B]">Danh sách bài được giao</h2><p className="mt-1 text-xs text-slate-500">Tên thí sinh được ẩn trong khâu chấm. Điểm chi tiết xem ở mục Chấm điểm &amp; Công bố.</p></div>{items.length ? <div className="divide-y divide-slate-100">{items.map((submission) => <article key={submission.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div><p className="font-semibold text-slate-800">{submission.title}</p><p className="mt-1 text-xs text-slate-500">{submission.code} · Nộp {formatDate(submission.submittedAt)}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.reviewedIds.includes(submission.id) ? STATUS_STYLE.COMPLETED : STATUS_STYLE.NOT_STARTED}`}>{row.reviewedIds.includes(submission.id) ? "Đã chấm" : "Chưa chấm"}</span></article>)}</div> : <p className="px-5 py-10 text-center text-sm text-slate-500">Chưa có bài chi tiết gắn với phân công này.</p>}</div>
  </section>;
}

export function AssignmentsView(_props: OrganizerViewProps) {
  const contestsQuery = useFetch(organizerJudgingService.getContests);
  const judgesQuery = useFetch(organizerJudgingService.getJudges);
  const assignmentsQuery = useFetch(organizerJudgingService.getAssignments);
  const [setups, setSetups] = useState<Record<string, AssignmentSetup>>({});
  const [contestFilter, setContestFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<AssignmentFilter>("ALL");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [dialog, setDialog] = useState<"AUTO" | "MANUAL" | null>(null);
  const [dialogContestId, setDialogContestId] = useState("");
  const [dialogCategory, setDialogCategory] = useState("");
  const [judgeIds, setJudgeIds] = useState<string[]>([]);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [isAdvancementOpen, setIsAdvancementOpen] = useState(false);
  const [reassignRow, setReassignRow] = useState<AssignmentRow | null>(null);
  const [newJudgeId, setNewJudgeId] = useState("");
  const [revokeRow, setRevokeRow] = useState<AssignmentRow | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ id: Date.now(), message, type });
  };

  const contests = contestsQuery.data ?? [];
  const judges = judgesQuery.data ?? [];
  const managed = assignmentsQuery.data ?? [];
  const activeJudges = judges.filter((judge) => judge.status === "ACTIVE");

  const loadSetup = useCallback(async (contestId: string) => {
    const setup = await organizerJudgingService.getSetup(contestId);
    setSetups((current) => ({ ...current, [contestId]: setup }));
  }, []);

  // Tải vòng, tiêu chí và bài đã duyệt của mọi cuộc thi để tính số bài chưa phân công
  useEffect(() => {
    if (!contestsQuery.data) return;
    void Promise.all(contestsQuery.data.map((contest) => loadSetup(contest.id).catch(() => undefined)));
  }, [contestsQuery.data, loadSetup]);

  const contestById = (id: string) => contests.find((contest) => contest.id === id);
  const judgeById = (id: string) => judges.find((judge) => judge.id === id);
  const submissionsOf = (contest?: Contest): Submission[] =>
    contest ? (setups[contest.id]?.submissions ?? []).map((item) => toSubmission(item, contest)) : [];

  const rows: AssignmentRow[] = managed.flatMap((assignment) => {
    const contest = contestById(assignment.contestId);
    if (!contest) return [];
    const judge = judgeById(assignment.judgeId) ?? fallbackJudge(assignment);
    const deadline = assignment.deadline ?? "";
    const reviewed = assignment.reviewedSubmissionIds;
    const assigned = assignment.submissionIds;
    return [{ assignment, contest, judge, submissionIds: assigned, reviewedIds: reviewed, deadline, status: statusOf(reviewed.length, assigned.length, deadline), progress: assigned.length ? Math.round(reviewed.length / assigned.length * 100) : 0 }];
  });
  const filteredForContest = contestFilter === "ALL" ? rows : rows.filter((row) => row.contest.id === contestFilter);
  const statusCounts = FILTERS.reduce((counts, filter) => ({ ...counts, [filter.id]: filter.id === "ALL" ? filteredForContest.length : filteredForContest.filter((row) => row.status === filter.id).length }), {} as Record<AssignmentFilter, number>);
  const filteredRows = filteredForContest.filter((row) => {
    const query = keyword.trim().toLocaleLowerCase("vi-VN");
    const matchText = !query || `${row.judge.fullName} ${row.judge.specialty} ${row.contest.name}`.toLocaleLowerCase("vi-VN").includes(query);
    return matchText && (statusFilter === "ALL" || row.status === statusFilter);
  });
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selectedContest = contestById(dialogContestId);
  const selectedSetup = selectedContest ? setups[selectedContest.id] : undefined;
  const selectedRound = currentRoundOf(selectedSetup);
  // Từ vòng hai chỉ bài đã được chuyển vào vòng hiện tại mới phân công được
  const currentRoundIds = new Set(selectedSetup?.currentRoundSubmissionIds ?? []);
  const eligibleSubmissions = submissionsOf(selectedContest).filter((submission) => currentRoundIds.has(submission.id));
  const selectedJudges = judgeIds.map(judgeById).filter((judge): judge is Judge => Boolean(judge && judge.status === "ACTIVE"));
  const currentContestAssignments = filteredForContest;
  const metricContests = contestFilter === "ALL" ? contests : contests.filter((contest) => contest.id === contestFilter);
  // Bài hợp lệ ở vòng hiện tại chưa giao cho giám khảo nào của vòng đó
  const metricEligible = metricContests.reduce((total, contest) => {
    const setup = setups[contest.id];
    const roundId = currentRoundOf(setup)?.id;
    const assignedIds = new Set(managed.filter((item) => item.contestId === contest.id && item.roundId === roundId).flatMap((item) => item.submissionIds));
    return total + (setup?.currentRoundSubmissionIds ?? []).filter((id) => !assignedIds.has(id)).length;
  }, 0);
  const assignedJudgeIds = new Set(currentContestAssignments.map((row) => row.judge.id));
  const noWorkCount = activeJudges.filter((judge) => !assignedJudgeIds.has(judge.id)).length;
  const totalAssigned = currentContestAssignments.reduce((total, row) => total + row.submissionIds.length, 0);
  const totalReviewed = currentContestAssignments.reduce((total, row) => total + row.reviewedIds.length, 0);
  const overallProgress = totalAssigned ? Math.round(totalReviewed / totalAssigned * 100) : 0;

  const openDialog = (kind: "AUTO" | "MANUAL") => {
    setJudgeIds(activeJudges.map((judge) => judge.id));
    setDialogContestId(contestFilter === "ALL" ? contests[0]?.id ?? "" : contestFilter);
    setDialogCategory("");
    setDialog(kind);
  };
  const toggleJudge = (id: string) => setJudgeIds((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);

  const saveCriteria = async (items: CriterionDraft[]) => {
    if (!selectedContest) return;
    await organizerJudgingService.saveCriteria(selectedContest.id, items);
    await loadSetup(selectedContest.id);
    showToast("Đã lưu tiêu chí chấm điểm", "success");
  };

  /** Gọi API phân công theo đúng cách chia đã xem trước; backend gộp vào phân công sẵn có nên không giao trùng */
  const confirmAssignment = async (assignedDeadline: string | undefined, plan: AssignmentPlanItem[]) => {
    if (!selectedContest || !plan.length) return;
    setIsSubmitting(true);
    try {
      for (const item of plan) {
        await organizerJudgingService.assign({
          contestId: selectedContest.id,
          judgeId: item.judgeId,
          submissionIds: item.submissionIds,
          category: item.category,
          deadline: assignedDeadline,
        });
      }
      // Backend tự tạo thông báo phân công cho từng giám khảo
      await Promise.all([assignmentsQuery.refetch(), loadSetup(selectedContest.id)]);
      const judgeCount = new Set(plan.map((item) => item.judgeId)).size;
      const submissionCount = new Set(plan.flatMap((item) => item.submissionIds)).size;
      showToast(`Đã phân công ${judgeCount} giám khảo chấm ${submissionCount} bài${dialogCategory ? ` hạng mục "${dialogCategory}"` : ""} của cuộc thi "${selectedContest.name}"`, 'success');
      setDialog(null);
    } catch (err: unknown) {
      showToast(errorMessage(err, "Không phân công được"), "error");
      await assignmentsQuery.refetch();
    } finally {
      setIsSubmitting(false);
    }
  };
  const remind = async (row: AssignmentRow) => {
    try {
      await organizerJudgingService.remind(row.assignment.id);
      await assignmentsQuery.refetch();
      showToast(`Đã ghi nhận lời nhắc chấm cho ${row.judge.fullName}`, 'info');
    } catch (err: unknown) {
      showToast(errorMessage(err, "Không gửi được lời nhắc"), "error");
    }
  };
  const reassign = async () => {
    if (!reassignRow || !newJudgeId) return;
    if (reassignRow.reviewedIds.length && !window.confirm("Phân công này đã có bài được chấm. Phiếu đã chấm vẫn thuộc giám khảo cũ, giám khảo mới chấm lại từ đầu. Bạn vẫn muốn tiếp tục?")) return;
    try {
      await organizerJudgingService.reassign(reassignRow.assignment.id, newJudgeId);
      await assignmentsQuery.refetch();
      setReassignRow(null);
      showToast("Đã đổi giám khảo", 'success');
    } catch (err: unknown) {
      showToast(errorMessage(err, "Không đổi được giám khảo"), "error");
    }
  };
  const revoke = async () => {
    if (!revokeRow) return;
    if (revokeRow.reviewedIds.length && !window.confirm("Phân công này đã có bài được chấm. Phiếu đã chấm vẫn được giữ lại. Bạn vẫn muốn thu hồi?")) return;
    try {
      await organizerJudgingService.revoke(revokeRow.assignment.id);
      await assignmentsQuery.refetch();
      if (detailId === revokeRow.assignment.id) setDetailId(null);
      setRevokeRow(null);
      showToast("Đã thu hồi phân công", 'info');
    } catch (err: unknown) {
      showToast(errorMessage(err, "Không thu hồi được phân công"), "error");
    }
  };

  const detailRow = rows.find((row) => row.assignment.id === detailId);
  const resetFilters = () => { setKeyword(""); setStatusFilter("ALL"); setContestFilter("ALL"); setPage(1); };
  const isLoading = contestsQuery.isLoading || judgesQuery.isLoading || assignmentsQuery.isLoading;
  const error = contestsQuery.error ?? judgesQuery.error ?? assignmentsQuery.error;

  if (detailRow) return <>
    <Toast toast={toast} onClose={() => setToast(null)} />
    <AssignmentDetail row={detailRow} submissions={submissionsOf(detailRow.contest)} onBack={() => setDetailId(null)} onRemind={() => void remind(detailRow)} />
  </>;

  if (isAdvancementOpen) {
    return (
      <>
        <Toast toast={toast} onClose={() => setToast(null)} />
        <RoundAdvancementPage
          contests={contests}
          initialContestId={contestFilter === "ALL" ? "" : contestFilter}
          onBack={() => setIsAdvancementOpen(false)}
          onDecided={(contestId) => void Promise.all([assignmentsQuery.refetch(), loadSetup(contestId)])}
          onNotify={showToast}
        />
      </>
    );
  }

  if (dialog) {
    return (
      <>
        <Toast toast={toast} onClose={() => setToast(null)} />
        <AssignmentCreatePage
          mode={dialog}
          contests={contests}
          activeJudges={activeJudges}
          selectedContestId={dialogContestId}
          onSelectContestId={(id) => { setDialogContestId(id); setDialogCategory(""); }}
          judgeIds={judgeIds}
          onToggleJudge={toggleJudge}
          onSelectAllJudges={() => setJudgeIds(activeJudges.map((j) => j.id))}
          onClearJudges={() => setJudgeIds([])}
          eligibleSubmissions={eligibleSubmissions}
          categories={selectedSetup?.categories ?? []}
          category={dialogCategory}
          onSelectCategory={setDialogCategory}
          roundName={selectedRound?.name ?? null}
          roundEndDate={selectedRound?.endDate ?? null}
          isLaterRound={(selectedSetup?.rounds.length ?? 0) > 1}
          criteria={selectedSetup?.criteria ?? []}
          onSaveCriteria={saveCriteria}
          isSubmitting={isSubmitting}
          onConfirm={(deadline, plan) => void confirmAssignment(deadline, plan)}
          onBack={() => setDialog(null)}
        />
      </>
    );
  }

  return <section aria-label="Phân công giám khảo" className="relative space-y-5">
    <Toast toast={toast} onClose={() => setToast(null)} />
    <OrganizerPageHeader title="Phân công giám khảo" description="Chia bài chấm, theo dõi tiến độ và nhắc giám khảo theo từng cuộc thi."
      action={<><button type="button" onClick={() => setIsAdvancementOpen(true)} disabled={!contests.length} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><GitBranch size={16} />Chuyển vòng</button><button type="button" onClick={() => openDialog("MANUAL")} disabled={!activeJudges.length || !contests.length} className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"><Plus size={16} />Phân công thủ công</button><button type="button" onClick={() => openDialog("AUTO")} disabled={!activeJudges.length || !contests.length} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"><Check size={16} />Tự động phân công</button></>} />
    {isLoading && <StateMessage message="Đang tải cuộc thi, giám khảo và phân công..." />}
    {error && <StateMessage message={error} isError />}
    {contestsQuery.data && judgesQuery.data && assignmentsQuery.data && <>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-4 py-3"><h2 className="font-bold text-[#0B356B]">Danh sách phân công</h2><p className="mt-0.5 text-xs text-slate-500">Tình hình bài chấm và khối lượng giám khảo</p></div>
      <div className="grid divide-y divide-slate-100 border-b border-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="flex min-w-0 items-baseline gap-2 px-4 py-2.5"><span className="shrink-0 text-lg font-bold text-[#0B356B]">{metricEligible}</span><span className="truncate text-xs font-medium text-slate-600">Bài chưa phân công</span></div>
        <div className="flex min-w-0 items-baseline gap-2 px-4 py-2.5"><span className="shrink-0 text-lg font-bold text-[#0B356B]">{noWorkCount}</span><span className="truncate text-xs font-medium text-slate-600">Giám khảo chưa có bài</span></div>
        <div className="flex min-w-0 items-baseline gap-2 px-4 py-2.5"><span className="shrink-0 text-lg font-bold text-blue-700">{overallProgress}%</span><span className="truncate text-xs font-medium text-slate-600">Tiến độ chấm chung</span><span className="ml-auto shrink-0 text-[11px] text-slate-500">{totalReviewed}/{totalAssigned}</span></div>
      </div>
      <div className="grid gap-3 border-b border-slate-200 p-4 md:grid-cols-[minmax(0,1fr)_260px_auto]"><label className="relative"><span className="sr-only">Tìm giám khảo hoặc cuộc thi</span><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={keyword} onChange={(event) => { setKeyword(event.target.value); setPage(1); }} placeholder="Tìm theo giám khảo, cuộc thi..." className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /></label><label><span className="sr-only">Lọc theo cuộc thi</span><select value={contestFilter} onChange={(event) => { setContestFilter(event.target.value); setPage(1); }} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"><option value="ALL">Tất cả cuộc thi</option>{contests.map((contest) => <option key={contest.id} value={contest.id}>{contest.name}</option>)}</select></label><button type="button" onClick={resetFilters} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"><Filter size={15} />Xóa lọc</button></div>
      <div role="tablist" aria-label="Lọc trạng thái phân công" className="flex gap-4 overflow-x-auto border-b border-slate-200 px-4">{FILTERS.map((filter) => <button key={filter.id} type="button" role="tab" aria-selected={statusFilter === filter.id} onClick={() => { setStatusFilter(filter.id); setPage(1); }} className={`shrink-0 border-b-2 py-3 text-xs font-semibold sm:text-sm ${statusFilter === filter.id ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{filter.label} ({statusCounts[filter.id]})</button>)}</div>
      <div className="overflow-x-auto"><table className="w-full min-w-[940px] text-left text-sm"><thead className="bg-slate-50 text-xs font-semibold text-slate-600"><tr><th className="px-3 py-3">Giám khảo</th><th className="px-3 py-3">Cuộc thi</th><th className="px-3 py-3">Chuyên môn</th><th className="px-3 py-3">Bài được giao</th><th className="px-3 py-3">Tiến độ / Hạn chấm</th><th className="px-3 py-3">Trạng thái / Cảnh báo</th><th className="px-3 py-3 text-right">Thao tác</th></tr></thead><tbody className="divide-y divide-slate-100">{pageRows.map((row) => {
        const assignedJudgeCount = new Set(currentContestAssignments.map((item) => item.judge.id)).size;
        const avgLoad = assignedJudgeCount ? totalAssigned / assignedJudgeCount : 0;
        const overloaded = row.submissionIds.length > avgLoad && row.submissionIds.length > 1;
        const daysLeft = row.deadline ? (new Date(`${row.deadline}T00:00:00`).getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000 : Number.POSITIVE_INFINITY;
        const slow = row.progress < 50 && (row.status === "OVERDUE" || daysLeft >= 0 && daysLeft <= 3);
        return <tr key={row.assignment.id} className="hover:bg-blue-50/30"><td className="px-3 py-3"><div className="flex items-center gap-2.5"><OrganizerAvatar name={row.judge.fullName} /><div><p className="font-semibold text-slate-800">{row.judge.fullName}</p><p className="text-xs text-slate-500">{row.judge.email}</p></div></div></td><td className="px-3 py-3 font-medium text-[#0B356B]">{row.contest.name}{row.assignment.category && <span className="ml-1.5 inline-block rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">{row.assignment.category}</span>}</td><td className="px-3 py-3 text-slate-600">{row.judge.specialty}</td><td className="px-3 py-3 font-semibold text-slate-700">{row.submissionIds.length}</td><td className="px-3 py-3"><div className="flex items-center gap-2"><div className="h-2 w-16 shrink-0 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-blue-600" style={{ width: `${row.progress}%` }} /></div><span className="whitespace-nowrap text-xs text-slate-500">{row.reviewedIds.length}/{row.submissionIds.length}</span></div><p className="mt-1 whitespace-nowrap text-[11px] text-slate-500">Hạn: {row.deadline ? formatDate(row.deadline) : "Chưa thiết lập"}{row.assignment.remindersSent > 0 ? ` · đã nhắc ${row.assignment.remindersSent} lần` : ""}</p></td><td className="px-3 py-3"><div className="flex flex-wrap gap-1.5"><span className={`whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-semibold ${STATUS_STYLE[row.status]}`}>{STATUS_TEXT[row.status]}</span>{overloaded && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700"><AlertTriangle size={12} />Quá tải</span>}{slow && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700"><Clock3 size={12} />Chậm tiến độ</span>}</div></td><td className="px-3 py-3"><div className="flex justify-end gap-1"><button type="button" onClick={() => setDetailId(row.assignment.id)} className="rounded-lg border border-blue-200 p-2 text-blue-700 hover:bg-blue-50" aria-label="Xem chi tiết phân công" title="Xem chi tiết"><Eye size={15} /></button><button type="button" onClick={() => { setReassignRow(row); setNewJudgeId(activeJudges.find((judge) => judge.id !== row.judge.id)?.id ?? ""); }} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50" aria-label="Đổi giám khảo" title="Đổi giám khảo"><UserRoundCheck size={15} /></button><button type="button" onClick={() => void remind(row)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50" aria-label="Gửi nhắc chấm" title="Gửi nhắc chấm"><Bell size={15} /></button><button type="button" onClick={() => setRevokeRow(row)} className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50" aria-label="Thu hồi phân công" title="Thu hồi"><X size={15} /></button></div></td></tr>;
      })}{pageRows.length === 0 && <tr><td colSpan={7} className="px-4 py-14 text-center"><ClipboardList size={28} className="mx-auto text-slate-300" /><p className="mt-3 font-semibold text-slate-700">Chưa có phân công phù hợp</p><p className="mt-1 text-sm text-slate-500">Chọn cuộc thi rồi bắt đầu phân công bài hợp lệ cho giám khảo.</p></td></tr>}</tbody></table></div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600"><span>Hiển thị {filteredRows.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filteredRows.length)} trong {filteredRows.length} phân công</span><div className="flex items-center gap-2"><label className="flex items-center gap-2">Dòng<select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="rounded-md border border-slate-200 bg-white px-2 py-1.5">{[10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}</select></label><button type="button" aria-label="Trang trước" disabled={currentPage <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-md border border-slate-200 p-1.5 disabled:opacity-40"><ChevronLeft size={16} /></button><span>{currentPage}/{pageCount}</span><button type="button" aria-label="Trang sau" disabled={currentPage >= pageCount} onClick={() => setPage((value) => value + 1)} className="rounded-md border border-slate-200 p-1.5 disabled:opacity-40"><ChevronRight size={16} /></button></div></footer></div>
      <p className="flex items-start gap-2 text-xs leading-5 text-slate-500"><Clock3 size={14} className="mt-0.5 shrink-0" />Hạn chấm là ngày kết thúc của vòng chấm. Phân công, tiêu chí và tiến độ chấm được lưu trên hệ thống và đồng bộ với tài khoản giám khảo.</p>
    </>}

    {reassignRow && <Modal title="Đổi giám khảo" onClose={() => setReassignRow(null)}><div className="space-y-4"><p className="text-sm text-slate-600">Đang chuyển {reassignRow.submissionIds.length} bài của cuộc thi <b>{reassignRow.contest.name}</b>.</p>{reassignRow.reviewedIds.length > 0 && <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800"><AlertTriangle size={15} />Phân công đã có điểm. Hệ thống sẽ hỏi xác nhận trước khi chuyển.</p>}<label className="block text-sm font-semibold text-slate-700">Giám khảo mới<select value={newJudgeId} onChange={(event) => setNewJudgeId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal">{activeJudges.filter((judge) => judge.id !== reassignRow.judge.id).map((judge) => <option key={judge.id} value={judge.id}>{judge.fullName} · {judge.email}</option>)}</select></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setReassignRow(null)} className="rounded-lg px-4 py-2 text-sm text-slate-600">Hủy</button><button type="button" disabled={!newJudgeId} onClick={() => void reassign()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Đổi giám khảo</button></div></div></Modal>}
    {revokeRow && <Modal title="Thu hồi phân công" onClose={() => setRevokeRow(null)}><p className="text-sm text-slate-600">Thu hồi sẽ đưa {revokeRow.submissionIds.length} bài của <b>{revokeRow.judge.fullName}</b> trở lại danh sách chưa phân công.</p>{revokeRow.reviewedIds.length > 0 && <p className="mt-3 flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800"><AlertTriangle size={15} />Phân công đã có điểm; thao tác này cần xác nhận lần nữa.</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setRevokeRow(null)} className="rounded-lg px-4 py-2 text-sm text-slate-600">Giữ phân công</button><button type="button" onClick={() => void revoke()} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">Thu hồi</button></div></Modal>}
  </section>;
}
