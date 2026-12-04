import { mockRequest } from "./mockClient";
import { request } from "./apiClient";
import { getAllUnifiedSubmissions } from "./contestSyncService";
import type { FilmMetadata, Submission } from "../types/submission";
import type { AiAnalysisResult } from "../types/aiAnalysis";

function getAllAvailableSubmissions(): Submission[] {
  return getAllUnifiedSubmissions();
}

/** Shape thật của SubmissionResponse phía backend (SubmissionController, profile tv3). */
interface BackendFilmMetadata {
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

type BackendSubmissionStatus = "PENDING" | "VERIFIED" | "REJECTED";

interface BackendSubmissionResponse {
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
function mapBackendSubmission(response: BackendSubmissionResponse): Submission {
  const reviewStatus =
    response.status === "VERIFIED" ? "APPROVED" : response.status === "REJECTED" ? "REJECTED" : "PENDING";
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
    imageUrl: response.imageUrls?.[0],
    imageUrls: response.imageUrls ?? [],
    thumbnailUrls: response.thumbnailUrls ?? [],
    category: response.category ?? undefined,
    description: response.description ?? undefined,
  };
}

function findLocalSubmission(id: string): Submission | null {
  const list = getAllAvailableSubmissions();
  return list.find((s) => s.id === id || s.code === id || s.title.toLowerCase() === id.toLowerCase()) ?? null;
}

export const submissionService = {
  getSubmissions: () => mockRequest(getAllAvailableSubmissions()),
  getSubmissionById: (id: string) => {
    return mockRequest(findLocalSubmission(id));
  },

  /**
   * Danh sách bài dự thi phía quản lý (ORGANIZER/ADMIN) từ backend thật:
   * GET /api/submissions (kèm ?contestId= khi cần lọc 1 cuộc thi).
   * Chỉ màn hình Organizer "Quản lý bài dự thi" dùng hàm này — các màn hình
   * còn lại (Archive, Participants, ContestDetail) vẫn dùng dữ liệu local ở trên.
   */
  getManagedSubmissions: async (contestId?: string): Promise<Submission[]> => {
    const query = contestId ? `?contestId=${encodeURIComponent(contestId)}` : "";
    const list = await request<BackendSubmissionResponse[]>(`/submissions${query}`);
    return list.map(mapBackendSubmission);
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
    const response = await request<BackendSubmissionResponse>(`/submissions/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, reason: reason ?? null }),
    });
    return mapBackendSubmission(response);
  },

  /**
   * Đọc kết quả phân tích AI thật từ backend (GET /api/submissions/{id}/ai-analysis).
   * Backend trả 404 khi bài chưa từng được phân tích — trường hợp đó trả null
   * (chưa có dữ liệu) thay vì coi là lỗi hệ thống.
   */
  getAiAnalysis: async (id: string): Promise<AiAnalysisResult | null> => {
    try {
      return await request<AiAnalysisResult>(`/submissions/${id}/ai-analysis`);
    } catch (err) {
      if (err instanceof Error && err.message.includes("404")) return null;
      throw err;
    }
  },

  /** Khởi tạo phân tích AI cho bài chưa có kết quả (POST — backend xếp hàng xử lý). */
  startAiAnalysis: (id: string) =>
    request<AiAnalysisResult>(`/submissions/${id}/ai-analysis`, { method: "POST" }),

  /** Chạy lại phân tích AI (retry khi lỗi hoặc muốn phân tích lại). Cùng endpoint POST. */
  retryAiAnalysis: (id: string) =>
    request<AiAnalysisResult>(`/submissions/${id}/ai-analysis`, { method: "POST" }),
};
