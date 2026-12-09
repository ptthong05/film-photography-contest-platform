package com.example.backend.dto;

import com.example.backend.enums.AdvancementDecision;

/** Một bài ở vòng đang xét: điểm, số phiếu, có đủ điều kiện xét không và quyết định hiện hành (nếu có) */
public record AdvancementCandidateResponse(
        String submissionId,
        String code,
        String title,
        String category,
        String imageUrl,
        Double averageScore,
        int finalizedCount,
        int assignedJudgeCount,
        int recommendCount,
        boolean eligible,
        /** null khi eligible */
        String ineligibleReason,
        AdvancementDecision currentDecision,
        String currentToRoundName
) {
}
