package com.example.backend.entity;

import java.time.Instant;

import com.example.backend.enums.AiAnalysisStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

@Entity
@Table(name = "ai_analysis_results", indexes = {
        @Index(name = "idx_ai_analysis_submission", columnList = "submission_id, checked_at"),
        @Index(name = "idx_ai_analysis_contest", columnList = "contest_id, status")
})
public class AiAnalysisResult extends BaseEntity {

    @Column(name = "submission_id", nullable = false, length = 36)
    private String submissionId;

    @Column(name = "contest_id", nullable = false, length = 128)
    private String contestId;

    @Column(name = "model_name", nullable = false, length = 80)
    private String modelName;

    @Column(name = "model_version", nullable = false, length = 40)
    private String modelVersion;

    @Column(name = "ai_model_name", length = 80)
    private String aiModelName;

    @Column(name = "ai_model_version", length = 40)
    private String aiModelVersion;

    @Column(name = "tag_model_name", length = 120)
    private String tagModelName;

    @Column(name = "tag_model_version", length = 64)
    private String tagModelVersion;

    @Column(name = "perceptual_hash", length = 16)
    private String perceptualHash;

    @Column(name = "similarity_score")
    private Double similarityScore;

    @Column(name = "matched_submission_id", length = 36)
    private String matchedSubmissionId;

    @Column(name = "duplicate_flag")
    private Boolean duplicateFlag;

    @Column(name = "ai_generated_flag")
    private Boolean aiGeneratedFlag;

    @Column(name = "ai_detection_score")
    private Double aiDetectionScore;

    @Column(name = "suggested_tags_json", columnDefinition = "TEXT")
    private String suggestedTagsJson = "[]";

    @Column(name = "flag_reasons_json", columnDefinition = "TEXT")
    private String flagReasonsJson = "[]";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AiAnalysisStatus status;

    @Column(name = "error_message", length = 500)
    private String errorMessage;

    @Column(name = "checked_at", nullable = false)
    private Instant checkedAt;

    public String getSubmissionId() { return submissionId; }
    public void setSubmissionId(String submissionId) { this.submissionId = submissionId; }
    public String getContestId() { return contestId; }
    public void setContestId(String contestId) { this.contestId = contestId; }
    public String getModelName() { return modelName; }
    public void setModelName(String modelName) { this.modelName = modelName; }
    public String getModelVersion() { return modelVersion; }
    public void setModelVersion(String modelVersion) { this.modelVersion = modelVersion; }
    public String getAiModelName() { return aiModelName; }
    public void setAiModelName(String aiModelName) { this.aiModelName = aiModelName; }
    public String getAiModelVersion() { return aiModelVersion; }
    public void setAiModelVersion(String aiModelVersion) { this.aiModelVersion = aiModelVersion; }
    public String getTagModelName() { return tagModelName; }
    public void setTagModelName(String tagModelName) { this.tagModelName = tagModelName; }
    public String getTagModelVersion() { return tagModelVersion; }
    public void setTagModelVersion(String tagModelVersion) { this.tagModelVersion = tagModelVersion; }
    public String getPerceptualHash() { return perceptualHash; }
    public void setPerceptualHash(String perceptualHash) { this.perceptualHash = perceptualHash; }
    public Double getSimilarityScore() { return similarityScore; }
    public void setSimilarityScore(Double similarityScore) { this.similarityScore = similarityScore; }
    public String getMatchedSubmissionId() { return matchedSubmissionId; }
    public void setMatchedSubmissionId(String matchedSubmissionId) { this.matchedSubmissionId = matchedSubmissionId; }
    public Boolean getDuplicateFlag() { return duplicateFlag; }
    public void setDuplicateFlag(Boolean duplicateFlag) { this.duplicateFlag = duplicateFlag; }
    public Boolean getAiGeneratedFlag() { return aiGeneratedFlag; }
    public void setAiGeneratedFlag(Boolean aiGeneratedFlag) { this.aiGeneratedFlag = aiGeneratedFlag; }
    public Double getAiDetectionScore() { return aiDetectionScore; }
    public void setAiDetectionScore(Double aiDetectionScore) { this.aiDetectionScore = aiDetectionScore; }
    public String getSuggestedTagsJson() { return suggestedTagsJson; }
    public void setSuggestedTagsJson(String suggestedTagsJson) { this.suggestedTagsJson = suggestedTagsJson; }
    public String getFlagReasonsJson() { return flagReasonsJson; }
    public void setFlagReasonsJson(String flagReasonsJson) { this.flagReasonsJson = flagReasonsJson; }
    public AiAnalysisStatus getStatus() { return status; }
    public void setStatus(AiAnalysisStatus status) { this.status = status; }
    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }
    public Instant getCheckedAt() { return checkedAt; }
    public void setCheckedAt(Instant checkedAt) { this.checkedAt = checkedAt; }
}
