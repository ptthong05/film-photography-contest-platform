package com.example.backend.dto;

public record AdminAiContestAnalyticsResponse(
        String contestId,
        long analyses,
        long completed,
        long errors,
        long possibleDuplicates,
        long aiGeneratedFlags,
        Double averageAiScore) {
}
