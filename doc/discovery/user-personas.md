# CHÂN DUNG NGƯỜI DÙNG (USER PERSONAS)

Tài liệu này phác họa 4 nhóm vai trò cốt lõi đang sử dụng nền tảng Web SPA:

---

## 1. Participant (Thí sinh / Nhiếp ảnh gia phim)
- **Đặc điểm:** Yêu thích nhiếp ảnh truyền thống (analog), lưu trữ ảnh scan và âm bản trên máy tính hoặc thiết bị cá nhân.
- **Nỗi đau (Pain points):** Các cuộc thi truyền thống bắt điền biểu mẫu thủ công rời rạc, khó quản lý từng cuộn phim và không biết trước liệu ảnh hoặc thông số có vi phạm thể lệ hay không.
- **Nhu cầu & Trải nghiệm thực tế:**
  - Khám phá cuộc thi theo trạng thái (Sắp diễn ra, Đang diễn ra, Đã kết thúc), gửi đơn đăng ký và theo dõi trạng thái duyệt từ BTC.
  - Quản lý cuộn phim (`FilmRoll`) và khung hình (`Frame` / ảnh scan) ngay trong cổng Thí sinh (`FilmRollTab`), chọn nhanh thông số từ danh mục chuẩn (`Master Data`) khi nộp bài.
  - Kiểm tra AI tức thì trước khi nộp (`Precheck`): chỉ khi ảnh và metadata hợp lệ mới hiện nút nộp và tự động được duyệt.
  - Theo dõi trạng thái bài thi (Tất cả / Đã duyệt / Đã chấm) và nhận thông báo chúc mừng khi công bố kết quả.

## 2. Contest Organizer (Ban tổ chức cuộc thi)
- **Đặc điểm:** Câu lạc bộ nhiếp ảnh, đơn vị tổ chức giải thưởng hoặc lab tráng phim.
- **Nỗi đau (Pain points):** Tốn nhiều công sức kiểm duyệt sơ bộ ảnh sai quy cách/trùng lặp, phân chia bài thủ công cho giám khảo và tổng hợp điểm xếp hạng.
- **Nhu cầu & Trải nghiệm thực tế:**
  - Tạo cuộc thi nhanh qua wizard 5 bước hoặc nhân bản cuộc thi cũ (`duplicateContest`), tải ảnh bìa trực tiếp.
  - Duyệt đơn đăng ký thí sinh (từng đơn hoặc duyệt tất cả) và xem danh sách bài dự thi đã qua lọc AI tự động.
  - Phân công giám khảo theo 1 vòng chấm duy nhất, theo dõi tiến độ chấm và công bố kết quả Top 4 vĩnh viễn vào Kho dữ liệu & Trang chủ.

## 3. Judge (Giám khảo)
- **Đặc điểm:** Nhiếp ảnh gia có kinh nghiệm hoặc chuyên gia kỹ thuật phim đánh giá cao chất lượng ánh sáng, bố cục và đặc tính film stock.
- **Nỗi đau (Pain points):** Chấm ảnh rời rạc qua file nén/Excel dễ sót bài hoặc thiên vị tác giả.
- **Nhu cầu & Trải nghiệm thực tế:**
  - Giao diện Web sáng rõ (`Light mode`), chấm điểm ẩn danh (không thấy tên thí sinh và không bị nhiễu bởi cờ AI).
  - Bảng thông số kỹ thuật phim (`Film Stock`, `ISO`, `Camera`, `Lens`, `Lab`, `Scan`) hiển thị trực tiếp bên cạnh ảnh để đối chiếu khi chấm thang `1–10` (bước `0.5`).
  - Có khu vực **Viết bài** riêng để chia sẻ kiến thức chuyên môn, nhận định giám khảo và xuất bản trực tiếp lên mục **Tin tức** (Bài viết tâm điểm) của Trang chủ.

## 4. Administrator (Quản trị viên nền tảng)
- **Đặc điểm:** Quản trị viên vận hành hệ thống và nội dung nền tảng.
- **Nhu cầu & Trải nghiệm thực tế:**
  - Cấp tài khoản nội bộ cho `ADMIN`, `ORGANIZER`, `JUDGE` (không cấp tài khoản `PARTICIPANT`), khóa/mở khóa tài khoản.
  - Giám sát cuộc thi và bài dự thi ở chế độ chỉ xem, theo dõi thống kê phân tích AI trên Tổng quan (`AiInsightsPanel`).
  - Cấu hình ngưỡng AI và trạng thái kết nối AI module nâng cao, quản trị Sự kiện & Gmail SMTP, tùy biến thương hiệu & nội dung trang pháp lý/hỗ trợ (`SystemConfig`), xem nhật ký hoạt động và gửi thông báo tới các cổng.
