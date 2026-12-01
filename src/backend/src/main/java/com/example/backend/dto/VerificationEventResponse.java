package com.example.backend.dto;

import com.example.backend.entity.VerificationEvent;
import com.example.backend.enums.*;

import java.time.Instant;

public record VerificationEventResponse(
        String id,
        String actorId,
        Role actorRole,
        String action,
        String reason,
        SubmissionStatus fromStatus,
        SubmissionStatus toStatus,
        EvidenceState fromEvidence,
        EvidenceState toEvidence,
        String aiState,
        Instant createdAt,
        String evidencePath,
        Boolean aiDuplicate,
        Boolean aiGenerated) {
    public static VerificationEventResponse from(VerificationEvent e) {
        return new VerificationEventResponse(
                e.getId(),
                e.getActorId(),
                e.getActorRole(),
                e.getAction(),
                e.getReason(),
                e.getFromStatus(),
                e.getToStatus(),
                e.getFromEvidence(),
                e.getToEvidence(),
                e.getAiState(),
                e.getCreatedAt(),
                e.getEvidencePublicId() == null
                        ? null
                        : "/api/submissions/"
                                + e.getSubmission().getId()
                                + "/verification-history/"
                                + e.getId()
                                + "/evidence",
                e.getAiDuplicate(),
                e.getAiGenerated());
    }
}
