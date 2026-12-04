package com.example.backend.dto;

import java.time.Instant;

import com.example.backend.entity.AiAnalysisResult;

public record AiAnalysisResultResponse(
        String submissionId,
        String modelName,
        String modelVersion,
        String aiModelName,
        String aiModelVersion,
        String tagModelName,
        String tagModelVersion,
        Double similarityScore,
        String matchedSubmissionId,
        String matchedSubmissionImageUrl,
        boolean possibleDuplicate,
        Boolean aiGeneratedFlag,
        Double aiDetectionScore,
        String suggestedTagsJson,
        String status,
        String errorMessage,
        Instant checkedAt) {

    public static AiAnalysisResultResponse fromEntity(AiAnalysisResult result) {
        Double score = result.getSimilarityScore();
        boolean possibleDuplicate = Boolean.TRUE.equals(result.getDuplicateFlag())
                || (score != null && score >= 0.90);
        return new AiAnalysisResultResponse(
                result.getSubmissionId(), result.getModelName(), result.getModelVersion(),
                result.getAiModelName(), result.getAiModelVersion(),
                result.getTagModelName(), result.getTagModelVersion(), score,
                result.getMatchedSubmissionId(), null, possibleDuplicate, result.getAiGeneratedFlag(),
                result.getAiDetectionScore(), result.getSuggestedTagsJson(), result.getStatus().name(),
                result.getErrorMessage(), result.getCheckedAt());
    }

    public AiAnalysisResultResponse withComparisonSubmission(String submissionId, String imageUrl) {
        return new AiAnalysisResultResponse(
                this.submissionId, modelName, modelVersion, aiModelName, aiModelVersion,
                tagModelName, tagModelVersion, similarityScore, submissionId, imageUrl,
                possibleDuplicate, aiGeneratedFlag, aiDetectionScore, suggestedTagsJson, status,
                errorMessage, checkedAt);
    }
}
