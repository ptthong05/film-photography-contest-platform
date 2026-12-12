# CÁC CA SỬ DỤNG (USE CASES)

## 1. Nhóm Use Case: Quản trị hệ thống (Administrator)
- **UC-A1:** Quản lý tài khoản nhân sự — Tạo tài khoản cho `ADMIN`, `ORGANIZER`, `JUDGE` (không cấp tài khoản `PARTICIPANT`), khóa/mở khóa tài khoản và theo dõi trạng thái đổi mật khẩu lần đầu.
- **UC-A2:** Giám sát cuộc thi & bài dự thi (chỉ xem), theo dõi Kho lưu trữ giải thưởng Top 4 và Bảng phân tích AI trên Tổng quan (`AiInsightsPanel`).
- **UC-A3:** Cấu hình AI — Điều chỉnh ngưỡng trùng lặp pHash (mặc định 90%), ngưỡng deepfake ViT (mặc định 70%), kiểm tra/ngắt kết nối AI module nâng cao, bật/tắt tự duyệt khi sạch lỗi.
- **UC-A4:** Cài đặt hệ thống & CMS — Cập nhật tên nền tảng, logo, email hỗ trợ, nội dung các trang công khai (Giới thiệu, Điều khoản sử dụng, Chính sách bảo mật, Liên hệ, Hướng dẫn), xem nhật ký hoạt động (`Activity Logs`) và gửi thông báo tới các cổng.
- **UC-A5:** Quản lý Sự kiện & Gmail SMTP — Tạo/sửa sự kiện (ngày/giờ, tỉnh/phường Việt Nam, lịch trình chi tiết), cấu hình email gửi và App Password Gmail SMTP, theo dõi danh sách khách đăng ký.

## 2. Nhóm Use Case: Tổ chức giải (Contest Organizer)
- **UC-O1:** Tạo cuộc thi mới (wizard 5 bước) hoặc nhân bản từ cuộc thi đã có (`duplicateContest`), tải ảnh bìa cuộc thi từ máy tính hoặc URL.
- **UC-O2:** Duyệt đơn đăng ký tham gia của thí sinh (`PENDING` → `APPROVED`/`REJECTED`) hoặc bấm duyệt tất cả đơn chờ.
- **UC-O3:** Xem danh sách bài dự thi đã qua kiểm duyệt AI tự động (`VERIFIED`, chế độ chỉ xem; bài lỗi AI bị chặn ở cổng nộp).
- **UC-O4:** Phân công Giám khảo chấm bài theo 1 vòng chuẩn (`"Vòng chấm 1"`, hỗ trợ chia đều/chấm tất cả/theo chuyên môn).
- **UC-O5:** Theo dõi bảng tổng hợp điểm và bấm **Công bố điểm** (xác nhận trực tiếp bằng button inline) để chốt Top 4 vào Kho dữ liệu và công bố kết quả vĩnh viễn (không thể rút công bố).
- **UC-O6:** Xem báo cáo thống kê biểu đồ cột theo cuộc thi/thời gian, nhắn tin và thông báo chuông điều hướng nhanh.

## 3. Nhóm Use Case: Chấm thi & Viết bài (Judge)
- **UC-J1:** Khám phá các cuộc thi trên hệ thống (Sắp diễn ra, Đang diễn ra, Đã kết thúc) và xem danh sách cuộc thi được phân công.
- **UC-J2:** Xem ảnh dự thi ẩn danh (`authorName` bị ẩn), đối chiếu trực tiếp bảng thông số kỹ thuật phim (Film brand, Film stock, ISO, Lens, Camera, Lab, Scan) và ảnh âm bản (nếu có).
- **UC-J3:** Chấm điểm theo thang `1–10` (bước `0.5`) cho từng tiêu chí và nhập nhận xét cho thí sinh; lưu nháp hoặc gửi phiếu chính thức (1 vòng duy nhất).
- **UC-J4:** Xem lại lịch sử phiếu chấm, kết quả cuộc thi đã công bố và Kho dữ liệu Top 4.
- **UC-J5:** Soạn thảo, tải ảnh bìa và xuất bản bài viết chuyên môn (`Viết bài`) lên mục **Tin tức** Trang chủ; bài mới nhất tự động trở thành **Bài viết tâm điểm**.

## 4. Nhóm Use Case: Dự thi & Người dùng công khai (Participant & Guest)
- **UC-P1:** Đăng ký tài khoản Thí sinh, cập nhật hồ sơ cá nhân, quản lý cuộn phim (`FilmRoll`) và từng khung hình (`Frame` / ảnh scan).
- **UC-P2:** Khám phá cuộc thi (Sắp diễn ra, Đang diễn ra, Đã kết thúc) và gửi đơn đăng ký tham gia; sau khi BTC duyệt đơn có thể vào mục **Nộp bài dự thi**.
- **UC-P3:** Upload ảnh scan (tối đa 20 MB), khai báo đầy đủ thông số kỹ thuật phim (có thể chọn từ cuộn phim), chạy kiểm tra AI trước khi nộp (`/api/submissions/precheck`) và nộp bài khi đạt chuẩn.
- **UC-P4:** Theo dõi bài dự thi của tôi (Tất cả / Đã duyệt / Đã chấm) và xem hiệu ứng chúc mừng + chi tiết điểm/giải thưởng khi BTC công bố kết quả.
- **UC-G1 (Khách / Trang chủ):** Xem kho ảnh đạt giải, bảng xếp hạng tác giả Top 1–4, đọc Tin tức & Bài viết tâm điểm, tìm kiếm toàn cục và đăng ký tham gia Sự kiện/Workshop nhận thư xác nhận qua email.
