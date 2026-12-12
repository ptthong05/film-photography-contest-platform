# Developer Guide

## 1. Overview
Technical reference for the "AI-powered Film Photography Contest Management Platform", reflecting the active architecture, APIs, and conventions.

## 2. Implemented Technology Stack
- **Frontend Web (`src/frontend`):** React 19, TypeScript, Vite 7, Tailwind CSS 4 (`lucide-react`). All public pages and 4 role portals live in a single Web SPA (`src/frontend/src/app/page.tsx`).
- **Backend API (`src/backend`):** Java 17, Spring Boot 3.3.4 (port `8081`, default profiles `demo,tv3`).
- **Database:** MySQL 8.0 (`film_photography_contest_management_db`, port `3308`, Hibernate `ddl-auto=update`) + phpMyAdmin (`8080`).
- **AI Microservice (`ai-module`):** Optional Python/FastAPI service (port `8000`, `AI_MODULE_BASE_URL`) running ONNX Runtime (`CommunityForensics-DeepfakeDet-ViT` & `CLIP`).
- **Storage & Email:** Cloudinary (`cloudinary-http44`) with local `uploads/` fallback; Gmail SMTP (`smtp.gmail.com:587`) via `spring-boot-starter-mail`.

## 3. Core Implementation Flows
1. **AI Precheck & Submission (`SubmissionPrecheckController`, `SubmissionController`):**
   - `SubmissionAiVerificationService` executes 4 synchronous layers (Java pHash, EXIF forensics, 10-field metadata consistency, and optional Python `/analyze-file`).
   - Flagged entries fail with HTTP `422`; clean entries are saved as `VERIFIED` (`reviewedBy = "AI_AUTO"`).
2. **Assignment, Single-Round Scoring & Publishing (`AssignmentController`, `JudgeController`, `ResultController`):**
   - Assignments attach to standard `"Vòng chấm 1"`; blind judging accepts `1–10` scores (`0.5` step).
   - `ResultService.publish()` assigns Top 4 (`FIRST`, `SECOND`, `THIRD`, `HONORABLE`) into `contest_results` and triggers notifications; `unpublish()` throws `409 Conflict`.
3. **Judge Articles (`ArticleController`) & SMTP Events (`EventController`):**
   - Published articles set `publishedAt = LocalDateTime.now()` and sort `publishedAt DESC, id DESC` (using `@EntityGraph(attributePaths = "contest")` + `@Transactional(readOnly = true)` under `spring.jpa.open-in-view=false`).
   - Events dispatch HTML registration emails via `EventEmailService` using dynamic Gmail SMTP settings in `system_settings`.

## 4. Security & Engineering Rules
- **JWT & Refresh Token:** 7-day access token + 30-day refresh token via `/api/auth/refresh-token`; `apiClient.ts` transparently refreshes tokens on `401`/`403`. Frontend stores tokens and user session strictly in `sessionStorage` (not `localStorage`), so closing the tab/browser clears the token and requires re-login.
- **Authorization:** Managed via `SecurityConfig.java` and `@PreAuthorize` on protected Admin, Organizer, Judge, and Participant operations.
- **Exception Handling:** Unified error payloads via `GlobalExceptionHandler` and `Tv3ExceptionHandler` (`@Order(-10)`).
