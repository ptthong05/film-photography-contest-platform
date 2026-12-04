export type SubmissionStatus = "VALID" | "PENDING";

export interface FilmMetadata {
  filmStock: string;
  iso: string;
  camera: string;
  cameraBody?: string;
  lens: string;
  format: string;
  filmFormat?: string;
  rollCode: string;
  frame: string;
  frameNumber?: string;
  location: string;
  shootingLocation?: string;
  lab: string;
  developingLab?: string;
  scan: string;
  scanSpec?: string;
  negative: string;
}

export interface Submission {
  id: string;
  code: string;
  title: string;
  authorName: string;
  contestId?: string;
  contestName: string;
  contestTitle?: string;
  submittedAt: string;
  createdAt?: string;
  status: SubmissionStatus;
  reviewStatus?: "APPROVED" | "REJECTED" | "PENDING";
  rejectionReason?: string | null;
  metadata: FilmMetadata;
  imageUrl?: string;
  imageUrls?: string[];
  thumbnailUrls?: string[];
  category?: string;
  description?: string;
  // Kết quả phân tích AI không nằm trong type này nữa: lấy riêng từ backend
  // qua submissionService.getAiAnalysis (xem types/aiAnalysis.ts).
}
