# QUY TRÌNH QUẢN LÝ MÃ NGUỒN (GIT WORKFLOW)

Dự án áp dụng mô hình **Gitflow** rút gọn kết hợp kiểm tra CI tự động trên GitHub Actions (`.github/workflows/pull-request-checks.yml`).

## 1. Các nhánh chính (Main Branches)
- `main`: Chứa mã nguồn ổn định đã được kiểm thử và sẵn sàng triển khai Production.
- `develop`: Nhánh tích hợp chính (Integration branch). Các tính năng/sửa lỗi sau khi hoàn tất được hợp nhất vào nhánh này trước khi đưa lên `main`.

## 2. Các nhánh phụ (Supporting Branches)
Khi phát triển tính năng hoặc sửa lỗi, tạo nhánh từ `develop` (hoặc `main` đối với hotfix khẩn cấp).
- **Quy ước đặt tên phổ biến trong dự án:** `<nhóm>/<mô-tả-ngắn>` (có thể kèm mã task nếu có), ví dụ:
  - `feature/admin-ui`, `feature/backend-tv2`, `feature/AI-123-image-similarity`
  - `ui/home_auth`, `ui/judge`, `ui/organizer`, `ui/participant`, `ui/admin`
  - `auth/user`, `ci/fix-main-push-checks`, `bugfix/...`, `hotfix/...`

## 3. Quy trình Commit & Kiểm tra trước khi Push
Khuyến khích sử dụng commit message rõ nghĩa (ưu tiên chuẩn Conventional Commits như `feat:`, `fix:`, `docs:`, `refactor:`, `chore:`):
- `feat: add judge spotlight article publishing`
- `fix: resolve LazyInitializationException on public articles API`
- `docs: synchronize documentation with current codebase`

Trước khi push hoặc tạo Pull Request, cần chạy kiểm tra cục bộ:
- Backend (`src/backend`): `mvn test`
- Frontend (`src/frontend`): `npm run build` và `npm run lint`
- Định dạng dòng/khoảng trắng: `git diff --check`

## 4. Quy trình Pull Request (PR) & CI
1. Push nhánh làm việc lên GitHub và tạo Pull Request trỏ vào `develop` (hoặc `main`).
2. Đảm bảo workflow CI `.github/workflows/pull-request-checks.yml` chạy qua toàn bộ bước build/test/lint.
3. Thực hiện review mã nguồn trước khi merge để giữ lịch sử nhánh `develop` và `main` sạch và ổn định.
