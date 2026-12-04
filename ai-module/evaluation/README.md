# Pilot đánh giá model phát hiện ảnh tạo sinh

Đây là pilot có thể chạy lại, không phải đánh giá chính thức cho ảnh dự thi.

## Thiết lập

- Model: `buildborderless/CommunityForensics-DeepfakeDet-ViT`
- Revision: `1cb42f5`
- File: `onnx/model_int8.onnx`
- Dataset: public split của `wasitaigeneratedcom/frontier-image-video-bench-2026-10`
- Mẫu: 50 ảnh `real` và 50 ảnh `ai`, chỉ lấy ảnh gốc (`variant=original`), seed `202610`
- Ngưỡng nhị phân khi tính confusion matrix: `0.5`
- Thời gian inference: 57.954 giây trên container CPU; không tính thời gian tải ảnh

## Kết quả pilot

| Chỉ số | Kết quả |
|---|---:|
| Accuracy | 64% |
| Precision AI | 85% |
| Recall AI | 34% |
| Specificity ảnh thật | 94% |
| F1 AI | 48.6% |
| ROC AUC | 0.8268 |
| True AI / False AI / True Real / Missed AI | 17 / 3 / 47 / 33 |

Đã chạy thêm model FP32 trên đúng 100 ảnh, cùng seed và ngưỡng:

| Bản model | Accuracy | Precision AI | Recall AI | Specificity | F1 AI | ROC AUC | Thời gian inference |
|---|---:|---:|---:|---:|---:|---:|---:|
| INT8 (`model_int8.onnx`) | 64% | 85% | 34% | 94% | 48.6% | 0.8268 | 57.954 giây |
| FP32 (`model.onnx`) | 68% | 95% | 38% | 98% | 54.3% | 0.7920 | 112.349 giây |

FP32 bắt thêm 2 ảnh AI và giảm 2 false positive trên mẫu này, nhưng vẫn bỏ sót 31/50 ảnh AI và chạy gần gấp đôi thời gian. Hai kết quả không đủ cơ sở để đổi model hoặc ngưỡng production.

Kết quả cho thấy ở ngưỡng 0.5 model bỏ sót 33 trong 50 ảnh tạo sinh của mẫu pilot. Vì vậy **không dùng nó để tự động từ chối bài hoặc kết luận ảnh là AI**. Backend chỉ lưu confidence để Organizer xem như một tín hiệu tham khảo.

### Độ nhạy theo ngưỡng (phân tích hậu nghiệm)

Để thấy trade-off trên đúng 100 score pilot hiện có, dưới đây là một số điểm sweep. Tất cả dùng lại cùng mẫu đã dùng cho pilot, nên đây **không phải** validation độc lập, cross-validation hay căn cứ chọn ngưỡng production.

| Model | Ngưỡng | Recall AI | Precision AI | Specificity ảnh thật |
|---|---:|---:|---:|---:|
| INT8 | 0.10 | 44% (22/50) | 84.6% (22/26) | 92% (46/50) |
| INT8 | 0.50 | 34% (17/50) | 85.0% (17/20) | 94% (47/50) |
| INT8 | 0.90 | 24% (12/50) | 92.3% (12/13) | 98% (49/50) |
| FP32 | 0.10 | 44% (22/50) | 75.9% (22/29) | 86% (43/50) |
| FP32 | 0.50 | 38% (19/50) | 95.0% (19/20) | 98% (49/50) |
| FP32 | 0.90 | 30% (15/50) | 100% (15/15) | 100% (50/50) |

Hạ ngưỡng tăng recall nhưng cũng tăng false positive; tăng ngưỡng làm precision/specificity quan sát được cao hơn nhưng bỏ sót thêm ảnh AI. Các con số thay đổi đáng kể trên chỉ 100 ảnh, không đủ cơ sở để đổi model hoặc ngưỡng production.

## Giới hạn

