# Participant Guide (Film Photographer)

## 1. Overview
Participants (`PARTICIPANT`) use the Web SPA portal to explore contests, manage film rolls/frames, submit analog photos through automated AI precheck, and track published results. *(There is no separate mobile app.)*

## 2. Main Functions
- **Registration & Contests (`contests`, `my-registrations`):**
  - Self-register on Home and explore contests filtered by `Upcoming`, `Ongoing`, and `Ended`.
  - Submit contest registrations (cancellable while `PENDING`). Once approved by the Organizer, the action changes to **Submit Entry**.
- **Film Roll & Frame Management (`film-roll`):** Track film rolls (`Film Brand`, `Film Stock`, `Camera`, `Lens`, `ISO`, `Format`, `Lab`) and frame scans to attach quickly when submitting.
- **Submit Photographs & AI Precheck (`submit`):**
  - Select an approved contest, upload the film scan (up to 20 MB), optionally attach a negative proof image, and provide all 10 analog metadata fields.
  - Live precheck (`/api/submissions/precheck`) runs duplicate pHash, EXIF forensics, metadata consistency, and optional Deepfake ViT checks.
  - If any AI/metadata rule fails, errors appear inline and the submit button remains hidden until resolved. Valid submissions are auto-approved (`VERIFIED`).
- **My Entries & Results (`my-entries`, `results`):** Filter entries (`All`, `Approved`, `Scored`), inspect contest details, and view the winner celebration notice when Top 4 results are published.
- **Messages & Profile (`messages`, `profile`):** Read notification bell updates, update personal info, and change passwords.
