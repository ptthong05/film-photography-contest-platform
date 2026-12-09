package com.example.backend.dto;

import com.example.backend.enums.AdvancementDecision;

import java.time.Instant;

/** Một dòng lịch sử quyết định chuyển vòng */
public record AdvancementDecisionResponse(
        String id,
        String submissionId,
        String submissionTitle,
        String fromRoundName,
        String toRoundName,
        AdvancementDecision decision,
        Double averageScore,
        int finalizedCount,
        int recommendCount,
        String rule,
        String reason,
        String decidedByName,
        Instant decidedAt,
        /** false khi đã có quyết định mới hơn thay thế */
        boolean current
) {
}
