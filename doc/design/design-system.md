# HỆ THỐNG THIẾT KẾ (DESIGN SYSTEM)

## 1. Triết lý thiết kế (Design Philosophy)
Giao diện của nền tảng được thiết kế theo phong cách **Light Mode hiện đại, độ tương phản cao, tập trung vào khả năng đọc rõ ràng** (`src/frontend/src/app/globals.css`), kết hợp các thẻ trắng sạch trên nền xám sáng cùng thanh điều hướng bên màu xanh navy đậm đặc trưng cho từng cổng quản trị và Trang chủ công khai.

## 2. Bảng màu (Color Palette — `globals.css`)
- **Nền tổng thể (`body`):** `#F8FAFC` (Xám sáng nhẹ, giúp nội dung và thẻ ảnh nổi bật, dễ theo dõi lâu dài).
- **Surface (Bề mặt thẻ/khung):** `#FFFFFF` (`--color-surface`) với viền `#E2E8F0` (`--color-border`).
- **Primary (Màu chủ đạo):** `#2563EB` (`--color-primary`) / `#1F6BFF` (`--color-brand-500`), hover `#1D4ED8` (`--color-primary-hover`).
- **Sidebar / Navigation Navy:** `#0F172A` (`--color-sidebar`), `#0B356B`, `#071336`–`#12296B` (`--color-navy-950/900/800`), chữ chính `#0F172A`, chữ phụ `#64748B` (`--color-muted`).
- **Semantic (Trạng thái & Cảnh báo):**
  - **Thành công / Đã duyệt / Đã công bố:** `emerald` (`bg-emerald-50`, `text-emerald-700`, `#10B981`).
  - **Chờ xử lý / Nổi bật:** `amber` (`bg-amber-50`, `text-amber-700`).
  - **Lỗi / Từ chối / Chặn AI:** `rose` (`bg-rose-50`, `text-rose-700`).

## 3. Typography (Kiểu chữ)
- Hệ thống font không chân gốc hiện đại: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif` đảm bảo hiển thị sắc nét tiếng Việt và thông số kỹ thuật trên mọi thiết bị.

## 4. Các mẫu UI & Thành phần cốt lõi
1. **Fixed Sticky Headers:** Thanh tiêu đề trên Trang chủ (`Navbar.tsx`) và 4 cổng (`AdminHeader.tsx`, `PortalHeader.tsx`, `JudgeHeader.tsx`) dùng `sticky top-0` để luôn cố định khi cuộn trang.
2. **History Back Navigation (`BackButton.tsx`):** Hỗ trợ nút quay lại theo lịch sử điều hướng thực tế giữa các màn hình con và cổng chính.
3. **Pagination (`Pagination.tsx`):** Phân trang đồng nhất `DEFAULT_PAGE_SIZE = 15` (15 mục/trang) cho danh sách cuộc thi, bài dự thi, đơn đăng ký, bài viết, kho ảnh, sự kiện và nhật ký.
4. **Scoring Panel (`ScoringPanel.tsx`):** Thanh chọn điểm cho Giám khảo theo thang **`1–10`** (bước `0.5`, `MIN_SCORE = 1`) cho từng tiêu chí của 1 vòng chấm duy nhất, kèm bảng thông số kỹ thuật phim luôn hiển thị cạnh ảnh (`SubmissionInfo.tsx`).
5. **Precheck Feedback & Celebration Modal:** Khối phản hồi kiểm duyệt AI trực tiếp tại form nộp bài của Thí sinh (ẩn nút nộp khi chưa đạt) và `PublishedResultCelebrationModal` hiển thị thông báo chúc mừng khi BTC công bố giải.
6. **Force Change Password Modal (`ForceChangePasswordModal.tsx`):** Hộp thoại bắt buộc đổi mật khẩu ở lần đăng nhập đầu tiên cho tài khoản Ban tổ chức và Giám khảo do Admin tạo.
