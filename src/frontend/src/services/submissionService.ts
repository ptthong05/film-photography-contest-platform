import { mockRequest } from "./mockClient";
import { request } from "./apiClient";
import { API_BASE_URL } from "./apiConfig";
import { authService } from "./authService";
import { contestService } from "./contestService";
import { getAllUnifiedSubmissions } from "./contestSyncService";
import type { Contest } from "../types/contest";
import type { FilmMetadata, Submission } from "../types/submission";
import type { AiAnalysisResult } from "../types/aiAnalysis";

function getAllAvailableSubmissions(): Submission[] {
  return getAllUnifiedSubmissions();
}

/** Shape thật của SubmissionResponse phía backend (SubmissionController, profile tv3). */
export interface BackendFilmMetadata {
  filmBrand?: string | null;
  filmStock?: string | null;
  iso?: number | null;
  camera?: string | null;
  lens?: string | null;
  filmFormat?: string | null;
  frameNumber?: string | null;
  shootingDate?: string | null;
  shootingLocation?: string | null;
  developingLab?: string | null;
  scanSpec?: string | null;
}

export type BackendSubmissionStatus = "PENDING" | "VERIFIED" | "REJECTED";

export interface BackendSubmissionResponse {
  id: string;
  code: string;
  contestId: string;
  contestTitle: string | null;
  participantId: string;
  authorName: string | null;
  authorEmail: string | null;
  title: string;
  description: string | null;
  category: string | null;
  frameId: string | null;
  imageUrls: string[];
  thumbnailUrls: string[];
  negativeUrls: string[];
  metadata: BackendFilmMetadata | null;
  status: BackendSubmissionStatus;
  rejectionReason: string | null;
  submittedAt: string;
}

export interface VerificationEventItem {
  id: string;
  action: string;
  reason?: string | null;
  actorId?: string | null;
  actorRole?: string | null;
  submissionStatus?: string | null;
  evidenceState?: string | null;
  createdAt?: string | null;
}

function mapBackendMetadata(metadata: BackendFilmMetadata | null): FilmMetadata {
  return {
    filmStock: metadata?.filmStock ?? "",
    iso: metadata?.iso != null ? String(metadata.iso) : "",
    camera: metadata?.camera ?? "",
    lens: metadata?.lens ?? "",
    format: metadata?.filmFormat ?? "",
    filmFormat: metadata?.filmFormat ?? undefined,
    rollCode: "",
    frame: metadata?.frameNumber ?? "",
    frameNumber: metadata?.frameNumber ?? undefined,
    location: metadata?.shootingLocation ?? "",
    shootingLocation: metadata?.shootingLocation ?? undefined,
    lab: metadata?.developingLab ?? "",
    developingLab: metadata?.developingLab ?? undefined,
    scan: metadata?.scanSpec ?? "",
    scanSpec: metadata?.scanSpec ?? undefined,
    negative: "",
  };
}

/**
 * Map trạng thái backend sang model hiển thị phía frontend:
 * PENDING -> chờ duyệt, VERIFIED -> đã duyệt (bài hợp lệ), REJECTED -> đã từ chối.
 */
function resolveSubmissionAssetUrl(url?: string | null): string {
  if (!url) return "";
  if (url.startsWith("/api/")) {
    return `${API_BASE_URL.replace(/\/api\/?$/, "")}${url}`;
  }
  return url;
}

function mapBackendSubmission(response: BackendSubmissionResponse): Submission {
  const reviewStatus =
    response.status === "VERIFIED" ? "APPROVED" : response.status === "REJECTED" ? "REJECTED" : "PENDING";
  const resolvedImages = (response.imageUrls ?? []).map(resolveSubmissionAssetUrl).filter(Boolean);
  const resolvedThumbnails = (response.thumbnailUrls ?? []).map(resolveSubmissionAssetUrl).filter(Boolean);
  return {
    id: response.id,
    code: response.code,
    title: response.title,
    authorName: response.authorName ?? response.authorEmail ?? "—",
    contestId: response.contestId,
    contestName: response.contestTitle ?? "",
    contestTitle: response.contestTitle ?? undefined,
    submittedAt: response.submittedAt,
    status: response.status === "VERIFIED" ? "VALID" : "PENDING",
    reviewStatus,
    rejectionReason: response.rejectionReason,
    metadata: mapBackendMetadata(response.metadata),
    imageUrl: resolvedImages[0] ?? resolvedThumbnails[0],
    imageUrls: resolvedImages,
    thumbnailUrls: resolvedThumbnails,
    category: response.category ?? undefined,
    description: response.description ?? undefined,
  };
}

