# YÊU CẦU CHỨC NĂNG (FUNCTIONAL REQUIREMENTS)

Hệ thống "Nền tảng tổ chức và quản lý cuộc thi nhiếp ảnh phim tích hợp AI" triển khai 7 luồng chức năng chính xuyên suốt 4 cổng vai trò và Trang chủ công khai:

## Core Flow 1: Lên kế hoạch, Cấu hình cuộc thi & Duyệt đăng ký (Organizer)
- **Mô tả:** Ban tổ chức (Organizer) tạo và quản lý cuộc thi.
- **Chức năng chi tiết:** Tạo cuộc thi mới theo wizard 5 bước (hoặc nhân bản từ cuộc thi hiện có `duplicateContest`), tải lên ảnh bìa cuộc thi (`/api/contests/banner`) hoặc nhập URL, thiết lập mốc thời gian mặc định từ ngày tạo, bộ tiêu chí đánh giá, giải thưởng và duyệt đơn đăng ký tham gia của thí sinh (duyệt từng đơn hoặc duyệt tất cả).

## Core Flow 2: Quản lý cuộn phim, Kiểm tra AI trước nộp & Nộp bài (Participant)
- **Mô tả:** Thí sinh quản lý cuộn phim/khung hình và nộp tác phẩm dự thi kèm metadata phim đầy đủ.
- **Chức năng chi tiết:**
  - Khai báo nguồn gốc vật lý và thông số kỹ thuật: Hãng phim (`filmBrand`), loại phim (`filmStock`), ISO, máy ảnh, ống kính, khổ phim (`format`), số khung hình (`frameNumber`), địa điểm chụp, lab tráng rửa (`developingLab`), thông số scan (`scanningSpecs`), có thể gắn khung hình từ `FilmRollTab` và đính kèm ảnh âm bản (`negativeFile`).
  - **Kiểm tra AI trước khi nộp (`/api/submissions/precheck`):** Khi phát hiện lỗi hoặc vi phạm quy tắc AI, nút **Nộp tác phẩm** bị ẩn và hiển thị thông báo chi tiết để thí sinh chỉnh sửa trước khi nộp.

## Core Flow 3: Xác minh AI tự động đồng bộ (AI Gate)
- **Mô tả:** Hệ thống kiểm duyệt tự động đồng bộ trước khi lưu bài dự thi.
- **Chức năng chi tiết:**
  - Kiểm tra 4 lớp: phát hiện ảnh trùng lặp bằng pHash DCT (`PerceptualDuplicateService`, ngưỡng mặc định 90%), kiểm tra dấu vết EXIF ảnh số/AI (`ImageForensicsService`), kiểm tra tính nhất quán 10 trường metadata phim (`MetadataConsistencyService`), và phân tích Deepfake ViT (ngưỡng mặc định 70%) + gán nhãn CLIP (`ai-module`, tùy chọn).
  - **Không có duyệt tay các bài cắm cờ ở UI BTC:** Bài vi phạm quy tắc AI bị chặn ngay ở cổng nộp (HTTP `422`); bài vượt qua tất cả kiểm tra được tự động duyệt (`VERIFIED`, `reviewedBy = "AI_AUTO"`) và chuyển tới giao diện BTC ở chế độ chỉ xem.

## Core Flow 4: Phân công & Chấm điểm 1 vòng ẩn danh (Organizer & Judge)
- **Mô tả:** BTC phân công bài dự thi cho giám khảo chấm điểm ẩn danh theo 1 vòng chuẩn (`"Vòng chấm 1"`).
- **Chức năng chi tiết:** Hỗ trợ phân công tự động (`ALL_JUDGE_ALL`, `EQUAL`, `SPECIALTY`). Giám khảo chấm bài hoàn toàn ẩn danh (không thấy tên tác giả và không thấy cờ AI), chọn điểm từ `1–10` bước `0.5` theo từng tiêu chí, lưu nháp hoặc gửi phiếu chính thức. Điểm sau khi gửi được đồng bộ ngay sang bảng **Chấm điểm & Công bố** của BTC.

## Core Flow 5: Công bố kết quả vĩnh viễn & Kho lưu trữ Top 4
- **Mô tả:** Ban tổ chức công bố kết quả chính thức và lưu trữ tác phẩm đạt giải.
- **Chức năng chi tiết:** Khi BTC xác nhận công bố điểm (`POST /api/contests/{contestId}/results`), hệ thống xếp hạng và lưu **Top 4** (`FIRST`, `SECOND`, `THIRD`, `HONORABLE`) vào `contest_results` / Kho dữ liệu; hiển thị chúc mừng trên giao diện Thí sinh và đồng bộ ra **Kho ảnh đạt giải** & **Bảng xếp hạng** Trang chủ. Sau khi đã công bố, hiển thị trạng thái **Đã công bố** và **không cho phép rút lại công bố** (`409 Conflict`).

## Core Flow 6: Xuất bản Bài viết Giám khảo & Sự kiện Workshop (Judge & Admin)
- **Viết bài Giám khảo (`JudgeArticlesView`):** Giám khảo soạn thảo, tải ảnh bìa từ máy tính (`/api/articles/cover`), lưu nháp hoặc xuất bản bài viết chuyên môn. Bài vừa xuất bản luôn hiển thị đầu tiên tại vị trí **Bài viết tâm điểm** mục **Tin tức** trên Trang chủ, đẩy bài trước đó xuống danh sách mới nhất bên dưới.
- **Sự kiện & Workshop (`EventsView` / `EventsPage`):** Admin tạo sự kiện kèm lịch trình và địa giới hành chính Việt Nam; người dùng đăng ký công khai trên Trang chủ (kiểm tra trùng email/SĐT) và nhận email xác nhận qua **Gmail SMTP**.

## Core Flow 7: Quản trị hệ thống, CMS & Thông báo (Admin)
- **Mô tả:** Quản trị viên cấp tài khoản nhân sự (`ADMIN`, `ORGANIZER`, `JUDGE` — không cấp tài khoản `PARTICIPANT`), cấu hình ngưỡng AI và kết nối/ngắt kết nối AI module, tùy chỉnh thương hiệu hệ thống & nội dung Trang chủ (Giới thiệu, Điều khoản, Chính sách bảo mật, Liên hệ), theo dõi nhật ký hoạt động và gửi thông báo toàn hệ thống.
