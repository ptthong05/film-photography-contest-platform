package com.example.backend.dto;

import com.example.backend.entity.*;
import com.example.backend.enums.SubmissionStatus;

import java.time.Instant;
import java.util.List;

public record SubmissionResponse(
        String id,
        String code,
        String contestId,
        String contestTitle,
        String participantId,
        String authorName,
        String authorEmail,
        String title,
        String description,
        String category,
        String frameId,
        List<String> imageUrls,
        List<String> thumbnailUrls,
        List<String> negativeUrls,
        String contactSheetUrl,
        FilmMetadata metadata,
        SubmissionStatus status,
        String rejectionReason,
        Object aiVerification,
        Double totalScore,
        String prizeRank,
        boolean resultPublished,
        Instant submittedAt,
        String reviewedBy,
        Instant reviewedAt,
        long version) {
    public static SubmissionResponse from(Submission s) {
        String rawId = s.getId();
        String shortId = rawId != null && rawId.length() > 8 ? rawId.substring(0, 8) : String.valueOf(rawId);
        return new SubmissionResponse(
                rawId,
                "SUB-" + shortId,
                s.getContestId(),
                null,
                s.getParticipantId(),
                null,
                null,
                s.getTitle(),
                s.getDescription(),
                s.getCategory(),
                s.getFrame() == null ? null : s.getFrame().getId(),
                List.of(s.getImageUrl()),
                List.of(s.getImageUrl()),
                s.getNegativePublicId() == null ? List.of() : List.of("/api/submissions/" + s.getId() + "/assets/negative"),
                s.getContactSheetPublicId() == null ? null : "/api/submissions/" + s.getId() + "/assets/contact-sheet",
                s.getMetadata(),
                s.getStatus(),
                s.getRejectionReason(),
                null,
                null,
                null,
                false,
                s.getCreatedAt(),
                s.getReviewedBy(),
                s.getReviewedAt(),
                s.getVersion());
    }

    /**
     * Bản sao có bổ sung tên cuộc thi + tên/email tác giả. from() chỉ map từ entity
     * Submission (không giữ các thông tin này) nên tầng service tra thêm từ DB và
     * gắn vào response phía quản lý bằng hàm này; giá trị null được giữ nguyên.
     */
    public SubmissionResponse withContext(String contestTitle, String authorName, String authorEmail) {
        return new SubmissionResponse(
                id(),
                code(),
                contestId(),
                contestTitle != null ? contestTitle : contestTitle(),
                participantId(),
                authorName != null ? authorName : authorName(),
                authorEmail != null ? authorEmail : authorEmail(),
                title(),
                description(),
                category(),
                frameId(),
                imageUrls(),
                thumbnailUrls(),
                negativeUrls(),
                contactSheetUrl(),
                metadata(),
                status(),
                rejectionReason(),
                aiVerification(),
                totalScore(),
                prizeRank(),
                resultPublished(),
                submittedAt(),
                reviewedBy(),
                reviewedAt(),
                version());
    }
}
