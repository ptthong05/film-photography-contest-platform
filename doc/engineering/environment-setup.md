# THIẾT LẬP MÔI TRƯỜNG LÀM VIỆC (ENVIRONMENT SETUP)

Hướng dẫn cài đặt và khởi chạy môi trường phát triển cục bộ cho Nền tảng Quản lý Cuộc thi Nhiếp ảnh Phim.

## 1. Yêu cầu phần mềm cốt lõi
- **Java JDK**: v17+ và Maven (Cho Backend Spring Boot tại `src/backend`).
- **Node.js**: v18+ / v20+ và npm (Cho Frontend Web React/Vite tại `src/frontend`).
- **Docker & Docker Compose**: Chạy MySQL 8.0, phpMyAdmin và (tùy chọn) AI Module.
- **Python**: v3.10+ (Nếu chạy `ai-module` trực tiếp không qua Docker).

## 2. Chạy cơ sở dữ liệu MySQL & AI Module (Docker Compose)
Từ thư mục gốc dự án (`docker-compose.yml`):
```bash
# Khởi động MySQL (cổng 3308) và phpMyAdmin (cổng 8080)
docker compose up -d mysql phpmyadmin

# (Tùy chọn) Khởi động thêm AI Module Python FastAPI (cổng 8000)
docker compose up -d ai-module
```
- **MySQL:** `localhost:3308`, database `film_photography_contest_management_db`, user `root`, password `root`.
- **phpMyAdmin:** `http://localhost:8080`.
- **Dữ liệu mẫu:** Có thể nạp bổ sung từ `src/backend/src/main/resources/init-data.sql` nếu cần.

## 3. Khởi động Backend (`src/backend`)
1. Di chuyển vào thư mục `src/backend`.
2. Kiểm tra cấu hình trong `src/backend/src/main/resources/application.properties` (cổng `8081`, profile mặc định `demo,tv3`).
   - *(Tùy chọn)* Để kết nối AI Module nâng cao (ViT & CLIP): đặt `AI_MODULE_BASE_URL=http://localhost:8000` và `AI_MODULE_SERVICE_TOKEN=filmcontest-ai-local-token`.
   - *(Tùy chọn)* Để gửi email xác nhận sự kiện qua Gmail SMTP: đặt `MAIL_USERNAME` / `MAIL_PASSWORD` hoặc cấu hình trực tiếp trong giao diện **Admin → Quản lý sự kiện**.
   - *(Tùy chọn)* Để lưu ảnh lên Cloudinary: đặt `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (nếu bỏ trống sẽ tự lưu vào thư mục `uploads/`).
3. Chạy lệnh:
```bash
mvn spring-boot:run
```
*(Backend API chạy tại `http://localhost:8081`)*

## 4. Khởi động Frontend (`src/frontend`)
1. Di chuyển vào thư mục `src/frontend`.
2. Cài đặt thư viện (lần đầu): `npm install`.
3. Tạo file `.env` (nếu cần, tham khảo `.env.example`) với `VITE_API_URL=http://localhost:8081/api`.
4. Chạy dev server:
```bash
npm run dev
```
*(Frontend chạy tại `http://localhost:5173`)*

## 5. Khởi động AI Module thủ công (Tùy chọn thay cho Docker)
1. Di chuyển vào thư mục `ai-module`.
2. Tạo và kích hoạt môi trường ảo, cài thư viện:
```bash
python -m venv venv
pip install -r requirements.txt
```
3. Khởi động FastAPI:
```bash
uvicorn app:app --reload --port 8000
```
*(AI Module chạy tại `http://localhost:8000`, Swagger/Health tại `/health`)*
