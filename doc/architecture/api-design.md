# THIẾT KẾ API (API DESIGN)

## 1. Tổng quan
Backend cung cấp hệ thống REST API trên Spring Boot 3 (`http://localhost:8081/api`), xác thực bằng JWT Bearer Token (`Access Token` 7 ngày, `Refresh Token` 30 ngày; Frontend chỉ lưu tạm trong `sessionStorage` theo phiên tab và tự xóa khi đóng web) và kiểm soát truy cập theo vai trò (`ADMIN`, `ORGANIZER`, `JUDGE`, `PARTICIPANT`) thông qua `SecurityConfig` và `@PreAuthorize`.

## 2. Xác thực & Hồ sơ (Auth — `AuthController`)
- `POST /api/auth/login`: Đăng nhập bằng email hoặc số điện thoại (`identifier`), trả về `accessToken`, `refreshToken` và thông tin người dùng (bao gồm cờ `mustChangePassword`).
- `POST /api/auth/register`: Đăng ký tài khoản `PARTICIPANT` mới.
- `POST /api/auth/refresh-token`: Cấp lại `accessToken` khi token hiện tại hết hạn (Frontend `apiClient.ts` tự gọi khi gặp `401`/`403`).
- `POST /api/auth/change-password`: Đổi mật khẩu (xóa cờ `mustChangePassword` cho lần đăng nhập đầu tiên).
- `POST /api/auth/update-profile`: Cập nhật thông tin cơ bản tài khoản đang đăng nhập.
- `POST /api/auth/forgot-password`: Gửi mã xác nhận 6 chữ số (kèm link đặt lại mật khẩu) qua Gmail SMTP tới email tài khoản đã đăng ký.
- `POST /api/auth/reset-password`: Xác nhận mã khôi phục, kiểm tra mật khẩu mới + nhập lại mật khẩu mới và cập nhật mật khẩu mã hóa BCrypt trực tiếp vào CSDL.

## 3. Cuộc thi, Đăng ký & Tiêu chí
- `ContestController` (`/api/contests`):
  - `GET /api/contests`: Danh sách cuộc thi (lọc theo `status`, `categoryId`, `keyword`; sắp xếp mới nhất lên đầu).
  - `GET /api/contests/{id}`: Chi tiết cuộc thi.
  - `POST /api/contests`, `PUT /api/contests/{id}`, `DELETE /api/contests/{id}`: Tạo/cập nhật/xoá cuộc thi (BTC / Admin).
  - `POST /api/contests/banner`, `GET /api/contests/banner/{fileName}`: Tải lên và phục vụ ảnh bìa cuộc thi (`PNG`/`JPG`/`WebP`, tối đa 5 MB).
- `ContestRegistrationController` (`/api/registrations`): Đăng ký dự thi, hủy đăng ký (`PENDING`), danh sách đơn của tôi, danh sách đơn theo cuộc thi, duyệt/từ chối hoặc duyệt hàng loạt cho Ban tổ chức.
- `JudgingCriterionController` (`/api/contests/{contestId}/criteria`), `RoundController` (`/api/rounds`), `CategoryController` (`/api/categories`), `MasterDataController` (`/api/master-data`).
- `OrganizerStatsController`: `GET /api/organizer/stats`.

## 4. Cuộn phim, Nộp bài & Kiểm duyệt AI
- `FilmRollController` (`/api/film-rolls`), `FrameController` (`/api/film-rolls/{rollId}/frames`), `FrameScanController` (`/api/film-rolls/{rollId}/frames/{frameId}/scan`): Quản lý cuộn phim và ảnh scan từng frame của thí sinh.
- `SubmissionPrecheckController`: `POST /api/submissions/precheck` — chạy kiểm tra 4 lớp (pHash trùng lặp, EXIF forensics, nhất quán 10 trường metadata phim, Deepfake ViT & CLIP tags) trước khi thí sinh bấm nộp.
- `SubmissionController` (`/api/submissions`, profile `tv3`):
  - `POST /api/submissions`: Nộp bài dự thi (`multipart/form-data` gồm `file`, `negativeFile` tùy chọn, `contestId`, `title`, `category`, `filmBrand`, `filmStock`, `iso`, `camera`, `lens`, `format`, `frameNumber`, `shootingLocation`, `developingLab`, `scanningSpecs`, `description`, `frameId`, `shootingDate`). Bài đạt kiểm duyệt được gán `VERIFIED` (`reviewedBy = "AI_AUTO"`); bài vi phạm bị chặn với HTTP `422`.
  - `GET /api/submissions/mine`, `GET /api/submissions`, `GET /api/submissions/{id}`, `PUT /api/submissions/{id}`, `DELETE /api/submissions/{id}`, `GET / POST /api/submissions/{id}/ai-analysis`.