function findLocalSubmission(id: string): Submission | null {
  for (const key of getParticipantEntriesStorageKeys()) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed: StoredParticipantEntry[] = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      const hit = parsed.find((item) => item.id === id);
      if (hit) return mapStoredEntryToSubmission(hit);
    } catch {
      // ignore malformed local storage item
    }
  }
  const list = getAllAvailableSubmissions();
  return list.find((s) => s.id === id || s.code === id || s.title.toLowerCase() === id.toLowerCase()) ?? null;
}

interface StoredParticipantEntry {
  id: string;
  code?: string;
  contestId?: string;
  contestTitle?: string;
  contestName?: string;
  authorName?: string;
  title?: string;
  description?: string;
  photoUrl?: string;
  imageUrl?: string;
  submittedAt?: string;
  createdAt?: string;
  status?: string;
  rejectReason?: string | null;
  filmStock?: string;
  filmBrand?: string;
  iso?: number | string;
  cameraBody?: string;
  lens?: string;
  filmFormat?: string;
  frameNumber?: string;
  shootingLocation?: string;
  developingLab?: string;
  scanningSpecs?: string;
}

function getParticipantEntriesStorageKeys(): string[] {
  if (typeof window === "undefined") return [];
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && (key === "participant_entries" || key.startsWith("participant_entries::"))) {
      keys.push(key);
    }
  }
  return keys;
}

function mapStoredEntryToSubmission(entry: StoredParticipantEntry, matchedContest?: Contest): Submission {
  const rawStatus = entry.status ?? "Đang chờ duyệt";
  const isApproved = rawStatus === "Đã duyệt" || rawStatus === "Đã chấm" || rawStatus === "VERIFIED";
  const isRejected = rawStatus === "Từ chối" || rawStatus === "REJECTED";
  const reviewStatus: Submission["reviewStatus"] = isApproved ? "APPROVED" : isRejected ? "REJECTED" : "PENDING";
  const contestName = matchedContest?.name || entry.contestTitle || entry.contestName || `Cuộc thi #${entry.contestId ?? ""}`;
  return {
    id: entry.id,
    code: entry.code || `SUB-${entry.id.slice(-6).toUpperCase()}`,
    title: entry.title || "Tác phẩm dự thi",
    authorName: entry.authorName || "Thí sinh",
    contestId: matchedContest?.id ?? entry.contestId,
    contestName,
    contestTitle: contestName,
    submittedAt: entry.submittedAt || entry.createdAt || new Date().toISOString().slice(0, 10),
    createdAt: entry.createdAt,
    status: isApproved ? "VALID" : "PENDING",
    reviewStatus,
    rejectionReason: entry.rejectReason ?? null,
    metadata: {
      filmStock: entry.filmStock || entry.filmBrand || "—",
      iso: entry.iso != null ? String(entry.iso) : "—",
      camera: entry.cameraBody || "—",
      lens: entry.lens || "—",
      format: entry.filmFormat || "35mm",
      rollCode: "",
      frame: entry.frameNumber || "01",
      location: entry.shootingLocation || "—",
      lab: entry.developingLab || "Lab Film",
      scan: entry.scanningSpecs || "Noritsu",
      negative: "",
    },
    imageUrl: entry.imageUrl || entry.photoUrl,
    imageUrls: entry.imageUrl || entry.photoUrl ? [entry.imageUrl || entry.photoUrl || ""] : [],
    thumbnailUrls: entry.photoUrl ? [entry.photoUrl] : [],
    description: entry.description,
  };
}

function isUnmountedSubmissionEndpoint(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message;
  return (
    msg.includes("(404)") ||
    msg.includes("Không tìm thấy tài nguyên") ||
    msg.includes("Đã xảy ra lỗi máy chủ") ||
    msg.includes("Failed to fetch")
  );
}

