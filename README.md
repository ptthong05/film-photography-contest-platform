# AI-powered Film Photography Contest Management Platform
**Vietnamese:** Nền tảng tổ chức và quản lý cuộc thi nhiếp ảnh phim tích hợp trí tuệ nhân tạo

## Overview
A comprehensive web platform for managing film photography contests. It digitizes end-to-end contest operations, validates analog metadata (`filmBrand`, `filmStock`, `camera`, `lens`, `iso`, `format`, `frameNumber`, `developingLab`, `scanningSpecs`, optional film roll/frame linking), enforces synchronous AI-assisted authenticity checks, supports blind single-round judging, publishes official Top 4 awards (`FIRST`, `SECOND`, `THIRD`, `HONORABLE`) into the digital archive/home exhibition, manages workshops/events with Gmail SMTP ticket emails, and lets judges publish spotlight articles on the Home News portal.

## Key Features
- **Public Home & Content Portals:** Contests discovery, Winning Photos exhibition, Leaderboard, Events & Workshop registration (with HTML email confirmation), Articles & News spotlight (`Bài viết tâm điểm`), Global Search, Legal/Contact CMS pages, and 15-item pagination.
- **Contest Planning & Operations (Organizer):** 5-step contest creation/duplication, registration approval (`PENDING` -> `APPROVED`/`REJECTED` + bulk approve), blind judge assignment, single-round scoring tracking, permanent official result publication (Top 4 auto-archived, cannot be unpublished), and contest statistics reports.
- **Film Submission & Precheck (Participant):** Film roll & frame management (`FilmRollTab`), contest registration tracking, synchronous pre-submission AI precheck (`/api/submissions/precheck`), negative proof upload, result celebration modal, and account/notification preferences.
- **AI-assisted Verification:** Synchronous 4-layer gate combining Java-side Perceptual Hashing (`PerceptualDuplicateService`), image forensics (`ImageForensicsService`), 10-field analog metadata consistency (`MetadataConsistencyService`), and optional Python AI microservice (`CommunityForensics-DeepfakeDet-ViT` deepfake detection + `openai/clip-vit-base-patch32` zero-shot tagging). Clean entries are auto-verified (`VERIFIED`, `reviewedBy = "AI_AUTO"`); flagged entries are blocked at submission (HTTP 422).
- **Judging & Articles (Judge):** Blind evaluation (`1–10` score, `0.5` step) on assigned entries, published results history, Top 4 archive view, and article authoring/publishing (`JudgeArticlesView`) with automatic Home News Spotlight promotion.
- **Administration & CMS (Admin):** Account management (`ADMIN`, `ORGANIZER`, `JUDGE` creation with forced first-login password change; no `PARTICIPANT` creation), read-only contest/submission monitoring, Event & Gmail SMTP configuration, AI threshold/connection controls, dynamic `SystemConfig` branding & legal/contact CMS, activity logs, and broadcast messages.

## System Roles
- **Administrator:** Manage staff/judge accounts, system branding & legal CMS, events/SMTP, AI configuration/analytics, logs, and broadcast notifications.
- **Contest Organizer:** Create/manage contests, approve registrations, monitor AI-verified entries, assign judges, and publish final Top 4 results.
- **Judge:** Score assigned submissions blindly, inspect final contest results/archives, and write/publish professional articles to Home News.
- **Participant:** Register for contests, manage film rolls/frames, run AI precheck and submit analog entries, and track published results.

## Technology Stack
- **Frontend:** React 19 + TypeScript + Vite 7 + Tailwind CSS 4 (`src/frontend`)
- **Backend:** Java 17 + Spring Boot 3.3.4 (`src/backend`, port `8081`, default profiles `demo,tv3`)
- **Database:** MySQL 8.0 (`film_photography_contest_management_db`, port `3308`, Hibernate `ddl-auto=update` + SQL patches) + phpMyAdmin (`8080`)
- **AI Microservice (Optional):** Python 3.10+ + FastAPI + ONNX Runtime (`CommunityForensics-DeepfakeDet-ViT` & `CLIP`, port `8000`)
- **Media & Email:** Cloudinary (with local `uploads/` fallback) & Gmail SMTP (`smtp.gmail.com:587`)
