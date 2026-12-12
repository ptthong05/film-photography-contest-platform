# TÍCH HỢP TRÍ TUỆ NHÂN TẠO (AI INTEGRATION)

## 1. Giới thiệu
Tài liệu này mô tả cách Backend Java tích hợp với lớp kiểm duyệt nội bộ và Microservice AI Python (`ai-module`, cổng `8000`) trong quá trình thí sinh kiểm tra và nộp ảnh dự thi.

## 2. Cơ chế đồng bộ 4 lớp (`SubmissionAiVerificationService`)
Khi gọi `POST /api/submissions/precheck` hoặc `POST /api/submissions` (profile `tv3`), Backend thực hiện tuần tự các lớp kiểm tra:
1. **Phát hiện trùng lặp (Java — `PerceptualDuplicateService`):** Tính pHash DCT và so sánh khoảng cách với ảnh trong CSDL (ngưỡng mặc định `90%`).
2. **Kiểm tra dấu vết EXIF/XMP (Java — `ImageForensicsService`):** Phát hiện dấu hiệu máy ảnh số hoặc phần mềm tạo ảnh AI.
3. **Kiểm tra nhất quán Metadata (Java — `MetadataConsistencyService`):** Xác thực 10 trường thông số phim và đối chiếu với `FilmRoll` / `Frame` nếu thí sinh gắn cuộn phim.
4. **Phân tích Deepfake ViT & CLIP Tagging (Python — `AiModuleClient`):** Nếu `AI_MODULE_BASE_URL` được cấu hình và chưa bị Admin ngắt kết nối, Backend gửi ảnh multipart tới Python AI module.

## 3. Giao tiếp Backend Java ↔ Python AI Module
- **Endpoint chính (đồng bộ multipart):** `POST http://localhost:8000/analyze-file`
- **Endpoint dự phòng (URL):** `POST http://localhost:8000/analyze` (`AiModuleAnalysisService.java`)
- **Kiểm tra trạng thái:** `GET http://localhost:8000/health` (`AdminAiStatusService`)
- **Header xác thực:** `Authorization: Bearer <AI_MODULE_SERVICE_TOKEN>`

### Phản hồi mẫu từ `ai-module/app.py`
```json
{
  "submissionId": "precheck",
  "aiFlags": {
    "isDuplicate": null,
    "duplicateOf": null,
    "isAiGenerated": null,
    "aiConfidenceScore": 0.12
  },
  "autoTags": ["street photography", "35mm film", "grain"],
  "modelName": "buildborderless/CommunityForensics-DeepfakeDet-ViT",
  "modelVersion": "1cb42f5",
  "tagModelName": "openai/clip-vit-base-patch32",
  "tagModelVersion": "3d74acf"
}
```
> **Lưu ý:** Python module trả điểm xác suất `aiFlags.aiConfidenceScore` (`0.0–1.0`) và nhãn CLIP gợi ý; Backend Java chịu trách nhiệm áp ngưỡng (mặc định `generatedConfidence = 70%`) từ `AiConfigService` để quyết định cắm cờ chặn bài hay không.

## 4. Kết quả xử lý tại Backend
- **Nếu có bất kỳ lớp nào vi phạm:** `SubmissionService` ném `Tv3Exception` (HTTP `422`), chặn nộp bài ngay lập tức và trả về lý do chi tiết để thí sinh khắc phục; không đưa vào hàng chờ duyệt tay của Ban tổ chức.
- **Nếu toàn bộ kiểm tra đạt chuẩn:** Bài dự thi được lưu với trạng thái `SubmissionStatus.VERIFIED` (`reviewedBy = "AI_AUTO"`), kết quả phân tích lưu vào `ai_analysis_results`, và thông báo được đồng bộ tới Ban tổ chức.
