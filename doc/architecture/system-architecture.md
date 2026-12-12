# KIẾN TRÚC HỆ THỐNG (SYSTEM ARCHITECTURE)

## 1. Bối cảnh & Mục tiêu
Hệ thống là nền tảng web chuyên dụng cho việc tổ chức và quản lý các cuộc thi nhiếp ảnh phim. Nền tảng số hóa toàn bộ vòng đời cuộc thi: đăng ký tham gia, quản lý cuộn phim/khung hình, kiểm duyệt ảnh và metadata phim tự động, chấm điểm ẩn danh theo 1 vòng chuẩn, công bố Top 4 giải thưởng vào kho ảnh đạt giải, quản lý sự kiện gửi email xác nhận và xuất bản bài viết chuyên môn từ Hội đồng giám khảo.

## 2. Kiến trúc tổng thể
Hệ thống triển khai theo kiến trúc client–server tách biệt, kết nối cơ sở dữ liệu quan hệ MySQL và dịch vụ AI tùy chọn qua REST/HTTP:

### 2.1. Ứng dụng Web Client (`src/frontend`)
- **Công nghệ:** React 19, TypeScript, Vite 7, Tailwind CSS 4 (`lucide-react`).
- **Mô hình SPA đa cổng (`src/frontend/src/app/page.tsx`):**
  - **Cổng công khai (Home):** Trang chủ, Khám phá cuộc thi, Bảng xếp hạng, Kho ảnh đạt giải, Sự kiện & Workshop, Tin tức & Bài viết tâm điểm, Trang thông tin (Giới thiệu, Hướng dẫn, Điều khoản, Chính sách bảo mật, Liên hệ), Tìm kiếm toàn cục, Đăng nhập/Đăng ký.
  - **Cổng Thí sinh (`PARTICIPANT`):** Tổng quan, Cuộc thi, Đăng ký của tôi, Nộp ảnh dự thi (Precheck AI), Cuộn phim & Khung hình, Bài dự thi của tôi, Kết quả, Tin nhắn, Hồ sơ.
  - **Cổng Ban tổ chức (`ORGANIZER`):** Tổng quan, Quản lý cuộc thi, Quản lý thí sinh (duyệt đơn), Quản lý bài dự thi (chỉ xem), Quản lý giám khảo, Phân công giám khảo, Kho dữ liệu, Báo cáo, Chấm điểm & Công bố, Tin nhắn, Hồ sơ.
  - **Cổng Giám khảo (`JUDGE`):** Tổng quan, Khám phá cuộc thi, Cuộc thi của tôi, Bài dự thi được phân công, Đánh giá, Kết quả, Kho dữ liệu, Viết bài (Tin tức), Tin nhắn, Hồ sơ.
  - **Cổng Quản trị viên (`ADMIN`):** Tổng quan & AI Insights, Quản lý người dùng, Quản lý cuộc thi (chỉ xem), Bài dự thi (chỉ xem), Quản lý sự kiện, Kho dữ liệu, Cấu hình AI, Cài đặt hệ thống & CMS, Nhật ký log & Thông báo, Hồ sơ.
- **Điều hướng & Giao diện:** Light mode nhất quán (`#F8FAFC` / `#0B356B` / `#2563EB`), header cố định (`sticky top-0`), hỗ trợ lịch sử trình duyệt (`pushState`/`popstate`) với nút quay lại, và phân trang chuẩn 15 mục/trang (`DEFAULT_PAGE_SIZE = 15`).

### 2.2. Dịch vụ Backend (`src/backend`)
- **Core API:** Java 17 + Spring Boot 3.3.4, chạy tại cổng `8081` với profile mặc định `demo,tv3` (`application.properties`).
- **Cơ sở dữ liệu:** MySQL 8.0 (`film_photography_contest_management_db`, cổng `3308`) quản lý schema qua JPA/Hibernate (`ddl-auto=update`) và các bản vá SQL trong `src/database/patches/`.
- **Email SMTP:** `spring-boot-starter-mail` kết nối Gmail SMTP (`smtp.gmail.com:587`) với email gửi mặc định `ptthong.www@gmail.com` và cấu hình động từ `system_settings`.

### 2.3. Kiểm duyệt AI tích hợp & Module AI Python (`ai-module`)
- **Kiểm duyệt nội tuyến trong Backend Java (`SubmissionAiVerificationService`):**
  - Phát hiện ảnh trùng lặp bằng Perceptual Hashing DCT (`PerceptualDuplicateService`, ngưỡng mặc định 90%).
  - Kiểm tra dấu vết ảnh số / công cụ AI qua EXIF (`ImageForensicsService`).
  - Đối chiếu tính nhất quán 10 trường metadata phim và cuộn phim (`MetadataConsistencyService`).
- **Microservice Python/FastAPI (`ai-module`, cổng `8000`, tùy chọn qua `AI_MODULE_BASE_URL`):**
  - Phát hiện ảnh AI/deepfake bằng mô hình ONNX `buildborderless/CommunityForensics-DeepfakeDet-ViT` (ngưỡng mặc định 70%).
  - Gợi ý thẻ phân loại zero-shot bằng `openai/clip-vit-base-patch32`.

### 2.4. Lưu trữ ảnh & Hạ tầng
- **Lưu trữ đám mây:** Cloudinary (`cloudinary-http44`, cấu hình qua `tv3.cloudinary.*`).
- **Lưu trữ dự phòng cục bộ:** Thư mục `uploads/` trên máy chủ backend (`uploads/tv3-assets`, `uploads/contest-banners`, `uploads/article-covers`, `uploads/submissions`) khi không cấu hình Cloudinary.
- **Docker Compose (`docker-compose.yml`):** Chạy `mysql` (`3308:3306`), `phpmyadmin` (`8080:80`), và `ai-module` (`8000:8000`).

## 3. Bảo mật & Phân quyền
- Xác thực JWT (`Access Token` hạn mặc định 7 ngày, `Refresh Token` hạn 30 ngày qua `/api/auth/refresh-token`), hỗ trợ đổi mật khẩu bắt buộc lần đầu (`ForceChangePasswordModal`) cho tài khoản Ban tổ chức/Giám khảo do Admin cấp.
- **Phiên đăng nhập phía Frontend (`sessionStorage`):** Token và thông tin phiên chỉ lưu tạm trong `sessionStorage` của tab đang mở (không lưu lâu dài vào `localStorage`); khi tắt tab hoặc đóng trình duyệt, phiên đăng nhập tự xóa và lần mở lại sẽ yêu cầu đăng nhập lại.
- Phân quyền ở `SecurityConfig` và `@PreAuthorize`:
  - `/api/admin/**` chỉ cho `ADMIN`.
  - `/api/organizer/**` cho `ADMIN`, `ORGANIZER`.
  - `/api/judge/**` cho `ADMIN`, `JUDGE` (`JudgeController` giới hạn `JUDGE`).
  - `/api/participant/**` cho `ADMIN`, `PARTICIPANT`.
  - Các endpoint công khai (`GET` cuộc thi, giải thưởng, sự kiện, bài viết, danh mục, bảng xếp hạng, cấu hình hệ thống/AI, `POST /api/events/*/register`, `/api/auth/**`) được mở để phục vụ Trang chủ và đăng ký công khai.
