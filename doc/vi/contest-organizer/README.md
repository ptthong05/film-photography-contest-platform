# Hướng dẫn dành cho Ban tổ chức (Contest Organizer)

## 1. Tổng quan
Ban tổ chức (`ORGANIZER`) vận hành vòng đời cuộc thi từ khâu khởi tạo giải đấu, duyệt đơn thí sinh, phân công giám khảo đến công bố kết quả Top 4 chính thức.

## 2. Các chức năng chính
- **Tổng quan & Báo cáo (`OVERVIEW`, `REPORTS`):** Theo dõi số liệu cuộc thi, biểu đồ cột số lượng bài dự thi theo cuộc thi/thời gian.
- **Quản lý cuộc thi (`CONTESTS`):** Tạo cuộc thi mới theo wizard 5 bước hoặc nhân bản từ cuộc thi đã có, tải ảnh bìa từ máy tính hoặc URL, thiết lập mốc thời gian mặc định từ ngày tạo, bộ tiêu chí và cơ cấu giải thưởng.
- **Quản lý thí sinh (`PARTICIPANTS`):** Xem danh sách đơn đăng ký cuộc thi, duyệt từng đơn (`APPROVED` / `REJECTED`) hoặc bấm **Duyệt tất cả**. Chỉ thí sinh được duyệt đơn mới có thể nộp bài vào cuộc thi đó.
- **Quản lý bài dự thi (`SUBMISSIONS`):** Xem danh sách và chi tiết bài dự thi đã vượt qua kiểm duyệt AI tự động (`Đã duyệt`).
  - *Lưu ý:* Hệ thống không còn luồng duyệt tay hay tab chờ duyệt cho bài AI cắm cờ — mọi bài vi phạm quy tắc AI đều bị chặn ngay từ bước kiểm tra trước khi nộp ở giao diện Thí sinh.
- **Quản lý & Phân công giám khảo (`JUDGES`, `ASSIGNMENTS`):** Phân công giám khảo theo phương thức chia đều, chấm tất cả hoặc theo chuyên môn vào vòng chấm chuẩn (`Vòng chấm 1`).
- **Chấm điểm & Công bố (`SCORING_PUBLISH`):** Theo dõi điểm trung bình và nhận xét từ Giám khảo. Bấm nút công bố và xác nhận trực tiếp để:
  - Công khai kết quả tới Thí sinh & Giám khảo.
  - Tự động lưu **Top 4** (`Giải 1, Giải 2, Giải 3, Giải 4`) vào **Kho dữ liệu**, **Kho ảnh đạt giải** và **Bảng xếp hạng** Trang chủ.
  - Sau khi đã công bố, cuộc thi chuyển sang trạng thái **Đã công bố** và **không thể rút lại công bố**.
- **Kho dữ liệu, Tin nhắn & Hồ sơ (`ARCHIVE`, `MESSAGES`, `PROFILE`):** Xem kho lưu trữ tác phẩm đạt giải, nhắn tin/xem thông báo chuông điều hướng nhanh và quản lý hồ sơ cá nhân (bắt buộc đổi mật khẩu ở lần đăng nhập đầu tiên).
