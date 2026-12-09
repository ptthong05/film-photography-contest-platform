package com.example.backend.dto;

import java.time.LocalDateTime;
import java.util.List;

/**
 * GET /api/contests/{id}/results/readiness — điều kiện công bố: vòng cuối có phân công, mọi phiếu được giao ở vòng cuối
 * đã gửi chính thức (không còn nháp, không còn thiếu) và có ít nhất một bài có điểm. issues rỗng khi ready = true.
 */
public record PublishReadinessResponse(
        boolean ready,
        String finalRoundId,
        String finalRoundName,
        LocalDateTime finalRoundEnd,
        boolean finalRoundEnded,
        int assignedEvaluations,
        int finalizedEvaluations,
        int draftEvaluations,
        int missingEvaluations,
        int scoredSubmissions,
        List<String> issues
) {
}
