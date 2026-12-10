package com.example.backend.dto;

import java.time.Instant;
import java.util.List;

import com.example.backend.entity.AiAnalysisResult;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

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
        List<String> flagReasons,
        String status,
        String errorMessage,
        Instant checkedAt) {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    public static AiAnalysisResultResponse fromEntity(AiAnalysisResult result) {
        Double score = result.getSimilarityScore();
        boolean possibleDuplicate = Boolean.TRUE.equals(result.getDuplicateFlag())
                || (score != null && score >= 0.90);
        return new AiAnalysisResultResponse(
                result.getSubmissionId(), result.getModelName(), result.getModelVersion(),
                result.getAiModelName(), result.getAiModelVersion(),
                result.getTagModelName(), result.getTagModelVersion(), score,
                result.getMatchedSubmissionId(), null, possibleDuplicate, result.getAiGeneratedFlag(),
                result.getAiDetectionScore(), result.getSuggestedTagsJson(),
                parseReasons(result.getFlagReasonsJson()),
                result.getStatus().name(),
                result.getErrorMessage(), result.getCheckedAt());
    }

    public AiAnalysisResultResponse withComparisonSubmission(String submissionId, String imageUrl) {
        return new AiAnalysisResultResponse(
                this.submissionId, modelName, modelVersion, aiModelName, aiModelVersion,
                tagModelName, tagModelVersion, similarityScore, submissionId, imageUrl,
                possibleDuplicate, aiGeneratedFlag, aiDetectionScore, suggestedTagsJson,
                flagReasons, status, errorMessage, checkedAt);
    }

    private static List<String> parseReasons(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            List<String> list = MAPPER.readValue(json, new TypeReference<>() {});
            return list == null ? List.of() : list;
        } catch (Exception ex) {
            return List.of();
        }
    }
}
