# TIÊU CHUẨN LẬP TRÌNH (CODING STANDARDS)

Để duy trì mã nguồn sạch và đồng bộ cho Nền tảng Cuộc thi Nhiếp ảnh Phim, các thành viên phát triển tuân thủ các quy chuẩn sau:

## 1. Naming Conventions (Quy tắc đặt tên)
- **Biến và Hàm (Variables/Functions):** Dùng `camelCase` (VD: `createSubmission()`, `loadAllScorings()`).
- **Lớp, Interface và Component (Classes/Interfaces/React Components):** Dùng `PascalCase` (VD: `SubmissionController`, `JudgeArticlesView.tsx`).
- **Hằng số (Constants):** Dùng `UPPER_SNAKE_CASE` (VD: `DEFAULT_PAGE_SIZE`, `MAX_COVER_BYTES`).
- **Tên File:**
  - Frontend (React + TypeScript): `PascalCase.tsx` cho Component/View, `camelCase.ts` cho service/utils/types.
  - Backend (Java): `PascalCase.java`.
  - AI Module (Python): `snake_case.py`.

## 2. Frontend (`src/frontend` — React 19 + Vite + TypeScript + Tailwind CSS 4)
- **Component & Hooks:** Viết bằng Functional Component và React Hooks (`useState`, `useEffect`, `useMemo`, `useCallback`, custom hook `useFetch`). Không dùng Class Component.
- **Styling:** Sử dụng utility classes của Tailwind CSS 4 và design tokens trong `src/frontend/src/app/globals.css`.
- **Quản lý State & API:** State cục bộ kết hợp React Hooks, `sessionStorage` cho phiên đăng nhập/JWT (tự xóa khi đóng tab/trình duyệt để bắt buộc đăng nhập lại ở lần mở web sau), `localStorage` chỉ cho cache cấu hình giao diện không nhạy cảm, Custom Events (`filmcontest:articles-updated`, `filmcontest:published-results-updated`, `filmcontest:submissions-updated`, ...) và lớp `request()` tập trung tại `src/frontend/src/services/apiClient.ts` (tự đính kèm Bearer JWT và tự gọi `/api/auth/refresh-token` khi gặp `401`/`403`).

## 3. Backend (`src/backend` — Spring Boot 3 / Java 17)
- **Kiến trúc phân tầng:** Tuân thủ cấu trúc `Controller` → `Service` → `Repository` cùng `DTO` và `Entity` tách biệt (validation đặt ở DTO/Service).
- **Transaction & Fetch:** Vì `spring.jpa.open-in-view=false`, mọi service đọc/ghi quan hệ `LAZY` phải khai báo `@Transactional` / `@Transactional(readOnly = true)` hoặc `@EntityGraph` ở Repository.
- **Xử lý lỗi tập trung:** Dùng `GlobalExceptionHandler` và `Tv3ExceptionHandler` (`@Order(-10)` cho ngoại lệ `Tv3Exception` và lỗi validation/upload) để trả JSON lỗi đồng nhất; không để exception thô lọt ra response.
- **Bảo mật:** Cấu hình tại `SecurityConfig.java` kết hợp `@PreAuthorize` trên các route quản trị và thao tác nhạy cảm (`/api/admin/**`, `/api/organizer/**`, `/api/judge/**`, `/api/participant/**`, ghi/xoá bài viết, công bố kết quả).

## 4. AI Module (`ai-module` — Python FastAPI)
- Tuân thủ chuẩn **PEP 8** và viết Type Hints đầy đủ cho hàm, Pydantic model và FastAPI route (`app.py`, `tagging.py`).
- Xác thực request nội bộ bằng header `Authorization: Bearer <AI_MODULE_SERVICE_TOKEN>` (so sánh constant-time với `hmac.compare_digest`).
