# THIẾT KẾ MODULE TRÍ TUỆ NHÂN TẠO (AI DESIGN)

## 1. Tổng quan (Overview)
Hệ thống sử dụng kiến trúc xác minh AI **lai đồng bộ (Synchronous Hybrid Verification)** kết hợp 3 lớp kiểm tra trực tiếp trong Java Backend và 1 lớp phân tích học sâu tùy chọn từ Microservice Python/FastAPI (`ai-module`, cổng `8000`). Luồng kiểm tra chạy ngay tại bước kiểm tra trước khi nộp (`POST /api/submissions/precheck`) và khóa chặn lúc nộp bài chính thức (`POST /api/submissions`).

> Ghi chú kiến trúc: Hệ thống **không** sử dụng ResNet50, OpenCV, hay OpenAI API, và **không** đẩy bài bị AI cắm cờ sang hàng chờ Ban tổ chức duyệt tay. Nếu vượt ngưỡng cảnh báo, bài dự thi bị từ chối ngay lập tức để thí sinh chỉnh sửa/chọn ảnh hợp lệ; nếu đạt toàn bộ kiểm tra, bài được tự động duyệt (`SubmissionStatus.VERIFIED`, `reviewedBy = "AI_AUTO"`).

## 2. Các thành phần kiểm tra (4-Layer Gate)

### 2.1. Image Similarity Detection (Phát hiện ảnh trùng lặp — Java)
- **Mục tiêu:** Ngăn thí sinh nộp lại ảnh đã có trong hệ thống hoặc sao chép tác phẩm khác.
- **Phương pháp (`PerceptualDuplicateService.java`):**
  - Tính Perceptual Hash (pHash dựa trên DCT) trực tiếp trên backend Java.
  - So sánh khoảng cách Hamming với các ảnh đã lưu trong CSDL.
  - Ngưỡng mặc định: độ tương đồng `>= 90%` (`duplicateSimilarity` trong `AiConfigDto`, cấu hình được tại màn hình `Cấu hình AI` của Admin).

### 2.2. EXIF & Forensics Check (Kiểm tra dấu vết ảnh số / AI — Java)
- **Mục tiêu:** Phát hiện ảnh kỹ thuật số không phải ảnh phim scan hoặc file mang siêu dữ liệu của công cụ tạo ảnh AI.
- **Phương pháp (`ImageForensicsService.java`):** Phân tích thẻ EXIF/XMP phần mềm chỉnh sửa, dấu vết máy ảnh số và cấu trúc tệp ảnh.

### 2.3. Metadata Consistency Check (Đối chiếu metadata phim — Java)
- **Mục tiêu:** Đảm bảo tính nhất quán giữa 10 trường kỹ thuật thí sinh khai báo (`filmBrand`, `filmStock`, `iso`, `camera`, `lens`, `format`, `frameNumber`, `shootingLocation`, `developingLab`, `scanningSpecs`) và cuộn phim/khung hình đã gắn (nếu có).
- **Phương pháp (`MetadataConsistencyService.java`):** Chuẩn hóa và kiểm tra đối chiếu dữ liệu trước khi cho phép nộp.

### 2.4. Deepfake ViT & CLIP Tagging (`ai-module` Python — Tùy chọn)
- **Endpoint chính:** `POST /analyze-file` (multipart upload đồng bộ từ `AiModuleClient.java`; endpoint `POST /analyze` theo URL được giữ làm dự phòng trong `AiModuleAnalysisService`).
- **Phát hiện ảnh AI (`app.py`):** Dùng mô hình ONNX `buildborderless/CommunityForensics-DeepfakeDet-ViT` (`model_int8.onnx`) trả về xác suất `aiGeneratedScore` (`0.0–1.0`). Backend chặn bài khi điểm vượt ngưỡng cấu hình (mặc định **`70%`** trong `AiConfigService.java`).
- **Tự động gán nhãn (`tagging.py`):** Dùng mô hình `openai/clip-vit-base-patch32` gợi ý các thẻ chủ đề zero-shot (như chân dung, đường phố, phong cảnh, đen trắng...) làm nhãn tham khảo lưu trong `ai_analysis_results`.
- **Trạng thái kết nối:** Khi biến môi trường `AI_MODULE_BASE_URL` để trống (hoặc Admin bật chế độ ngắt kết nối tại `/api/admin/ai-status/disconnect`), 3 lớp Java vẫn hoạt động độc lập mà không làm gián đoạn việc nộp bài.

## 3. Kiến trúc tích hợp & Quản trị (Integration Architecture)
- **Luồng nộp bài thực tế:**
  1. Thí sinh chọn ảnh & điền metadata -> Frontend gọi `POST /api/submissions/precheck` để kiểm tra tức thì. Nếu có lỗi vi phạm quy tắc AI, nút **Nộp tác phẩm** bị ẩn và hiển thị lý do chi tiết bên dưới.
  2. Khi nhấn nộp (`POST /api/submissions`), `SubmissionService` chạy lại `SubmissionAiVerificationService.evaluate(...)` ở server.
  3. Nếu bị cắm cờ -> trả về HTTP `422 Unprocessable Entity` (`Tv3Exception`), không tạo bài dự thi gian lận.
  4. Nếu hợp lệ -> lưu `Submission` với trạng thái `VERIFIED`, lưu kết quả vào `ai_analysis_results` và gửi thông báo tới Ban tổ chức.
- **Điều khiển của Admin (`AiSettingsView.tsx` & `DashboardView.tsx`):**
  - Bật/tắt các lớp kiểm tra, chỉnh ngưỡng phần trăm (`duplicateSimilarity`, `generatedConfidence`, `maximumTags`), cấu hình cờ `autoApproveWhenClean`.
  - Kết nối / ngắt kết nối module AI nâng cao (`/api/admin/ai-status/connect`, `/api/admin/ai-status/disconnect`).
  - Theo dõi thống kê phân tích AI thời gian thực qua `AiInsightsPanel` (`/api/admin/ai-stats`, `/api/admin/ai-analytics`).
