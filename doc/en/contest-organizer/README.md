# Contest Organizer Guide

## 1. Overview
The Contest Organizer (`ORGANIZER`) manages contest setup, participant registration approvals, blind judge assignments, and permanent Top 4 result publication.

## 2. Main Functions
- **Overview & Reports (`OVERVIEW`, `REPORTS`):** Monitor contest KPIs and bar charts of contest/submission volume.
- **Contest Management (`CONTESTS`):** Create contests via a 5-step wizard or duplicate an existing contest (`duplicateContest`), upload cover banners (`PNG`/`JPG`/`WebP` up to 5 MB) or specify image URLs, configure default schedules starting from creation date, judging criteria, and prizes.
- **Participant Registrations (`PARTICIPANTS`):** Review registration requests (`APPROVED` / `REJECTED`) individually or via **Approve All**. Only approved participants may submit entries to a contest.
- **Submission Management (`SUBMISSIONS`):** Read-only view of entries that passed automatic AI verification (`VERIFIED`).
  - *Note:* Manual Organizer review/flag override UI is removed; entries failing AI rules are blocked at submission time on the Participant portal.
- **Judges & Assignments (`JUDGES`, `ASSIGNMENTS`):** Assign judges using `ALL_JUDGE_ALL`, `EQUAL`, or `SPECIALTY` modes into the single standard judging round (`"Vòng chấm 1"`).
- **Scoring & Publishing (`SCORING_PUBLISH`):** Track judge scores and comments. Use the inline publish confirmation buttons to:
  - Publicly release official scores to Participants & Judges.
  - Automatically archive **Top 4** (`FIRST`, `SECOND`, `THIRD`, `HONORABLE`) into the Archive, Home Winning Photos exhibition, and Home Leaderboard.
  - Once published, the status locks to **Đã công bố** and **cannot be unpublished** (`409 Conflict`).
- **Archive, Messages & Profile (`ARCHIVE`, `MESSAGES`, `PROFILE`):** Browse archived winners, view notification bell deep-links/messages, and manage profile settings (first-login password change enforced).