- `SubmissionAssetController` & `LocalSubmissionAssetController`: Upload/tải file ảnh và âm bản chứng thực (`/api/submissions/{id}/assets/{kind}`, `/api/submissions/local-assets/{key}`).
- `VerificationController`: API lịch sử xác minh và yêu cầu bổ sung bằng chứng (`/api/submissions/{id}/evidence-requests`, `/evidence`, `/verification-history`).

## 5. Phân công, Chấm điểm & Công bố Giải thưởng
- `AssignmentController` (`/api/assignments`): Phân công giám khảo (`ALL_JUDGE_ALL`, `EQUAL`, `SPECIALTY`) — mặc định gắn vào vòng chuẩn `"Vòng chấm 1"`.
- `JudgeController` (`/api/judge/me`):
  - `GET /contests`, `GET /submissions`, `GET /submissions/{submissionId}` (ẩn danh hoàn toàn thông tin tác giả).
  - `GET / PUT /api/judge/me/submissions/{submissionId}/evaluation`: Lưu nháp hoặc gửi phiếu chấm chính thức (`1–10` điểm, bước `0.5`).
  - `GET /evaluations`, `GET /submissions/{submissionId}/evaluation-history`.
  - `GET / PUT /profile`, `GET / PATCH /notifications`.
- `ResultController` (`/api/contests/{contestId}`):
  - `GET /scoring`: Bảng tổng hợp điểm chấm theo cuộc thi (Organizer / Admin).
  - `GET /results`: Kết quả đã công bố công khai.
  - `POST /results`: Công bố điểm chính thức (mặc định gán Top 4: `FIRST`, `SECOND`, `THIRD`, `HONORABLE`) và đồng bộ kho lưu trữ.
  - `DELETE /results`: Bị vô hiệu hóa nghiệp vụ — trả `409 Conflict` (`Kết quả đã công bố chính thức, không thể rút lại công bố`).
- `AwardArchiveController` (`GET /api/results/awards`), `DigitalArchiveController` (`/api/archives`), `LeaderboardController` (`GET /api/leaderboard`).

## 6. Tin tức Giám khảo, Sự kiện, Quản trị & CMS
- `ArticleController` (`/api/articles`):
  - `GET /api/articles`: Lấy bài viết đã xuất bản mới nhất lên đầu (`publishedAt DESC, id DESC`).
  - `GET /api/articles/mine`, `GET /api/articles/author/{authorId}`, `GET /api/articles/{id}`.
  - `POST /api/articles/cover`, `GET /api/articles/cover/{fileName}`: Tải lên và phục vụ ảnh bìa bài viết (`JUDGE`, `ADMIN`).
  - `POST /api/articles`, `PUT /api/articles/{id}`, `PATCH /api/articles/{id}/publish`, `DELETE /api/articles/{id}` (`JUDGE`, `ADMIN`).
- `EventController`: `GET /api/events/**`, `POST /api/events/{id}/register` (gửi email xác nhận qua Gmail SMTP), và CRUD sự kiện + cấu hình email gửi tại `/api/admin/events/**`.
- `SystemConfigController`: `GET /api/system-config` (thông tin thương hiệu, email hỗ trợ, nội dung Trang Giới thiệu / Điều khoản / Bảo mật / Liên hệ / Hướng dẫn), `PUT /api/admin/system-config`.
- `AiConfigController`: `GET /api/ai-config`, `PUT /api/admin/ai-config`.
- `AdminOperationsController` (`/api/admin/stats`, `ai-stats`, `ai-status`, `ai-status/connect`, `ai-status/disconnect`, `ai-analytics`, `settings`, `system-status`, `accounts`, `logs`, `notifications/**`, `users/{userId}/status`) và `AdminNotificationController` (`/api/admin/messages`).
- `NotificationController` (`/api/notifications/mine`), `PortfolioController` (`/api/portfolios/**`, `/api/portfolios/public/{id}`), `UserController` (`/api/users/**`).