function collectScopedLocalSubmissions(managedContests: Contest[], contestIdFilter?: string): Submission[] {
  if (managedContests.length === 0) return [];
  const byId = new Map<string, Contest>();
  const byTitle = new Map<string, Contest>();
  for (const contest of managedContests) {
    byId.set(String(contest.id), contest);
    byTitle.set(contest.name.trim().toLowerCase(), contest);
  }

  const seenIds = new Set<string>();
  const results: Submission[] = [];
  for (const key of getParticipantEntriesStorageKeys()) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed: StoredParticipantEntry[] = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      for (const entry of parsed) {
        if (!entry?.id || seenIds.has(entry.id)) continue;
        const matched =
          (entry.contestId ? byId.get(String(entry.contestId)) : undefined) ||
          (entry.contestTitle ? byTitle.get(entry.contestTitle.trim().toLowerCase()) : undefined) ||
          (entry.contestName ? byTitle.get(entry.contestName.trim().toLowerCase()) : undefined);
        if (!matched) continue;
        if (contestIdFilter && String(matched.id) !== String(contestIdFilter)) continue;
        seenIds.add(entry.id);
        results.push(mapStoredEntryToSubmission(entry, matched));
      }
    } catch {
      // ignore invalid storage payload
    }
  }
  return results;
}

export interface SubmissionPrecheckItem {
  label: string;
  detail: string;
  status: "PASS" | "WARN" | "FAIL";
}

export interface SubmissionPrecheckResult {
  passed: boolean;
  duplicateDetected: boolean;
  similarityScore: number | null;
  matchedSubmissionId: string | null;
  matchedSubmissionTitle: string | null;
  matchedContestTitle: string | null;
  checks: SubmissionPrecheckItem[];
}

