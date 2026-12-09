package com.example.backend.dto;

import java.util.List;

/** GET /api/contests/{id}/rounds/{roundId}/advancement */
public record AdvancementOverviewResponse(
        String fromRoundId,
        String fromRoundName,
        /** Vòng kế tiếp; null khi đây là vòng cuối (cần tạo vòng mới trước khi chuyển vòng) */
        String nextRoundId,
        String nextRoundName,
        int eligibleCount,
        List<AdvancementCandidateResponse> candidates
) {
}
