# Administrator Guide

## 1. Overview
The Administrator (`ADMIN`) manages staff/judge accounts, system branding & public CMS pages, AI thresholds & connectivity, workshops/events with Gmail SMTP delivery, and system-wide logs/broadcast messages.

## 2. Main Functions
- **Dashboard & AI Insights (`dashboard`):** Monitor platform metrics and real-time AI verification analytics (`AiInsightsPanel`).
- **User Management (`users`):** Create accounts for `ADMIN`, `ORGANIZER`, and `JUDGE` (Admin **cannot** create `PARTICIPANT` accounts), lock/unlock accounts, and track first-login password change status (`mustChangePassword`).
- **Contest & Submission Monitoring (`contests`, `submissions`):** Read-only oversight of contests and AI-verified submissions.
- **Event Management & Gmail SMTP (`events`):** Create/edit events (`Workshop`, `Photowalk`, `Triển lãm`, `Gala trao giải`) with date/time slots, Vietnam location selectors, detailed schedules, and Gmail SMTP sender email + App Password settings for confirmation emails.
- **Award Archive (`archive`):** View archived Top 4 winning submissions across all published contests.
- **AI Configuration (`ai-settings`):** Configure pHash duplicate threshold (default 90%), ViT deepfake threshold (default 70%), CLIP tag limits, `autoApproveWhenClean`, and connect/disconnect the Python AI module.
- **System Settings & CMS (`settings`):** Configure platform name, logo, support email, pagination/timezone defaults, and edit public content pages (About, Terms, Privacy Policy, Contact, Guide).
- **Activity Logs & Broadcast Messages (`logs`):** Review system activity logs and broadcast notifications directly to the notification bells of Admin, Organizer, Judge, and Participant portals.
- **Profile (`profile`):** Manage administrator credentials and profile details.

## 3. Operational Notes
- Tables and lists use unified `15 items/page` pagination (`PAGE_SIZE = 15`).
- Saving system or CMS settings persists to MySQL (`system_settings`) and updates Home and all role portals immediately.
