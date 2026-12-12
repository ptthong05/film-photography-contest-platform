# Hướng dẫn dành cho Thí sinh (Participant / Film Photographer)

## 1. Tổng quan
Thí sinh (`PARTICIPANT`) sử dụng cổng Web để khám phá cuộc thi, quản lý cuộn phim/khung hình, nộp ảnh dự thi qua bước kiểm duyệt AI tự động và theo dõi kết quả. *(Toàn bộ tính năng chạy trên nền tảng Web SPA).*

## 2. Các chức năng chính
- **Đăng ký tài khoản & Khám phá cuộc thi (`contests`, `my-registrations`):**
  - Tự đăng ký tài khoản Thí sinh và đăng nhập trên Trang chủ.
  - Khám phá cuộc thi theo trạng thái (`Sắp diễn ra`, `Đang diễn ra`, `Đã kết thúc`) và gửi đơn đăng ký tham gia. Có thể hủy khi đơn đang chờ duyệt; khi BTC duyệt đơn, nút chuyển sang **Nộp bài dự thi**.
- **Quản lý Cuộn phim & Khung hình (`film-roll`):** Tạo cuộn phim (`Film brand`, `Film stock`, `Camera`, `Lens`, `ISO`, `Format`, `Lab`), tải scan từng khung hình (`Frame`) để liên kết nhanh khi nộp bài.
- **Nộp ảnh dự thi & Kiểm tra AI (`submit`):**
  - Chọn cuộc thi đã được BTC duyệt đơn, upload ảnh scan (tối đa 20 MB), tùy chọn ảnh âm bản (`negativeFile`) và khai báo đầy đủ 10 thông số kỹ thuật phim.
  - Hệ thống chạy kiểm tra AI tự động trước khi nộp (`/api/submissions/precheck`): kiểm tra ảnh trùng lặp (pHash), dấu vết EXIF, nhất quán metadata và Deepfake ViT (nếu bật AI module).
  - Nếu ảnh không đạt quy tắc AI, lỗi hiển thị trực tiếp và nút **Nộp tác phẩm** sẽ bị ẩn cho tới khi ảnh đạt chuẩn. Khi nộp thành công, bài được tự động duyệt (`Đã duyệt`).
- **Bài dự thi của tôi & Kết quả (`my-entries`, `results`):** Lọc bài theo `Tất cả`, `Đã duyệt`, `Đã chấm`; xem chi tiết bài thi/cuộc thi và nhận thông báo chúc mừng khi BTC công bố kết quả Top 4.
- **Tin nhắn & Hồ sơ cá nhân (`messages`, `profile`):** Xem thông báo từ chuông thông báo, cập nhật hồ sơ cá nhân và đổi mật khẩu.
