package com.example.backend.dto;

public record AdminAiStatsResponse(
        long analyses,
        long queued,
        long processing,
        long completed,
        long errors,
        long possibleDuplicates,
        long aiGeneratedFlags,
        long missingAiScores) {
}
