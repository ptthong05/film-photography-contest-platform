import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, Eye, Filter, Images, LockKeyhole, RefreshCw, Search, Trophy, Unlock, Users, XCircle } from "lucide-react";
import { StateMessage } from "../../../components/StateMessage";
import { Toast, type ToastNotice } from "../../../components/Toast";
import { DEFAULT_PAGE_SIZE, Pagination, paginateItems } from "../../../components/Pagination";
import { useFetch } from "../../../hooks/useFetch";
import { adminOperationsService, type AdminManagedUser } from "../../../services/adminOperationsService";
import { contestService } from "../../../services/contestService";
import { organizerUserService } from "../../../services/organizerUserService";
import { registrationService, type RegistrationItem, type RegistrationStatus } from "../../../services/registrationService";
import { submissionService } from "../../../services/submissionService";
import { unifiedUserService } from "../../../services/unifiedUserService";
import type { Contest } from "../../../types/contest";
import type { OrganizerViewProps } from "../../../types/organizer";
import type { Participant } from "../../../types/organizerUser";
import type { Submission, SubmissionStatus } from "../../../types/submission";
import { formatDate, formatDateTime } from "../../../utils/formatDate";
import { ContestCover } from "./ContestCover";
import { OrganizerPageHeader } from "./OrganizerPageHeader";
import { PageHeader } from "./PageHeader";

type ViewSection = "PARTICIPANTS" | "REGISTRATIONS";
type StatusFilter = "ALL" | "ACTIVE" | "LOCKED";
type RegStatusFilter = "ALL" | RegistrationStatus;
type DetailTab = "submissions" | "contests" | "history";
type ParticipantEntry = {
  id: string;
  title: string;
  contestName: string;
  submittedAt: string;
  status: SubmissionStatus;
  source?: Submission;
};

const STATUS_STORAGE_KEY = "filmcontest.organizer.participant-status.v1";
const TAB_ITEMS: { id: DetailTab; label: string }[] = [
  { id: "submissions", label: "Bài dự thi" },
  { id: "contests", label: "Cuộc thi" },
  { id: "history", label: "Lịch sử" },
];

const REG_STATUS_BADGE: Record<RegistrationStatus, { label: string; className: string }> = {
  PENDING: { label: "Chờ duyệt", className: "bg-amber-50 text-amber-700 border border-amber-200" },
  APPROVED: { label: "Đã duyệt", className: "bg-emerald-50 text-emerald-700 border border-emerald-200" },
  REJECTED: { label: "Từ chối", className: "bg-rose-50 text-rose-700 border border-rose-200" },
};

function normalizeUserStatus(status?: string | null): Participant["status"] {
  const upper = String(status ?? "ACTIVE").toUpperCase();
  return upper === "LOCKED" || upper === "SUSPENDED" || upper === "DISABLED" ? "LOCKED" : "ACTIVE";
}

function readStatusOverrides(): Record<string, Participant["status"]> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STATUS_STORAGE_KEY) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, Participant["status"]> : {};
  } catch {
    return {};
  }
}

function ParticipantAvatar({ name = "Thí sinh", size = "size-10" }: { name?: string; size?: string }) {
  const safeName = name || "Thí sinh";
  const colors = ["bg-sky-100 text-sky-800", "bg-violet-100 text-violet-800", "bg-rose-100 text-rose-800", "bg-amber-100 text-amber-800", "bg-emerald-100 text-emerald-800"];
  const hash = [...safeName].reduce((value, character) => value + character.charCodeAt(0), 0);
  const initial = safeName.trim().split(/\s+/).map((part) => part[0]).slice(-2).join("").toUpperCase();
  return <span aria-label={`Ảnh đại diện ${safeName}`} className={`inline-flex shrink-0 items-center justify-center rounded-full text-sm font-bold ${size} ${colors[hash % colors.length]}`}>{initial || "T"}</span>;
}

function ParticipantStatus({ status }: { status: Participant["status"] }) {
  const active = status === "ACTIVE";
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${active ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}><span className={`size-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-rose-500"}`} />{active ? "Đang hoạt động" : "Tạm khóa"}</span>;
}

function makeParticipantEntries(participant: Participant, submissions: Submission[]): ParticipantEntry[] {
  const name = participant.fullName.toLocaleLowerCase("vi-VN");
  const matches = submissions.filter(
    (submission) => submission.authorName.toLocaleLowerCase("vi-VN") === name,
  );
  if (matches.length) return matches.map((submission) => ({ id: submission.id, title: submission.title, contestName: submission.contestName, submittedAt: submission.submittedAt, status: submission.status, source: submission }));
  return (participant.recentSubmissions ?? []).map((submission) => ({ ...submission }));
}

