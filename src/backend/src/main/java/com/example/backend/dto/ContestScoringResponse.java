package com.example.backend.dto;

import java.time.Instant;
import java.util.List;

/**
 * Bảng tổng hợp điểm của một cuộc thi cho ban tổ chức, xếp theo điểm trung bình giảm dần.
 * publishedAt / publicationId là của lần công bố đang hiệu lực; null khi chưa công bố hoặc đã thu hồi.
 */
public record ContestScoringResponse(
        String contestId,
        String contestTitle,
        boolean published,
        Instant publishedAt,
        String publicationId,
        PrizeStructureResponse prizeStructure,
        List<ScoringEntryResponse> entries
) {
}
