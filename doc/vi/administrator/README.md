# Hướng dẫn dành cho Quản trị viên (Administrator)

## 1. Tổng quan
Vai trò Quản trị viên (`ADMIN`) chịu trách nhiệm quản trị nhân sự vận hành, cấu hình hệ thống/CMS, cấu hình AI, quản lý sự kiện và giám sát hoạt động toàn nền tảng.

## 2. Các chức năng chính
- **Tổng quan & Phân tích AI (`dashboard`):** Xem thống kê hệ thống tổng quát và bảng phân tích AI thời gian thực (`AiInsightsPanel`).
- **Quản lý người dùng (`users`):** Tạo tài khoản cho `ADMIN`, `ORGANIZER` và `JUDGE` (hệ thống **không** cho phép Admin cấp tài khoản `PARTICIPANT`); khóa/mở khóa tài khoản và theo dõi trạng thái đổi mật khẩu lần đầu.
- **Giám sát cuộc thi & Bài dự thi (`contests`, `submissions`):** Theo dõi danh sách cuộc thi và bài dự thi ở chế độ chỉ xem để đối chiếu và hỗ trợ vận hành.
- **Quản lý sự kiện & Gmail SMTP (`events`):** Tạo/sửa sự kiện (`Workshop`, `Photowalk`, `Triển lãm`, `Gala trao giải`) kèm ngày/giờ, địa điểm tỉnh/phường Việt Nam, lịch trình chi tiết và cấu hình email gửi/App Password Gmail SMTP để gửi thư mời xác nhận cho người đăng ký.
- **Kho dữ liệu (`archive`):** Theo dõi toàn bộ tác phẩm Top 4 đạt giải qua các cuộc thi.
- **Cấu hình AI (`ai-settings`):** Điều chỉnh ngưỡng phát hiện trùng lặp pHash (90%), ngưỡng deepfake ViT (70%), giới hạn tag CLIP, bật/tắt tự duyệt khi đạt chuẩn và kết nối/ngắt kết nối AI module nâng cao.
- **Cài đặt hệ thống & CMS (`settings`):** Thay đổi tên nền tảng, logo, email hỗ trợ, thông số phân trang/múi giờ, và chỉnh sửa nội dung các trang công khai (Giới thiệu, Điều khoản sử dụng, Chính sách bảo mật, Liên hệ hỗ trợ, Hướng dẫn).
- **Nhật ký log & Thông báo (`logs`):** Theo dõi lịch sử thao tác hệ thống và gửi thông báo tới chuông thông báo của các cổng (`Admin`, `Ban tổ chức`, `Giám khảo`, `Thí sinh`).
- **Hồ sơ cá nhân (`profile`):** Cập nhật thông tin tài khoản quản trị viên.

## 3. Lưu ý vận hành
- Giao diện hỗ trợ tìm kiếm và phân trang chuẩn `15 mục/trang`.
- Mọi thay đổi cấu hình hệ thống/CMS được lưu trong CSDL và áp dụng đồng bộ lên Trang chủ và các cổng người dùng.