- Chỉ 100 ảnh, không đại diện đầy đủ cho dataset hoặc ảnh nhiếp ảnh phim của cuộc thi.
- Benchmark được lấy từ public split; chưa chứng minh không có trùng lặp với dữ liệu huấn luyện của model.
- Ảnh cuộc thi có thể là scan phim, crop, chỉnh sửa hoặc nén khác với benchmark.
- Ngưỡng 0.5 được cố định trước khi chạy; không tối ưu trên mẫu này.
- CSV đi kèm lưu nhãn, generator, license, tác giả và source URL cho từng ảnh để truy xuất nguồn.

## Chạy lại

Khi container `filmcontest-ai-module` đang chạy:

```powershell
docker cp ai-module/evaluate_public_benchmark.py filmcontest-ai-module:/app/evaluate_public_benchmark.py
docker exec filmcontest-ai-module python /app/evaluate_public_benchmark.py --per-class 50 --seed 202610 --output /evaluation
docker cp filmcontest-ai-module:/evaluation/summary.json ai-module/evaluation/summary.json
docker cp filmcontest-ai-module:/evaluation/scores.csv ai-module/evaluation/scores.csv
```

Đối chiếu FP32 trên cùng ảnh đã tải:

```powershell
docker exec filmcontest-ai-module python /app/evaluate_public_benchmark.py --per-class 50 --seed 202610 --output /evaluation/fp32 --image-dir /evaluation/images --model-path /models/model.onnx
```

## Sanity check cho tag gợi ý

`tagging-smoke.csv` ghi một lượt thử CLIP trên 12 URL ảnh stock công khai đã được frontend repo dùng làm ảnh minh họa.
Nhãn tham chiếu được gán thủ công theo chủ thể chính; lượt chạy này tải được 11/12 ảnh (một URL trả HTTP error).
Với ngưỡng mặc định `AI_TAG_MIN_RELATIVE_SCORE=0.12`, nhãn tham chiếu xuất hiện ở vị trí đầu trong 10/11 ảnh,
và xuất hiện trong danh sách gợi ý tối đa 3 nhãn ở 10/11 ảnh. Ảnh phố ban đêm được gợi ý là kiến trúc/cảnh đêm,
không có nhãn đường phố trong top 3.

Đây chỉ là kiểm tra khói nhỏ trên ảnh minh họa, không phải bộ test độc lập, không đại diện ảnh phim thực tế và
không phải bằng chứng về độ chính xác production. Các ảnh và nhãn không được dùng để tinh chỉnh model.
Có thể chạy lại khi container đang chạy:

```powershell
docker cp ai-module/evaluation/evaluate_tagging_smoke.py filmcontest-ai-module:/app/evaluation/evaluate_tagging_smoke.py
docker exec filmcontest-ai-module python /app/evaluation/evaluate_tagging_smoke.py --output /tmp/tagging-smoke.csv
docker cp filmcontest-ai-module:/tmp/tagging-smoke.csv ai-module/evaluation/tagging-smoke.csv
```

## Kiểm tra false positive trên scan phim thật

Để kiểm tra detector có nhầm ảnh phim thật thành ảnh AI, script `evaluate_film_scans.py` chạy trên 44 ảnh
scan gốc 35mm trong bộ `Authentically damaged & manually restored film scans` (FILM-R, DOI
`10.6084/m9.figshare.21803304.v2`, CC BY 4.0). Đây là ảnh analog thật do d@analog.cafe đóng góp;
script chỉ lấy file gốc, bỏ các bản phục hồi. Ảnh được tải tạm trong container và checksum MD5 được xác minh;
repo chỉ lưu score, tên file nguồn và summary, không lưu lại ảnh.

Với ONNX INT8 và ngưỡng tham khảo `0.5`, kết quả trên 44 ảnh thật:

| Số ảnh thật bị gắn cờ AI | False positive quan sát được | Mean score | Median | P95 | Max | Thời gian inference |
|---:|---:|---:|---:|---:|---:|---:|
| 0 / 44 | 0% | 0.00847 | 0.0000172 | 0.00151 | 0.25623 | 9.137 giây |

Đây chỉ là phép đo false positive trên một tập nhỏ gồm scan phim thật. Nó **không đo recall/precision ảnh AI**,
không đại diện ảnh dự thi và không chứng minh detector có thể nhận biết ảnh AI được tạo theo phong cách analog.
Kết quả cũng không thay đổi quy tắc hiện tại: AI chỉ tạo tín hiệu tham khảo, Organizer xác minh thủ công.

