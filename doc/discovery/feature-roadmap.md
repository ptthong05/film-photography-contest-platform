# LỘ TRÌNH PHÁT TRIỂN TÍNH NĂNG (FEATURE ROADMAP)

Tài liệu ghi nhận lộ trình các giai đoạn đã triển khai và hoàn thiện trên Nền tảng quản lý cuộc thi nhiếp ảnh phim:

## Giai đoạn 1: Core Platform & Web SPA đa vai trò
- Thiết lập cơ sở dữ liệu **MySQL 8.0** + Hibernate schema (`docker-compose.yml`, `src/database/patches/`).
- Xây dựng xác thực **JWT + Refresh Token** (`/api/auth/refresh-token`), đổi mật khẩu bắt buộc lần đầu cho BTC/Giám khảo, và phân tách 4 cổng Web (`Admin`, `Organizer`, `Judge`, `Participant`) cùng Trang chủ công khai trên React 19 + Vite + Tailwind CSS 4.
- Hoàn thiện quản lý cuộc thi (tạo mới, nhân bản, upload ảnh bìa), duyệt đơn đăng ký thí sinh (duyệt lẻ & duyệt tất cả), và quản lý cuộn phim/khung hình (`FilmRollTab`).

## Giai đoạn 2: Chấm thi ẩn danh 1 vòng & Công bố kết quả Top 4
- Xây dựng hệ thống phân công giám khảo theo vòng chuẩn `"Vòng chấm 1"`.
- Giao diện chấm điểm ẩn danh cho Giám khảo (`1–10` điểm, bước `0.5`) kèm thông tin kỹ thuật ảnh phim hiển thị trực tiếp.
- Luồng công bố kết quả chính thức từ BTC: tự động lưu Top 4 (`FIRST`, `SECOND`, `THIRD`, `HONORABLE`) vào Kho dữ liệu (`contest_results`), hiển thị chúc mừng trên cổng Thí sinh và khóa chức năng rút lại công bố.

## Giai đoạn 3: Kiểm duyệt AI đồng bộ 4 lớp (Java + Python FastAPI)
- Triển khai kiểm tra trước khi nộp (`/api/submissions/precheck`) và khóa chặn lúc nộp bài (`POST /api/submissions`) với 3 lớp kiểm tra Java: pHash DCT trùng lặp (`PerceptualDuplicateService`), EXIF Forensics (`ImageForensicsService`), nhất quán metadata phim (`MetadataConsistencyService`).
- Tích hợp tùy chọn Microservice Python FastAPI (`ai-module`, cổng `8000`) với mô hình `CommunityForensics-DeepfakeDet-ViT` (phát hiện ảnh AI) và `openai/clip-vit-base-patch32` (gán nhãn tự động).
- Bài sạch lỗi tự động duyệt (`VERIFIED`, `AI_AUTO`); bài vi phạm bị chặn ngay trước khi gửi, loại bỏ bước duyệt tay cờ AI ở BTC.

## Giai đoạn 4: Cộng đồng, Sự kiện SMTP, Tin tức Giám khảo & Quản trị CMS
- Hoàn thiện **Kho ảnh đạt giải**, **Bảng xếp hạng Top 1–4**, tìm kiếm toàn cục và phân trang 15 mục/trang trên mọi cổng.
- Tích hợp **Viết bài Giám khảo** (`JudgeArticlesView`): hỗ trợ upload ảnh bìa, tự động đưa bài mới nhất làm **Bài viết tâm điểm** trên mục Tin tức Trang chủ.
- Hoàn thiện **Quản lý Sự kiện & Gmail SMTP** (`EventController`, `EventEmailService`), **Cấu hình hệ thống & CMS Trang chủ** (`SystemConfigController`), nhật ký log và thông báo đẩy điều hướng nhanh giữa các cổng.