export function ParticipantsView({ onNavigate }: OrganizerViewProps) {
  const contestsQuery = useFetch(contestService.getContests);
  const [section, setSection] = useState<ViewSection>("REGISTRATIONS");
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const [apiUsers, setApiUsers] = useState<AdminManagedUser[]>([]);
  const [mockParticipants, setMockParticipants] = useState<Participant[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<Submission[]>([]);
  const [participantsLoading, setParticipantsLoading] = useState(true);
  const [participantsError, setParticipantsError] = useState<string | null>(null);

  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [registrationsLoading, setRegistrationsLoading] = useState(true);
  const [registrationsError, setRegistrationsError] = useState<string | null>(null);
  const [regKeyword, setRegKeyword] = useState("");
  const [regStatusFilter, setRegStatusFilter] = useState<RegStatusFilter>("ALL");
  const [regContestFilter, setRegContestFilter] = useState<string>("ALL");
  const [regPage, setRegPage] = useState(1);
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [approvingAll, setApprovingAll] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<RegistrationItem | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [contestFilter, setContestFilter] = useState("ALL");
  const [registeredFrom, setRegisteredFrom] = useState("");
  const [registeredTo, setRegisteredTo] = useState("");
  const [submissionFilter, setSubmissionFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("NEWEST");
  const [pageSize, setPageSize] = useState(15);
  const [page, setPage] = useState(1);
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [fallbackSubmission, setFallbackSubmission] = useState<{ entry: ParticipantEntry; participant: Participant } | null>(null);
  const [statusOverrides, setStatusOverrides] = useState(readStatusOverrides);

  const loadUsersAndSubmissions = useCallback(async () => {
    setParticipantsLoading(true);
    setParticipantsError(null);
    try {
      const [usersResult, submissionsResult] = await Promise.allSettled([
        adminOperationsService.getUsers(),
        submissionService.getManagedSubmissions().catch(() => submissionService.getSubmissions()),
      ]);

      if (usersResult.status === "fulfilled") {
        setApiUsers(usersResult.value);
        setMockParticipants([]);
      } else {
        const fallback = await organizerUserService.getParticipants();
        setMockParticipants(fallback);
      }

      if (submissionsResult.status === "fulfilled") {
        setAllSubmissions(submissionsResult.value);
      }
    } catch (error) {
      setParticipantsError(error instanceof Error ? error.message : "Không thể tải dữ liệu thí sinh.");
    } finally {
      setParticipantsLoading(false);
    }
  }, []);

  const loadRegistrations = useCallback(async (contestList: Contest[]) => {
    const numericContests = contestList.filter((contest) => /^\d+$/.test(String(contest.id)));
    if (numericContests.length === 0) {
      setRegistrations([]);
      setRegistrationsError(null);
      setRegistrationsLoading(false);
      return;
    }
    setRegistrationsLoading(true);
    setRegistrationsError(null);
    try {
      const results = await Promise.allSettled(
        numericContests.map((contest) => registrationService.getRegistrationsByContest(contest.id)),
      );
      const merged: RegistrationItem[] = [];
      let failedCount = 0;
      for (const result of results) {
        if (result.status === "fulfilled") {
          merged.push(...result.value);
        } else {
          failedCount += 1;
        }
      }
      if (failedCount === results.length && failedCount > 0) {
        setRegistrationsError("Không thể tải danh sách đơn đăng ký từ máy chủ.");
      }
      setRegistrations(merged);
    } catch (error) {
      setRegistrationsError(error instanceof Error ? error.message : "Không thể tải danh sách đơn đăng ký.");
    } finally {
      setRegistrationsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsersAndSubmissions();
  }, [loadUsersAndSubmissions]);

  useEffect(() => {
    if (contestsQuery.data) {
      void loadRegistrations(contestsQuery.data);
    } else if (!contestsQuery.isLoading) {
      setRegistrationsLoading(false);
    }
  }, [contestsQuery.data, contestsQuery.isLoading, loadRegistrations]);

  useEffect(() => {
    const handleSync = () => {
      setStatusOverrides(readStatusOverrides());
      void loadUsersAndSubmissions();
      if (contestsQuery.data) void loadRegistrations(contestsQuery.data);
    };
    window.addEventListener("usersChanged", handleSync);
    window.addEventListener("filmcontest:registrations-updated", handleSync);
    window.addEventListener("contestRegistrationChanged", handleSync);
    window.addEventListener("focus", handleSync);
    return () => {
      window.removeEventListener("usersChanged", handleSync);
      window.removeEventListener("filmcontest:registrations-updated", handleSync);
      window.removeEventListener("contestRegistrationChanged", handleSync);
      window.removeEventListener("focus", handleSync);
    };
  }, [loadUsersAndSubmissions, loadRegistrations, contestsQuery.data]);

  const userById = useMemo(() => {
    const map = new Map<string, AdminManagedUser>();
    for (const user of apiUsers) {
      map.set(String(user.id), user);
    }
    return map;
  }, [apiUsers]);

  const allNumericContests = useMemo(
    () => (contestsQuery.data ?? []).filter((contest) => /^\d+$/.test(String(contest.id))),
    [contestsQuery.data],
  );

  const contestTitleById = useMemo(() => {
    const map = new Map<number, string>();
    for (const contest of contestsQuery.data ?? []) {
      const numericId = Number(contest.id);
      if (Number.isFinite(numericId)) map.set(numericId, contest.name);
    }
    return map;
  }, [contestsQuery.data]);

  const participants: Participant[] = useMemo(() => {
    if (apiUsers.length > 0) {
      return apiUsers
        .filter((user) => user.role === "PARTICIPANT")
        .map((user) => {
          const userName = (user.name ?? "").toLocaleLowerCase("vi-VN");
          const userSubmissions = allSubmissions.filter(
            (submission) => submission.authorName.toLocaleLowerCase("vi-VN") === userName,
          );
          const approvedRegs = registrations.filter(
            (reg) => String(reg.userId) === String(user.id) && reg.status === "APPROVED",
          );
          const firstRegDate = registrations
            .filter((reg) => String(reg.userId) === String(user.id))
            .map((reg) => reg.registeredAt ?? "")
            .filter(Boolean)
            .sort()[0];
          const firstSubDate = userSubmissions
            .map((sub) => sub.submittedAt)
            .filter(Boolean)
            .sort()[0];

          return {
            id: user.id,
            fullName: user.name || "Thí sinh",
            email: user.email,
            submissionCount: userSubmissions.length,
            registeredAt: firstRegDate || firstSubDate || new Date().toISOString().slice(0, 10),
            status: normalizeUserStatus(user.status),
            recentSubmissions: approvedRegs.map((reg) => ({
              id: `reg-${reg.id}`,
              title: "Đã đăng ký tham gia",
              contestName: reg.contestTitle || contestTitleById.get(reg.contestId) || `Cuộc thi #${reg.contestId}`,
              submittedAt: reg.registeredAt || new Date().toISOString().slice(0, 10),
              status: "PENDING",
            })),
          };
        });
    }
    return mockParticipants;
  }, [apiUsers, mockParticipants, allSubmissions, registrations, contestTitleById]);

  const contestNames = [...new Set([
    ...(contestsQuery.data ?? []).map((contest) => contest.name),
    ...participants.flatMap((participant) => (participant.recentSubmissions ?? []).map((submission) => submission.contestName)),
  ])].sort((a, b) => a.localeCompare(b, "vi"));
  const statusOf = (participant: Participant) => statusOverrides[participant.id] ?? participant.status;
  const entriesOf = (participant: Participant) => makeParticipantEntries(participant, allSubmissions);
  const activeCount = participants.filter((participant) => statusOf(participant) === "ACTIVE").length;
  const lockedCount = participants.filter((participant) => statusOf(participant) === "LOCKED").length;
  const statusTabs: { id: StatusFilter; label: string; count: number }[] = [
    { id: "ALL", label: "Tất cả", count: participants.length },
    { id: "ACTIVE", label: "Đang hoạt động", count: activeCount },
    { id: "LOCKED", label: "Tạm khóa", count: lockedCount },
  ];

  const pendingRegCount = registrations.filter((reg) => reg.status === "PENDING").length;
  const approvedRegCount = registrations.filter((reg) => reg.status === "APPROVED").length;
  const rejectedRegCount = registrations.filter((reg) => reg.status === "REJECTED").length;

  const filteredRegistrations = useMemo(() => {
    const query = regKeyword.trim().toLocaleLowerCase("vi-VN");
    const statusWeight: Record<RegistrationStatus, number> = { PENDING: 0, APPROVED: 1, REJECTED: 2 };
    return [...registrations]
      .filter((reg) => {
        if (regStatusFilter !== "ALL" && reg.status !== regStatusFilter) return false;
        if (regContestFilter !== "ALL" && String(reg.contestId) !== regContestFilter) return false;
        if (!query) return true;
        const applicant = userById.get(String(reg.userId));
        const contestTitle = reg.contestTitle || contestTitleById.get(reg.contestId) || "";
        const haystack = `${applicant?.name ?? ""} ${applicant?.email ?? ""} ${reg.userId} ${contestTitle} ${reg.note ?? ""}`.toLocaleLowerCase("vi-VN");
        return haystack.includes(query);
      })
      .sort((a, b) => {
        const weightDiff = statusWeight[a.status] - statusWeight[b.status];
        if (weightDiff !== 0) return weightDiff;
        return (b.registeredAt ?? "").localeCompare(a.registeredAt ?? "");
      });
  }, [registrations, regStatusFilter, regContestFilter, regKeyword, userById, contestTitleById]);

  useEffect(() => {
    setRegPage(1);
  }, [regStatusFilter, regContestFilter, regKeyword, registrations.length]);

  const {
    currentPage: regCurrentPage,
    pageCount: regPageCount,
    pageItems: pagedRegistrations,
  } = paginateItems(filteredRegistrations, regPage, DEFAULT_PAGE_SIZE);

  const handleReviewRegistration = async (reg: RegistrationItem, decision: RegistrationStatus, note?: string) => {
    setReviewingId(reg.id);
    try {
      const updated = await registrationService.reviewRegistration(reg.id, decision, note);
      setRegistrations((prev) => prev.map((item) => (item.id === reg.id ? updated : item)));
      setRejectTarget(null);
      setRejectNote("");
      setToast({
        type: decision === "APPROVED" ? "success" : "info",
        message: decision === "APPROVED" ? "Đã duyệt đơn đăng ký tham gia cuộc thi." : "Đã từ chối đơn đăng ký.",
      });
      window.dispatchEvent(new Event("filmcontest:registrations-updated"));
      window.dispatchEvent(new Event("contestRegistrationChanged"));
    } catch (error) {
      setToast({
        type: "error",
        message: error instanceof Error ? error.message : "Không thể cập nhật trạng thái đơn đăng ký.",
      });
    } finally {
      setReviewingId(null);
    }
  };

  const pendingInScopeCount = useMemo(
    () => registrations.filter(
      (reg) => reg.status === "PENDING" && (regContestFilter === "ALL" || String(reg.contestId) === regContestFilter),
    ).length,
    [registrations, regContestFilter],
  );

  const handleApproveAllRegistrations = async () => {
    if (pendingInScopeCount === 0) return;
    setApprovingAll(true);
    try {
      const targetContestId = regContestFilter !== "ALL" ? regContestFilter : undefined;
      const updatedItems = await registrationService.approveAllRegistrations(targetContestId);
      const updatedMap = new Map(updatedItems.map((item) => [item.id, item]));
      setRegistrations((prev) => prev.map((item) => updatedMap.get(item.id) ?? item));
      setToast({
        type: "success",
        message: `Đã duyệt tất cả ${updatedItems.length} đơn đăng ký đang chờ.`,
      });
      window.dispatchEvent(new Event("filmcontest:registrations-updated"));
      window.dispatchEvent(new Event("contestRegistrationChanged"));
    } catch (error) {
      setToast({
        type: "error",
        message: error instanceof Error ? error.message : "Không thể duyệt hàng loạt đơn đăng ký.",
      });
    } finally {
      setApprovingAll(false);
    }
  };

  const filteredParticipants = useMemo(() => {
    const query = keyword.trim().toLocaleLowerCase("vi-VN");
    return [...participants].filter((participant) => {
      const status = statusOverrides[participant.id] ?? participant.status;
      const entries = makeParticipantEntries(participant, allSubmissions);
      const matchesSearch = !query || `${participant.fullName} ${participant.email}`.toLocaleLowerCase("vi-VN").includes(query);
      const matchesStatus = statusFilter === "ALL" || status === statusFilter;
      const matchesContest = contestFilter === "ALL" || entries.some((entry) => entry.contestName === contestFilter);
      const matchesDate = (!registeredFrom || participant.registeredAt >= registeredFrom) && (!registeredTo || participant.registeredAt <= registeredTo);
      const count = participant.submissionCount;
      const matchesSubmissionCount = submissionFilter === "ALL" || (submissionFilter === "0" ? count === 0 : submissionFilter === "1-2" ? count >= 1 && count <= 2 : count >= 3);
      return matchesSearch && matchesStatus && matchesContest && matchesDate && matchesSubmissionCount;
    }).sort((left, right) => sortBy === "MOST_SUBMISSIONS" ? right.submissionCount - left.submissionCount : right.registeredAt.localeCompare(left.registeredAt));
  }, [participants, allSubmissions, keyword, statusOverrides, statusFilter, contestFilter, registeredFrom, registeredTo, submissionFilter, sortBy]);

  const pageCount = Math.max(1, Math.ceil(filteredParticipants.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleParticipants = filteredParticipants.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const setFilter = <T,>(setter: (value: T) => void, value: T) => { setter(value); setPage(1); };

  const toggleStatus = (participant: Participant) => {
    const nextStatus: Participant["status"] = statusOf(participant) === "LOCKED" ? "ACTIVE" : "LOCKED";
    const next = { ...statusOverrides, [participant.id]: nextStatus };
    setStatusOverrides(next);
    localStorage.setItem(STATUS_STORAGE_KEY, JSON.stringify(next));
    unifiedUserService.updateUserStatus(participant.id, nextStatus);
  };

  if (fallbackSubmission) return <RecentSubmissionDetail entry={fallbackSubmission.entry} participant={fallbackSubmission.participant} onBack={() => setFallbackSubmission(null)} />;

  if (selectedParticipant) {
    return <ParticipantDetailPage
      participant={{ ...selectedParticipant, status: statusOf(selectedParticipant) }}
      entries={entriesOf(selectedParticipant)}
      contests={contestsQuery.data ?? []}
      onBack={() => setSelectedParticipant(null)}
      onToggleStatus={() => toggleStatus(selectedParticipant)}
      onOpenFallback={(entry) => setFallbackSubmission({ entry, participant: selectedParticipant })}
      onNavigate={onNavigate}
    />;
  }

  return (
    <section aria-label="Quản lý thí sinh & Đơn đăng ký" className="space-y-5">
      <Toast toast={toast} onClose={() => setToast(null)} />
      <OrganizerPageHeader
        title="Thí sinh & Đơn đăng ký"
        description="Xét duyệt đơn đăng ký tham gia cuộc thi và theo dõi hồ sơ thí sinh từ hệ thống."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Phân mục quản lý thí sinh" className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            role="tab"
            aria-selected={section === "REGISTRATIONS"}
            onClick={() => setSection("REGISTRATIONS")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              section === "REGISTRATIONS" ? "bg-[#0B356B] text-white shadow-sm" : "text-slate-600 hover:text-[#0B356B]"
            }`}
          >
            <ClipboardCheck size={16} aria-hidden="true" />
            Duyệt đơn đăng ký
            <span className={`rounded-full px-2 py-0.5 text-xs ${
              section === "REGISTRATIONS" ? "bg-white/20 text-white" : pendingRegCount > 0 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"
            }`}>
              {pendingRegCount > 0 ? `${pendingRegCount} chờ` : registrations.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === "PARTICIPANTS"}
            onClick={() => setSection("PARTICIPANTS")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              section === "PARTICIPANTS" ? "bg-[#0B356B] text-white shadow-sm" : "text-slate-600 hover:text-[#0B356B]"
            }`}
          >
            <Users size={16} aria-hidden="true" />
            Hồ sơ thí sinh
            <span className={`rounded-full px-2 py-0.5 text-xs ${section === "PARTICIPANTS" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>
              {participants.length}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadUsersAndSubmissions();
            if (contestsQuery.data) void loadRegistrations(contestsQuery.data);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw size={14} aria-hidden="true" />
          Làm mới dữ liệu
        </button>
      </div>

      {section === "REGISTRATIONS" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 pt-2">
            <div role="tablist" aria-label="Lọc đơn theo trạng thái" className="flex flex-wrap gap-1">
              {[
                { id: "ALL" as const, label: "Tất cả", count: registrations.length },
                { id: "PENDING" as const, label: "Chờ duyệt", count: pendingRegCount },
                { id: "APPROVED" as const, label: "Đã duyệt", count: approvedRegCount },
                { id: "REJECTED" as const, label: "Từ chối", count: rejectedRegCount },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={regStatusFilter === tab.id}
                  onClick={() => setRegStatusFilter(tab.id)}
                  className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold ${
                    regStatusFilter === tab.id ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-blue-700"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${regStatusFilter === tab.id ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"}`}>{tab.count}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={approvingAll || pendingInScopeCount === 0}
              onClick={() => void handleApproveAllRegistrations()}
              className="mb-2 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CheckCircle2 size={14} aria-hidden="true" />
              {approvingAll ? "Đang duyệt tất cả..." : `Duyệt tất cả (${pendingInScopeCount})`}
            </button>
          </div>

          <div className="grid gap-3 p-4 md:grid-cols-2">
            <label className="relative">
              <span className="sr-only">Tìm đơn đăng ký</span>
              <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                value={regKeyword}
                onChange={(event) => setRegKeyword(event.target.value)}
                placeholder="Tìm theo tên thí sinh, email hoặc cuộc thi..."
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm text-slate-600">
              <Filter size={15} className="shrink-0 text-blue-600" aria-hidden="true" />
              <span className="sr-only">Lọc theo cuộc thi</span>
              <select
                value={regContestFilter}
                onChange={(event) => setRegContestFilter(event.target.value)}
                className="min-w-0 flex-1 bg-transparent py-2.5 outline-none"
              >
                <option value="ALL">Tất cả cuộc thi</option>
                {allNumericContests.map((contest) => (
                  <option key={contest.id} value={String(contest.id)}>
                    {contest.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {rejectTarget && (
            <div className="mx-4 mb-4 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1">
                <p className="text-xs font-semibold text-rose-800">
                  Từ chối đơn #{rejectTarget.id} · {userById.get(String(rejectTarget.userId))?.name ?? rejectTarget.userId}
                </p>
                <input
                  value={rejectNote}
                  onChange={(event) => setRejectNote(event.target.value)}
                  placeholder="Nhập lý do từ chối (tùy chọn)..."
                  className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-rose-400"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={reviewingId === rejectTarget.id}
                  onClick={() => void handleReviewRegistration(rejectTarget, "REJECTED", rejectNote.trim() || undefined)}
                  className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {reviewingId === rejectTarget.id ? "Đang xử lý..." : "Xác nhận từ chối"}
                </button>
                <button
                  type="button"
                  onClick={() => { setRejectTarget(null); setRejectNote(""); }}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {registrationsLoading && <div className="p-4"><StateMessage message="Đang tải danh sách đơn đăng ký..." /></div>}
          {registrationsError && <div className="p-4"><StateMessage message={registrationsError} isError /></div>}

          {!registrationsLoading && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-y border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="px-4 py-3">Thí sinh</th>
                    <th scope="col" className="px-4 py-3">Cuộc thi</th>
                    <th scope="col" className="px-4 py-3">Ngày giờ đăng ký</th>
                    <th scope="col" className="px-4 py-3">Trạng thái</th>
                    <th scope="col" className="px-4 py-3 text-right">Xét duyệt</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRegistrations.map((reg) => {
                    const applicant = userById.get(String(reg.userId));
                    const contestTitle = reg.contestTitle || contestTitleById.get(reg.contestId) || `Cuộc thi #${reg.contestId}`;
                    const badge = REG_STATUS_BADGE[reg.status] ?? REG_STATUS_BADGE.PENDING;
                    const busy = reviewingId === reg.id;
                    return (
                      <tr key={reg.id} className="border-b border-slate-100 last:border-0 hover:bg-blue-50/30">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <ParticipantAvatar name={applicant?.name || "Thí sinh"} />
                            <div className="min-w-0">
                              <p className="font-semibold text-[#0B356B]">{applicant?.name || `Người dùng ${String(reg.userId).slice(0, 8)}`}</p>
                              <p className="truncate text-xs text-slate-500">{applicant?.email || String(reg.userId)}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-800">{contestTitle}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-slate-600">{reg.registeredAt ? formatDateTime(reg.registeredAt) : "—"}</td>
                        <td className="px-4 py-3.5">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${badge.className}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {reg.status !== "APPROVED" && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleReviewRegistration(reg, "APPROVED")}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <CheckCircle2 size={14} aria-hidden="true" />
                                Duyệt
                              </button>
                            )}
                            {reg.status !== "REJECTED" && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => { setRejectTarget(reg); setRejectNote(reg.note ?? ""); }}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                              >
                                <XCircle size={14} aria-hidden="true" />
                                Từ chối
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredRegistrations.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-14 text-center">
                        <div className="mx-auto flex max-w-sm flex-col items-center">
                          <ClipboardCheck size={30} className="text-slate-300" aria-hidden="true" />
                          <p className="mt-3 font-semibold text-slate-700">Chưa có đơn đăng ký nào</p>
                          <p className="mt-1 text-sm text-slate-500">Đơn đăng ký từ thí sinh ở từng cuộc thi sẽ xuất hiện tại đây để Ban tổ chức duyệt.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div className="border-t border-slate-100 px-4 py-3">
                <Pagination
                  page={regCurrentPage}
                  totalPages={regPageCount}
                  totalItems={filteredRegistrations.length}
                  pageSize={DEFAULT_PAGE_SIZE}
                  itemLabel="đơn đăng ký"
                  onChange={setRegPage}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {section === "PARTICIPANTS" && participantsLoading && <StateMessage message="Đang tải danh sách thí sinh..." />}
      {section === "PARTICIPANTS" && participantsError && <StateMessage message={participantsError} isError />}
      {section === "PARTICIPANTS" && !participantsLoading && <>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div role="tablist" aria-label="Lọc thí sinh theo trạng thái" className="flex gap-1 overflow-x-auto border-b border-slate-200 px-4 pt-2">
            {statusTabs.map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={statusFilter === tab.id} onClick={() => setFilter(setStatusFilter, tab.id)} className={`shrink-0 border-b-2 px-3 py-3 text-xs font-semibold transition sm:text-sm ${statusFilter === tab.id ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-blue-700"}`}>{tab.label} ({tab.count})</button>)}
          </div>

          <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
            <label className="relative md:col-span-2 xl:col-span-2"><span className="sr-only">Tìm thí sinh</span><Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input value={keyword} onChange={(event) => setFilter(setKeyword, event.target.value)} placeholder="Tìm theo họ tên, email..." className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /></label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs text-slate-500"><span className="shrink-0">Từ ngày</span><input aria-label="Đăng ký từ ngày" type="date" value={registeredFrom} onChange={(event) => setFilter(setRegisteredFrom, event.target.value)} className="min-w-0 flex-1 py-2 text-sm text-slate-700 outline-none" /></label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs text-slate-500"><span className="shrink-0">Đến ngày</span><input aria-label="Đăng ký đến ngày" type="date" value={registeredTo} onChange={(event) => setFilter(setRegisteredTo, event.target.value)} className="min-w-0 flex-1 py-2 text-sm text-slate-700 outline-none" /></label>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm text-slate-600"><Filter size={15} className="shrink-0 text-blue-600" aria-hidden="true" /><span className="sr-only">Lọc theo cuộc thi</span><select value={contestFilter} onChange={(event) => setFilter(setContestFilter, event.target.value)} className="min-w-0 flex-1 bg-transparent py-2.5 outline-none"><option value="ALL">Tất cả cuộc thi</option>{contestNames.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
            <label className="rounded-xl border border-slate-200 px-3 text-sm text-slate-600"><span className="sr-only">Lọc theo số bài nộp</span><select value={submissionFilter} onChange={(event) => setFilter(setSubmissionFilter, event.target.value)} className="w-full bg-transparent py-2.5 outline-none"><option value="ALL">Mọi số bài nộp</option><option value="0">Chưa nộp bài</option><option value="1-2">1–2 bài</option><option value="3+">3 bài trở lên</option></select></label>
            <label className="rounded-xl border border-slate-200 px-3 text-sm text-slate-600"><span className="sr-only">Sắp xếp thí sinh</span><select value={sortBy} onChange={(event) => setFilter(setSortBy, event.target.value)} className="w-full bg-transparent py-2.5 outline-none"><option value="NEWEST">Đăng ký mới nhất</option><option value="MOST_SUBMISSIONS">Nhiều bài nhất</option></select></label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-y border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th scope="col" className="w-14 px-4 py-3">#</th><th scope="col" className="px-4 py-3">Thí sinh</th><th scope="col" className="px-4 py-3">Email</th><th scope="col" className="px-4 py-3">Bài dự thi</th><th scope="col" className="px-4 py-3">Ngày đăng ký</th><th scope="col" className="px-4 py-3">Trạng thái</th><th scope="col" className="px-4 py-3 text-right">Thao tác</th></tr></thead>
              <tbody>
                {visibleParticipants.map((participant, index) => (
                  <tr key={participant.id} className="border-b border-slate-100 last:border-0 hover:bg-blue-50/40">
                    <td className="px-4 py-3.5 text-slate-500">{(currentPage - 1) * pageSize + index + 1}</td>
                    <td className="px-4 py-3.5"><div className="flex items-center gap-3"><ParticipantAvatar name={participant.fullName} /><span className="font-semibold text-[#0B356B]">{participant.fullName}</span></div></td>
                    <td className="px-4 py-3.5 text-slate-600">{participant.email}</td>
                    <td className="px-4 py-3.5 font-semibold text-slate-700">{participant.submissionCount}</td>
                    <td className="px-4 py-3.5 text-slate-600">{formatDate(participant.registeredAt)}</td>
                    <td className="px-4 py-3.5"><ParticipantStatus status={statusOf(participant)} /></td>
                    <td className="px-4 py-3.5 text-right"><button type="button" onClick={() => setSelectedParticipant(participant)} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"><Eye size={14} aria-hidden="true" />Xem</button></td>
                  </tr>
                ))}
                {visibleParticipants.length === 0 && <tr><td colSpan={7} className="px-4 py-14 text-center"><div className="mx-auto flex max-w-sm flex-col items-center"><Users size={30} className="text-slate-300" aria-hidden="true" /><p className="mt-3 font-semibold text-slate-700">Không tìm thấy thí sinh phù hợp</p><p className="mt-1 text-sm text-slate-500">Thử thay đổi từ khóa hoặc điều kiện lọc.</p></div></td></tr>}
              </tbody>
            </table>
          </div>
          <footer className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <span>Hiển thị {filteredParticipants.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filteredParticipants.length)} / {filteredParticipants.length} thí sinh</span>
            <div className="flex items-center gap-2 self-end sm:self-auto"><label htmlFor="participant-page-size">Số dòng</label><select id="participant-page-size" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5"><option value={15}>15</option><option value={30}>30</option><option value={50}>50</option></select><button type="button" disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Trang trước" className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40"><ChevronLeft size={16} /></button><span>{currentPage} / {pageCount}</span><button type="button" disabled={currentPage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} aria-label="Trang sau" className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40"><ChevronRight size={16} /></button></div>
          </footer>
        </div>
      </>}
    </section>
  );
}

function ParticipantDetailPage({ participant, entries, contests, onBack, onToggleStatus, onOpenFallback, onNavigate }: {
  participant: Participant;
  entries: ParticipantEntry[];
  contests: Contest[];
  onBack: () => void;
  onToggleStatus: () => void;
  onOpenFallback: (entry: ParticipantEntry) => void;
  onNavigate: OrganizerViewProps["onNavigate"];
}) {
  const [activeTab, setActiveTab] = useState<DetailTab>("submissions");
  const registrations = [...new Set(entries.map((entry) => entry.contestName))];
  return (
    <section aria-label={`Hồ sơ thí sinh ${participant.fullName}`} className="space-y-5">
      <PageHeader title={participant.fullName} eyebrow="HỒ SƠ THÍ SINH" onBack={onBack} />

      <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
          <ParticipantAvatar name={participant.fullName} size="size-20 text-2xl" />
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-3"><h2 className="text-xl font-bold text-[#0B356B]">{participant.fullName}</h2><ParticipantStatus status={participant.status} /></div><p className="mt-1 text-sm text-slate-600">{participant.email}</p><p className="mt-1 text-xs text-slate-500">Mã thí sinh: {participant.id} · Đăng ký: {formatDate(participant.registeredAt)}</p></div>
          <button type="button" onClick={onToggleStatus} className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold ${participant.status === "LOCKED" ? "border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50" : "bg-rose-600 text-white hover:bg-rose-700"}`}>{participant.status === "LOCKED" ? <Unlock size={16} /> : <LockKeyhole size={16} />}{participant.status === "LOCKED" ? "Mở khóa tài khoản" : "Khóa tài khoản"}</button>
        </div>
      </article>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div role="tablist" aria-label="Thông tin thí sinh" className="flex gap-1 border-b border-slate-200 px-4 pt-2">
          {TAB_ITEMS.map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} onClick={() => setActiveTab(tab.id)} className={`border-b-2 px-4 py-3 text-sm font-semibold ${activeTab === tab.id ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-blue-700"}`}>{tab.label}{tab.id === "submissions" ? ` (${entries.length})` : tab.id === "contests" ? ` (${registrations.length})` : ""}</button>)}
        </div>
        <div role="tabpanel" className="p-4 sm:p-6">
          {activeTab === "submissions" && (entries.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {entries.map((entry, index) => <button key={entry.id} type="button" onClick={() => entry.source ? onNavigate({ view: "SUBMISSION_DETAIL", id: entry.source.id, backTo: "PARTICIPANTS" }) : onOpenFallback(entry)} className="group overflow-hidden rounded-xl border border-slate-200 text-left transition hover:border-blue-300 hover:shadow-sm">
              <div className="h-36 overflow-hidden bg-slate-100"><ContestCover title={entry.contestName} seed={index} className="h-full w-full object-cover transition group-hover:scale-[1.02]" /></div>
              <div className="p-4"><div className="flex items-start justify-between gap-2"><p className="font-semibold text-[#0B356B]">{entry.title}</p><span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${entry.status === "VALID" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{entry.status === "VALID" ? "Đã duyệt" : "Chờ duyệt"}</span></div><p className="mt-1 text-xs text-slate-500">{entry.contestName} · {formatDate(entry.submittedAt)}</p><span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-700">Mở chi tiết <Eye size={13} /></span></div>
            </button>)}
          </div> : <EmptyDetail icon={Images} title="Chưa có bài dự thi" description="Các bài thí sinh gửi sẽ xuất hiện tại đây." />)}
          {activeTab === "contests" && (registrations.length ? <div className="grid gap-3 sm:grid-cols-2">{registrations.map((name) => {
            const contest = contests.find((item) => item.name === name);
            return <article key={name} className="flex items-center gap-3 rounded-xl border border-slate-200 p-4"><span className="flex size-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Trophy size={19} /></span><div><p className="font-semibold text-[#0B356B]">{name}</p><p className="mt-1 text-xs text-slate-500">{contest ? `${formatDate(contest.startDate)} – ${formatDate(contest.endDate)}` : "Đăng ký được ghi nhận qua bài dự thi"}</p></div></article>;
          })}</div> : <EmptyDetail icon={Trophy} title="Chưa tham gia cuộc thi" description="Cuộc thi đăng ký sẽ được hiển thị tại đây." />)}
          {activeTab === "history" && <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900"><CalendarDays size={18} className="mt-0.5 shrink-0" /><p>Hệ thống hiện chưa cung cấp nhật ký đăng nhập hoặc lý do khóa tài khoản. Các mốc đăng ký và nộp bài đã ghi nhận được hiển thị bên dưới.</p></div>
            <ol className="space-y-3">{[
              { date: participant.registeredAt, label: "Tạo tài khoản thí sinh", detail: "Tham gia nền tảng FilmContest" },
              ...entries.map((entry) => ({ date: entry.submittedAt, label: "Nộp bài dự thi", detail: `${entry.title} · ${entry.contestName}` })),
            ].sort((left, right) => right.date.localeCompare(left.date)).map((event, index) => <li key={`${event.date}-${event.label}-${index}`} className="flex gap-3"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-blue-500" /><div className="flex flex-1 flex-col gap-1 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between"><span><span className="font-semibold text-slate-800">{event.label}</span><span className="mt-0.5 block text-xs text-slate-500">{event.detail}</span></span><time className="text-xs text-slate-500">{formatDate(event.date)}</time></div></li>)}</ol>
          </div>}
        </div>
      </div>
    </section>
  );
}

function RecentSubmissionDetail({ entry, participant, onBack }: { entry: ParticipantEntry; participant: Participant; onBack: () => void }) {
  return <section aria-label={`Chi tiết bài dự thi ${entry.title}`} className="space-y-5">
    <PageHeader title={entry.title} subtitle={`${participant.fullName} · ${entry.contestName}`} eyebrow="BÀI DỰ THI" onBack={onBack} />
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="h-64 bg-slate-100 sm:h-96"><ContestCover title={entry.contestName} seed={0} className="h-full w-full object-cover" /></div><div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6"><div><p className="text-xs text-slate-500">Tác giả</p><p className="mt-1 font-semibold text-[#0B356B]">{participant.fullName}</p></div><div><p className="text-xs text-slate-500">Cuộc thi</p><p className="mt-1 font-semibold text-[#0B356B]">{entry.contestName}</p></div><div><p className="text-xs text-slate-500">Ngày nộp</p><p className="mt-1 font-semibold text-[#0B356B]">{formatDate(entry.submittedAt)}</p></div><div><p className="text-xs text-slate-500">Trạng thái</p><p className="mt-1 font-semibold text-[#0B356B]">{entry.status === "VALID" ? "Đã duyệt" : "Chờ duyệt"}</p></div></div></article>
  </section>;
}

function EmptyDetail({ icon: Icon, title, description }: { icon: typeof Users; title: string; description: string }) {
  return <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center"><span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><Icon size={22} aria-hidden="true" /></span><p className="mt-3 font-semibold text-slate-700">{title}</p><p className="mt-1 text-sm text-slate-500">{description}</p></div>;
}