Tải lại và chạy khi container đang chạy:

```powershell
docker cp ai-module/evaluate_public_benchmark.py filmcontest-ai-module:/app/evaluate_public_benchmark.py
docker cp ai-module/evaluation/evaluate_film_scans.py filmcontest-ai-module:/app/evaluation/evaluate_film_scans.py
docker exec filmcontest-ai-module python /app/evaluation/evaluate_film_scans.py --output /tmp/film-scan-evaluation --image-dir /tmp/film-scan-images
docker cp filmcontest-ai-module:/tmp/film-scan-evaluation/scores.csv ai-module/evaluation/film-scans-scores.csv
docker cp filmcontest-ai-module:/tmp/film-scan-evaluation/summary.json ai-module/evaluation/film-scans-summary.json
```

## Benchmark tạm pHash trên scan phim thật

`PerceptualDuplicateRealScanBenchmarkTest` chạy service pHash ở ngưỡng review `0.90` trên 44 scan gốc thuộc bộ CC BY 4.0 đã mô tả ở trên:

| Loại cặp | Số cặp | TP | FP | TN | FN |
|---|---:|---:|---:|---:|---:|
| Cùng file nguồn, resize còn một nửa rồi mã hóa JPEG | 44 | 44 | 0 | 0 | 0 |
| Cặp âm khác file, chọn từ các cặp có pHash tương tự cao rồi xem lại ảnh | 12 | 0 | 0 | 12 | 0 |
| **Tổng** | **56** | **44** | **0** | **12** | **0** |

Kết quả lần chạy tạm: `TP=44, FP=0, TN=12, FN=0`; recall `100% (44/44)` và specificity `100% (12/12)` **chỉ trên các cặp đã chọn này**. Cặp âm có similarity cao nhất `0.84375`; không cặp nào vượt ngưỡng `0.90`.

Các cặp âm được chọn từ danh sách similarity sơ bộ cao và xem trực quan để loại các cặp cùng ảnh. Manifest và lý do chọn từng cặp nằm trong [perceptual-duplicate-hard-negatives.csv](perceptual-duplicate-hard-negatives.csv); score cuối được tính lại bằng service Java đang dùng trong backend và lưu trong [perceptual-duplicate-real-film-pairs.csv](perceptual-duplicate-real-film-pairs.csv).

Đây là **benchmark tạm/challenge subset**, không phải benchmark độc lập hoặc đại diện: chỉ có 12 cặp âm, cùng một bộ 44 ảnh, việc chọn cặp đã dựa trên similarity sơ bộ và chưa được một người gán nhãn độc lập kiểm duyệt. Cặp dương cũng chỉ kiểm tra một kiểu biến đổi cùng ảnh. Không suy rộng metric này thành chất lượng production, không dùng để chọn ngưỡng, và không thay đổi ngưỡng production.

Sau khi tải ảnh bằng các lệnh ở trên, chạy từ PowerShell tại thư mục gốc repo:

```powershell
New-Item -ItemType Directory -Force .\src\backend\target\film-scans | Out-Null
docker cp filmcontest-ai-module:/tmp/film-scan-images/. .\src\backend\target\film-scans
$repoPath = (Resolve-Path .).Path
docker run --rm --mount "type=bind,source=$repoPath,target=/workspace" -w /workspace/src/backend maven:3.9-eclipse-temurin-17 mvn --batch-mode --no-transfer-progress "-Dtest=PerceptualDuplicateRealScanBenchmarkTest" "-Dfilm.scan.dataset.dir=/workspace/src/backend/target/film-scans" "-Dfilm.scan.hard-negative.pairs=/workspace/ai-module/evaluation/perceptual-duplicate-hard-negatives.csv" "-Dperceptual.benchmark.output=/workspace/ai-module/evaluation" test
```

Test yêu cầu đúng 44 ảnh trong thư mục `src/backend/target/film-scans`; nó ghi score từng cặp vào `ai-module/evaluation/perceptual-duplicate-real-film-pairs.csv`.
