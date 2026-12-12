# Hướng dẫn dành cho Nhóm Phát triển (Developer)

## 1. Tổng quan
Tài liệu kỹ thuật tóm tắt ngăn xếp công nghệ, các luồng nghiệp vụ chính và quy chuẩn phát triển của hệ thống "Quản lý cuộc thi nhiếp ảnh phim tích hợp AI".

## 2. Kiến trúc & Công nghệ thực tế
- **Frontend Web (`src/frontend`):** React 19, TypeScript, Vite 7, Tailwind CSS 4 (`lucide-react`). Toàn bộ Trang chủ và 4 cổng vai trò chạy trong một SPA (`src/frontend/src/app/page.tsx`).
- **Backend API (`src/backend`):** Java 17, Spring Boot 3.3.4 (cổng `8081`, profile mặc định `demo,tv3`).
- **Database:** MySQL 8.0 (`film_photography_contest_management_db`, cổng `3308`, Hibernate `ddl-auto=update`) + phpMyAdmin (`8080`).
- **AI Module (`ai-module`):** Microservice Python/FastAPI (cổng `8000`, tùy chọn qua `AI_MODULE_BASE_URL`) dùng ONNX Runtime (`CommunityForensics-DeepfakeDet-ViT` & `CLIP`).
- **Media & Email:** Cloudinary (`cloudinary-http44`) với lưu trữ cục bộ `uploads/` dự phòng; Gmail SMTP (`smtp.gmail.com:587`) qua `spring-boot-starter-mail`.

## 3. Các luồng nghiệp vụ cốt lõi
1. **Kiểm tra AI & Nộp bài (`SubmissionPrecheckController` & `SubmissionController`):**
   - `SubmissionAiVerificationService` chạy đồng bộ 4 lớp (pHash Java, EXIF Forensics, Metadata Consistency, và Python `/analyze-file` tùy chọn) ngay lúc precheck và lúc `POST /api/submissions`.
   - Bài vi phạm bị chặn với HTTP `422`; bài sạch lỗi được lưu với trạng thái `VERIFIED` (`reviewedBy = "AI_AUTO"`).
2. **Phân công, Chấm điểm 1 vòng & Công bố (`AssignmentController`, `JudgeController`, `ResultController`):**
   - Phân công mặc định gắn vòng chuẩn `"Vòng chấm 1"`.
   - Giám khảo chấm ẩn danh thang `1–10` bước `0.5`.
   - `ResultService.publish()` tính xếp hạng, gán Top 4 (`FIRST`, `SECOND`, `THIRD`, `HONORABLE`) vào `contest_results` và gửi thông báo; `unpublish()` trả về `409 Conflict`.
3. **Tin tức Giám khảo (`ArticleController`) & Sự kiện SMTP (`EventController`):**
   - Bài viết Giám khảo xuất bản có `publishedAt = LocalDateTime.now()` và được query theo `publishedAt DESC, id DESC` (dùng `@EntityGraph(attributePaths = "contest")` + `@Transactional(readOnly = true)` vì `spring.jpa.open-in-view=false`).
   - Sự kiện sử dụng `EventEmailService` gửi mail xác nhận qua Gmail SMTP cấu hình động từ `system_settings`.

## 4. Bảo mật & Quy ước kỹ thuật
- **JWT & Refresh Token:** `Access Token` 7 ngày, `Refresh Token` 30 ngày qua `/api/auth/refresh-token`; `apiClient.ts` tự làm mới token khi nhận `401`/`403`. Frontend lưu phiên & token trong `sessionStorage` (không lưu vào `localStorage`), đóng tab/trình duyệt sẽ tự xóa token và yêu cầu đăng nhập lại.
- **Phân quyền:** Cấu hình tại `SecurityConfig.java` và `@PreAuthorize` trên Controller/Service.
- **Lớp xử lý lỗi:** Dùng `GlobalExceptionHandler` và `Tv3ExceptionHandler` (`@Order(-10)`).
