# AI INTEGRATION GUIDE

## 1. Introduction
This guide describes how the Java Backend integrates internal authenticity checks with the optional Python AI Microservice (`ai-module`, port `8000`) during submission precheck and final submission.

## 2. Synchronous 4-Layer Gate (`SubmissionAiVerificationService`)
On `POST /api/submissions/precheck` or `POST /api/submissions` (active profile `tv3`), the backend runs:
1. **Duplicate Detection (Java — `PerceptualDuplicateService`):** Computes DCT perceptual hashes and checks similarity against existing entries (default threshold `90%`).
2. **EXIF & Forensics (Java — `ImageForensicsService`):** Inspects EXIF/XMP metadata for digital camera or AI software signatures.
3. **Metadata Consistency (Java — `MetadataConsistencyService`):** Validates all 10 analog metadata fields and matches linked `FilmRoll` / `Frame` data.
4. **Deepfake ViT & CLIP Tagging (Python — `AiModuleClient`):** If `AI_MODULE_BASE_URL` is configured and not disconnected by Admin, sends multipart image data to the Python service.

## 3. Backend ↔ AI Module Endpoints
- **Primary Synchronous Multipart Endpoint:** `POST http://localhost:8000/analyze-file`
- **Fallback URL-based Endpoint:** `POST http://localhost:8000/analyze` (`AiModuleAnalysisService.java`)
- **Health Check:** `GET http://localhost:8000/health` (`AdminAiStatusService`)
- **Auth Header:** `Authorization: Bearer <AI_MODULE_SERVICE_TOKEN>`

### Example Response from `ai-module/app.py`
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
> **Note:** The Python module returns probability scores (`aiFlags.aiConfidenceScore`) and CLIP tag suggestions; Java enforces configurable thresholds from `AiConfigService` (default `generatedConfidence = 70%`).

## 4. Backend Outcome Handling
- **If any rule triggers:** `SubmissionService` throws `Tv3Exception` (HTTP `422`), blocking submission immediately with actionable error details so the participant must fix or replace the photo—there is no Organizer manual-override queue for flagged photos.
- **If all checks pass:** The entry is persisted directly as `SubmissionStatus.VERIFIED` (`reviewedBy = "AI_AUTO"`), analysis metrics are saved to `ai_analysis_results`, and Organizer notifications are synced.
