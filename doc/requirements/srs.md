# TÀI LIỆU ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS - Software Requirements Specification)

## 1. Mục đích
Tài liệu này đặc tả các yêu cầu kỹ thuật và phi chức năng cho "Nền tảng quản lý cuộc thi nhiếp ảnh phim tích hợp AI", số hóa toàn bộ quy trình tổ chức cuộc thi, quản lý cuộn phim/metadata analog, kiểm duyệt AI tự động, chấm điểm 1 vòng ẩn danh, công bố Top 4 vào Kho lưu trữ và xuất bản nội dung cộng đồng (Tin tức giám khảo, Sự kiện & Workshop).

## 2. Yêu cầu phi chức năng (Non-Functional Requirements)
- **Bảo mật & Phiên đăng nhập:** Xác thực bằng JWT (`Access Token` mặc định 7 ngày, `Refresh Token` 30 ngày qua `/api/auth/refresh-token`), tự động làm mới token phía client khi gặp `401`/`403`. Token và phiên người dùng ở Frontend chỉ lưu trong `sessionStorage` (không lưu lâu dài ở `localStorage`), nên khi người dùng tắt tab/trình duyệt sẽ phải đăng nhập lại ở lần truy cập sau. Tài khoản Ban tổ chức/Giám khảo do Admin cấp phải đổi mật khẩu lần đầu qua `ForceChangePasswordModal`. Phân quyền qua `SecurityConfig` và `@PreAuthorize` cho `/api/admin/**`, `/api/organizer/**`, `/api/judge/**`, `/api/participant/**`, đồng thời mở công khai các endpoint `GET` phục vụ Trang chủ, tra cứu sự kiện/bài viết và đăng ký sự kiện.
- **Lưu trữ dữ liệu & Hình ảnh:** Hỗ trợ upload ảnh scan tối đa `20 MB` (`max-request-size=42MB`) và ảnh bìa cuộc thi/bài viết tối đa `5 MB` lên Cloudinary hoặc lưu trữ cục bộ (`uploads/`) dự phòng.
- **Kiểm duyệt AI đồng bộ:** Lớp kiểm duyệt 4 bước (`SubmissionAiVerificationService`) chạy đồng bộ lúc kiểm tra trước nộp (`/api/submissions/precheck`) và nộp bài (`POST /api/submissions`); timeout kết nối module AI Python cấu hình riêng (`health-read-timeout-ms=3000`, `read-timeout-ms=10000`) để không làm treo hệ thống.
- **Hiệu năng & Trải nghiệm giao diện:** Phân trang thống nhất `15 mục/trang` (`DEFAULT_PAGE_SIZE = 15`), header cố định (`sticky top-0`), điều hướng lịch sử trình duyệt đa cổng (`pushState`/`popstate`) và cập nhật thông báo theo chu kỳ/sự kiện đồng bộ.

## 3. Tech Stack (Công nghệ thực tế đang triển khai)
- **Web SPA Frontend:** React 19, TypeScript, Vite 7, Tailwind CSS 4 (`src/frontend`). *(Không dùng Next.js hay Flutter mobile app)*.
- **Backend API:** Java 17, Spring Boot 3.3.4 (`src/backend`, cổng `8081`, profile mặc định `demo,tv3`).
- **Database:** MySQL 8.0 (`film_photography_contest_management_db`, cổng `3308`, Hibernate `ddl-auto=update`) + phpMyAdmin (`8080`).
- **AI Integration:** Kiểm duyệt pHash/EXIF/Metadata trong Java + Microservice Python/FastAPI (`ai-module`, cổng `8000`, tùy chọn) chạy ONNX `CommunityForensics-DeepfakeDet-ViT` và `openai/clip-vit-base-patch32`.
- **Media & Email:** Cloudinary (`cloudinary-http44`) / lưu trữ đĩa cục bộ `uploads/`, và Gmail SMTP (`smtp.gmail.com:587` qua `spring-boot-starter-mail`).