export const submissionService = {
  getSubmissions: () => mockRequest(getAllAvailableSubmissions()),
  getSubmissionById: (id: string) => {
    return mockRequest(findLocalSubmission(id));
  },

  /**
   * Danh sách bài dự thi phía quản lý (ORGANIZER/ADMIN) từ backend thật:
   * GET /api/submissions (kèm ?contestId= khi cần lọc 1 cuộc thi).
   * Nếu backend chưa bật profile tv3 (404/unmounted), tự lọc theo cuộc thi thuộc quyền
   * Organizer hiện tại: tài khoản mới chưa có cuộc thi/bài nộp sẽ trả về rỗng [].
   */
  getManagedSubmissions: async (contestId?: string): Promise<Submission[]> => {
    try {
      const query = contestId ? `?contestId=${encodeURIComponent(contestId)}` : "";
      const list = await request<BackendSubmissionResponse[]>(`/submissions${query}`);
      return list.map(mapBackendSubmission);
    } catch (err) {
      if (!isUnmountedSubmissionEndpoint(err)) throw err;
      const authUser = authService.getCurrentUser();
      if (!authUser) return [];
      const contests = await contestService.getContests().catch(() => []);
      const owned =
        authUser.role === "ADMIN"
          ? contests
          : contests.filter((contest) => {
              if (contest.createdById) return contest.createdById === authUser.id;
              return Boolean(
                contest.organizer &&
                  authUser.fullName &&
                  contest.organizer.trim().toLowerCase() === authUser.fullName.trim().toLowerCase(),
              );
            });
      // Nếu Organizer mới chưa tạo cuộc thi riêng, đối chiếu với danh sách cuộc thi chung trên hệ thống
      // để vẫn nhận thấy các bài thí sinh thực sự đã nộp (không bao gồm dữ liệu mẫu cố định).
      const targetContests = owned.length > 0 ? owned : contests;
      return collectScopedLocalSubmissions(targetContests, contestId);
    }
  },

  /**
   * Chi tiết 1 bài phía quản lý từ backend thật (GET /api/submissions/{id}).
   * Nếu backend không có bài này (bài chỉ tồn tại ở dữ liệu local phía frontend)
   * thì fallback về dữ liệu local như trước để trang chi tiết vẫn mở được.
   */
  getManagedSubmissionById: async (id: string): Promise<Submission | null> => {
    try {
      const response = await request<BackendSubmissionResponse>(`/submissions/${id}`);
      return mapBackendSubmission(response);
    } catch {
      return findLocalSubmission(id);
    }
  },

  /**
   * Duyệt/từ chối bài qua API thật: PATCH /api/submissions/{id}/status.
   * Backend chỉ nhận VERIFIED hoặc REJECTED cho bài đang ở trạng thái PENDING;
   * REJECTED bắt buộc kèm lý do (backend trả 400 nếu thiếu lý do).
   */
  reviewManagedSubmission: async (
    id: string,
    status: "VERIFIED" | "REJECTED",
    reason?: string,
  ): Promise<Submission> => {
    try {
      const response = await request<BackendSubmissionResponse>(`/submissions/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, reason: reason ?? null }),
      });
      return mapBackendSubmission(response);
    } catch (err) {
      if (!isUnmountedSubmissionEndpoint(err)) throw err;
      for (const key of getParticipantEntriesStorageKeys()) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed: StoredParticipantEntry[] = JSON.parse(raw);
          if (!Array.isArray(parsed)) continue;
          const index = parsed.findIndex((item) => item.id === id);
          if (index === -1) continue;
          const nextEntry: StoredParticipantEntry = {
            ...parsed[index],
            status: status === "VERIFIED" ? "Đã duyệt" : "Từ chối",
            rejectReason: status === "REJECTED" ? (reason ?? "") : null,
          };
          parsed[index] = nextEntry;
          localStorage.setItem(key, JSON.stringify(parsed));
          window.dispatchEvent(new Event("filmcontest:submissions-updated"));
          return mapStoredEntryToSubmission(nextEntry);
        } catch {
          // try next key
        }
      }
      throw err;
    }
  },

  /**
   * Đọc kết quả phân tích AI thật từ backend (GET /api/submissions/{id}/ai-analysis).
   * Backend trả 404 khi bài chưa từng được phân tích — trường hợp đó trả null
   * (chưa có dữ liệu) thay vì coi là lỗi hệ thống.
   */
  getAiAnalysis: async (id: string): Promise<AiAnalysisResult | null> => {
    if (id.startsWith("sub-")) return null;
    try {
      const result = await request<AiAnalysisResult>(`/submissions/${id}/ai-analysis`);
      return result.matchedSubmissionImageUrl
        ? { ...result, matchedSubmissionImageUrl: resolveSubmissionAssetUrl(result.matchedSubmissionImageUrl) }
        : result;
    } catch (err) {
      if (isUnmountedSubmissionEndpoint(err)) return null;
      throw err;
    }
  },

  /** Khởi tạo phân tích AI cho bài chưa có kết quả (POST — backend xếp hàng xử lý). */
  startAiAnalysis: (id: string) =>
    request<AiAnalysisResult>(`/submissions/${id}/ai-analysis`, { method: "POST" }),

  /** Chạy lại phân tích AI (retry khi lỗi hoặc muốn phân tích lại). Cùng endpoint POST. */
  retryAiAnalysis: (id: string) =>
    request<AiAnalysisResult>(`/submissions/${id}/ai-analysis`, { method: "POST" }),

  /** === API TV3 phía Thí sinh (Participant) === */
  getMySubmissionsRaw: () => request<BackendSubmissionResponse[]>("/submissions/mine"),

  getMySubmissions: async (): Promise<Submission[]> => {
    const list = await request<BackendSubmissionResponse[]>("/submissions/mine");
    return list.map(mapBackendSubmission);
  },

  createMySubmission: (formData: FormData) =>
    request<BackendSubmissionResponse>("/submissions", {
      method: "POST",
      body: formData,
    }),

  precheckSubmission: (formData: FormData) =>
    request<SubmissionPrecheckResult>("/submissions/precheck", {
      method: "POST",
      body: formData,
    }),

  updateMySubmission: (id: string, formData: FormData) =>
    request<BackendSubmissionResponse>(`/submissions/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: formData,
    }),

  deleteMySubmission: (id: string) =>
    request<void>(`/submissions/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  getVerificationHistory: (id: string) =>
    request<VerificationEventItem[]>(
      `/submissions/${encodeURIComponent(id)}/verification-history`,
    ),

  provideVerificationEvidence: (id: string, note: string, file: File) => {
    const formData = new FormData();
    formData.append("note", note);
    formData.append("file", file);
    return request<void>(`/submissions/${encodeURIComponent(id)}/evidence`, {
      method: "POST",
      body: formData,
    });
  },
};
