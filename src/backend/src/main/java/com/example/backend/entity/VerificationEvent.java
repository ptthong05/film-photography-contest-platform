package com.example.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(
        name = "verification_events",
        indexes =
                @Index(
                        name = "ix_verification_submission",
                        columnList = "submission_id,created_at"))
public class VerificationEvent extends BaseEntity {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "submission_id", nullable = false)
    private Submission submission;

    @Column(nullable = false, length = 128)
    private String actorId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private com.example.backend.enums.Role actorRole;

    @Column(nullable = false, length = 32)
    private String action;

    @Column(nullable = false, length = 1000)
    private String reason;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private com.example.backend.enums.SubmissionStatus fromStatus;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private com.example.backend.enums.SubmissionStatus toStatus;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private com.example.backend.enums.EvidenceState fromEvidence;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private com.example.backend.enums.EvidenceState toEvidence;

    @Column(nullable = false, length = 24)
    private String aiState;

    // Snapshot nullable: null là chưa có kết luận, không được suy thành false.
    private Boolean aiDuplicate;
    private Boolean aiGenerated;

    public Boolean getAiDuplicate() { return aiDuplicate; }
    public void setAiDuplicate(Boolean value) { aiDuplicate = value; }
    public Boolean getAiGenerated() { return aiGenerated; }
    public void setAiGenerated(Boolean value) { aiGenerated = value; }

    @Column(length = 255)
    private String evidencePublicId;

    public Submission getSubmission() {
        return submission;
    }

    public void setSubmission(Submission v) {
        submission = v;
    }

    public String getActorId() {
        return actorId;
    }

    public void setActorId(String v) {
        actorId = v;
    }

    public com.example.backend.enums.Role getActorRole() {
        return actorRole;
    }

    public void setActorRole(com.example.backend.enums.Role v) {
        actorRole = v;
    }

    public String getAction() {
        return action;
    }

    public void setAction(String v) {
        action = v;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String v) {
        reason = v;
    }

    public com.example.backend.enums.SubmissionStatus getFromStatus() {
        return fromStatus;
    }

    public void setFromStatus(com.example.backend.enums.SubmissionStatus v) {
        fromStatus = v;
    }

    public com.example.backend.enums.SubmissionStatus getToStatus() {
        return toStatus;
    }

    public void setToStatus(com.example.backend.enums.SubmissionStatus v) {
        toStatus = v;
    }

    public com.example.backend.enums.EvidenceState getFromEvidence() {
        return fromEvidence;
    }

    public void setFromEvidence(com.example.backend.enums.EvidenceState v) {
        fromEvidence = v;
    }

    public com.example.backend.enums.EvidenceState getToEvidence() {
        return toEvidence;
    }

    public void setToEvidence(com.example.backend.enums.EvidenceState v) {
        toEvidence = v;
    }

    public String getAiState() {
        return aiState;
    }

    public void setAiState(String v) {
        aiState = v;
    }

    public String getEvidencePublicId() {
        return evidencePublicId;
    }

    public void setEvidencePublicId(String v) {
        evidencePublicId = v;
    }
}
