# THIẾT KẾ CƠ SỞ DỮ LIỆU (DATABASE DESIGN)

## 1. Tổng quan
Hệ thống sử dụng **MySQL 8.0** (`film_photography_contest_management_db`, cổng `3308`), ánh xạ qua Spring Data JPA / Hibernate (`ddl-auto=update`) kết hợp các script SQL bổ sung (`src/database/patches/*.sql`, `init-data.sql`; `pom.xml` có khai báo `flyway-core`/`flyway-mysql` nhưng chưa có thư mục `db/migration`). Dữ liệu được chuẩn hóa thành 22 thực thể chính và các bảng liên kết phụ.

## 2. Nhóm bảng Người dùng, Phiên & Hồ sơ
- `users`: `id` (UUID `varchar(36)` PK), `name`, `email` (unique), `phone` (unique), `password` (BCrypt), `role` (`ADMIN`, `ORGANIZER`, `JUDGE`, `PARTICIPANT`), `status` (`ACTIVE`/`LOCKED`), `must_change_password`.
- `refresh_tokens`: Lưu trữ `token`, `user_id`, `expires_at` phục vụ gia hạn JWT.
- `password_reset_tokens`: Lưu trữ mã khôi phục mật khẩu 6 chữ số (`user_id`, `email`, `code`, `expires_at`, `used`, `created_at`).
- `judge_profiles`: Thông tin mở rộng cho giám khảo (`user_id`, `specialty`, `bio`, `avatar_url`).

## 3. Nhóm bảng Cuộc thi, Đăng ký & Phân công
- `categories`: Danh mục cuộc thi (`id`, `name`, `description`, `created_at`).
- `contests`: `id`, `title`, `description`, `banner_url`, `organizer`, `category_id` (FK -> `categories`), `start_date`, `end_date`, `registration_deadline`, `judging_end_date`, `results_date`, `rules`, `criteria_json`, `prizes_json`, `tags`, `max_photos_per_person`, `judge_ids_json`, `status` (`UPCOMING`, `ACTIVE`, `ENDED`), `created_at`.
- `contest_registrations`: Đơn đăng ký tham gia cuộc thi (`id`, `user_id`, `contest_id`, `note`, `status`: `PENDING`/`APPROVED`/`REJECTED`, `registered_at`, `reviewed_at`).
- `rounds`: Vòng chấm của cuộc thi (luồng UI hiện hành dùng 1 vòng chuẩn `"Vòng chấm 1"` với `round_order = 1`).
- `judging_criteria`: Tiêu chí chấm điểm chi tiết gắn theo cuộc thi (`name`, `weight`, `max_score`).
- `judge_assignments` & `judge_assignment_submissions`: Phân công giám khảo theo cuộc thi/vòng chấm (`ALL_JUDGE_ALL`, `EQUAL`, `SPECIALTY`).

## 4. Nhóm bảng Cuộn phim, Bài dự thi & Kiểm duyệt AI
- `film_rolls` & `frames`: Quản lý cuộn phim vật lý (`participant_id`, `name`, `brand`, `iso`, `format`, `camera_body`, `total_frames`) và từng khung hình (`frame_number`, ảnh scan).
- `film_master_data`: Danh mục chuẩn cho loại phim, hãng phim, máy ảnh, lab tráng rửa.
- `submissions`: `id`, `contest_id`, `participant_id`, `frame_id` (unique FK -> `frames`), `title`, `description`, `category`, `image_url`, `image_public_id`, `negative_url`, `negative_public_id`, `contact_sheet_public_id`, `status` (`PENDING`, `VERIFIED`, `REJECTED`), `evidence_state`, `rejection_reason`, `reviewed_by` (đặt `"AI_AUTO"` khi qua kiểm duyệt tự động), `reviewed_at`, `created_at`, `updated_at`.
- `film_metadata`: Bảng phụ (`@SecondaryTable`) lưu thông số kỹ thuật phim (`film_brand`, `film_stock`, `iso`, `camera`, `lens`, `film_format`, `frame_number`, `shooting_location`, `shooting_date`, `developing_lab`, `scan_spec`).
- `ai_analysis_results`: Kết quả phân tích AI (`submission_id`, `contest_id`, `model_name`, `model_version`, `ai_model_name`, `ai_model_version`, `tag_model_name`, `tag_model_version`, `perceptual_hash`, `similarity_score`, `matched_submission_id`, `duplicate_flag`, `ai_generated_flag`, `ai_detection_score`, `suggested_tags_json`, `flag_reasons_json`, `status`, `error_message`, `checked_at`).
- `verification_events`: Lịch sử yêu cầu và bổ sung bằng chứng âm bản/thông số.

## 5. Nhóm bảng Chấm điểm, Kết quả & Lưu trữ
- `evaluations` & `evaluation_scores`: Phiếu chấm của giám khảo (`contest_id`, `submission_id`, `round_id`, `judge_id`, `total_score`, `comment`, `private_note`, `recommend_next_round`, `status`: `DRAFT`/`FINALIZED`, `finalized_at`, cùng điểm từng tiêu chí ở `evaluation_scores`).
- `contest_results`: Kết quả công bố chính thức (`contest_id`, `submission_id`, `ranking`, `average_score`, `prize_rank`: `FIRST`/`SECOND`/`THIRD`/`HONORABLE`, `published_by`, `published_at`) — là nguồn dữ liệu chính cho kho ảnh đạt giải `/api/results/awards` và bảng xếp hạng Trang chủ.
- `digital_archives`: Kho lưu trữ số bổ sung (`id`, `title`, `description`, `award_name`, `archive_year`, `author_id`, `contest_id`, `image_url`).
- `portfolios` & `portfolio_frames`: Bộ sưu tập trưng bày công khai theo đường dẫn `?portfolio=<id>`.

## 6. Nhóm bảng Tin tức, Sự kiện, Thông báo & Cấu hình Hệ thống
- `articles`: Bài viết chuyên môn do Giám khảo viết (`id`, `title`, `summary`, `content`, `cover_image`, `category`, `read_time`, `tags`, `author_id`, `author_user_id`, `author_name`, `author_avatar`, `contest_id`, `status`: `DRAFT`/`PUBLISHED`, `published_at`, `created_at`, `updated_at`).
- `events` (`ContestEvent`) & `event_registrations`: Quản lý Sự kiện & Workshop (`Workshop`, `Photowalk`, `Triển lãm`, `Gala trao giải`), lịch trình chi tiết và danh sách đăng ký kiểm tra trùng email/SĐT.
- `notifications`: Thông báo đẩy cho từng vai trò & thông báo broadcast từ Admin (`recipient_user_id`, `target_role`, `is_read`, `link_view`, `created_at`).
- `activity_logs`: Nhật ký thao tác hệ thống hiển thị tại Admin Logs.
- `system_settings`: Lưu cấu hình hệ thống dạng key–value (thương hiệu, logo, email hỗ trợ, nội dung CMS trang Giới thiệu/Điều khoản/Bảo mật/Liên hệ/Hướng dẫn, ngưỡng AI, cấu hình Gmail SMTP & App Password).
