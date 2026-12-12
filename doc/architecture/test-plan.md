# KẾ HOẠCH KIỂM THỬ (TEST PLAN)

## 1. Giới thiệu
Tài liệu này định nghĩa chiến lược kiểm thử cho Nền tảng quản lý cuộc thi nhiếp ảnh phim tích hợp AI. Mục tiêu là đảm bảo tính ổn định, độ chính xác của luồng kiểm duyệt 4 lớp, phân quyền giữa 4 vai trò trên Web SPA, chấm điểm ẩn danh và tính toàn vẹn của kết quả công bố Top 4.

## 2. Phạm vi kiểm thử
Phạm vi bao phủ **Ứng dụng Web React/Vite** (`src/frontend`), **Backend API Spring Boot** (`src/backend`), **CSDL MySQL 8.0**, và **Module AI Python/FastAPI** (`ai-module`, khi được kết nối).

## 3. Phân loại kiểm thử

### 3.1. Kiểm thử chức năng (Functional Testing - Các luồng chính)
1. **Quản lý cuộc thi & Duyệt đăng ký (Organizer)**:
   - Xác minh BTC tạo/nhân bản cuộc thi với ảnh bìa (URL hoặc upload file), mốc thời gian mặc định từ ngày tạo và tiêu chí chấm điểm.
   - Thí sinh đăng ký cuộc thi (`PENDING`) -> BTC duyệt (`APPROVED`) hoặc duyệt tất cả -> Thí sinh mới thấy cuộc thi ở mục **Nộp ảnh dự thi**.
2. **Kiểm tra AI & Nộp bài (Participant)**:
   - Kiểm tra `POST /api/submissions/precheck` phát hiện và chặn ảnh trùng lặp (`PerceptualDuplicateService`), ảnh sai dấu vết EXIF số/AI (`ImageForensicsService`), thiếu/sai metadata phim (`MetadataConsistencyService`), hoặc vượt ngưỡng deepfake ViT (`>= 70%`) khi bật module AI; nút nộp phải bị ẩn khi chưa đạt.
   - Khi đạt tất cả kiểm tra, `POST /api/submissions` tạo bài với trạng thái `VERIFIED` (`reviewedBy = "AI_AUTO"`); nếu cố gửi bài vi phạm qua API phải trả HTTP `422`.
3. **Phân công & Chấm điểm 1 vòng ẩn danh (Organizer & Judge)**:
   - Giám khảo chỉ thấy các bài được phân công, thông tin tác giả bị ẩn (`authorName = null`), thang điểm `1–10` bước `0.5` cho 1 vòng chấm duy nhất.
   - Sau khi gửi phiếu chính thức, điểm trung bình đồng bộ ngay sang bảng **Chấm điểm & Công bố** của BTC.
4. **Công bố điểm, Kho lưu trữ & Không cho rút công bố**:
   - BTC xác nhận công bố điểm -> hệ thống xếp hạng và lưu **Top 4** (`FIRST`, `SECOND`, `THIRD`, `HONORABLE`) vào `contest_results` / Kho dữ liệu; hiển thị chúc mừng ở giao diện Thí sinh và đồng bộ lên Kho ảnh đạt giải & Bảng xếp hạng Trang chủ.
   - Sau khi đã công bố, giao diện BTC hiển thị trạng thái **Đã công bố**, không còn nút rút công bố và API `DELETE /api/contests/{id}/results` trả về `409 Conflict`.
5. **Bài viết Giám khảo & Sự kiện SMTP & CMS Admin**:
   - Giám khảo đăng bài mới (kèm ảnh bìa upload) -> bài xuất hiện ở vị trí **Bài viết tâm điểm** mục Tin tức Trang chủ; bài mới tiếp theo đẩy bài trước xuống danh sách bên dưới.
   - Khách đăng ký sự kiện -> kiểm tra trùng email/SĐT, gửi thư xác nhận qua Gmail SMTP (`EventEmailService`).
   - Admin sửa cấu hình thương hiệu hoặc nội dung Điều khoản/Bảo mật/Liên hệ -> thay đổi áp dụng đồng bộ trên Trang chủ và các cổng.

### 3.2. Kiểm thử phi chức năng & Tự động hóa
1. **Unit & Integration Tests (Backend `mvn test`)**: Kiểm thử service & controller (`ArticleServiceTest`, `SubmissionServiceTest`, `PerceptualDuplicateServiceTest`, `JudgeProfileServiceTest`, `LeaderboardServiceTest`, `PortalNotificationSyncServiceTest`, `AuthenticationBoundaryTest`, `JpaContestAccessTest`, `AdminAiStatusServiceTest`, ...).
2. **Build & Lint (Frontend)**: `npm run build` (`tsc -b && vite build`) và `npm run lint` (`eslint .`).
3. **Bảo mật & Phiên đăng nhập**: Kiểm thử JWT (`Access Token` 7 ngày, `Refresh Token` 30 ngày qua `/api/auth/refresh-token`), phiên đăng nhập chỉ giữ trong `sessionStorage` (đóng tab/web là mất token và yêu cầu đăng nhập lại), ép đổi mật khẩu lần đầu cho tài khoản BTC/Giám khảo, Admin không thể tạo tài khoản Thí sinh, và phân quyền `/api/admin/**`, `/api/organizer/**`, `/api/judge/**`, `/api/participant/**`.
4. **Lưu trữ ảnh**: Xác thực upload ảnh scan (tối đa 20 MB) và ảnh bìa (tối đa 5 MB) lên Cloudinary hoặc thư mục `uploads/` cục bộ.
