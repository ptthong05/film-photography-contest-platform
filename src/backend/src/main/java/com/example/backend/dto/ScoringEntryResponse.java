package com.example.backend.dto;

import com.example.backend.enums.PrizeRank;

import java.util.List;

/**
 * Một bài trong bảng tổng hợp điểm. averageScore là trung bình các phiếu đã chốt ở vòng muộn nhất có phiếu;
 * null khi chưa có phiếu nào (xem theo một vòng thì là trung bình ở vòng đó). ranking/prizeRank chỉ có sau khi công bố.
 */
public record ScoringEntryResponse(
        SubmissionSummaryResponse submission,
        String authorName,
        String roundId,
        String roundName,
        int assignedJudgeCount,
        int finalizedCount,
        Double averageScore,
        List<JudgeScoreResponse> judgeScores,
        Integer ranking,
        PrizeRank prizeRank,
        /** Thứ hạng trong bảng đang xem (theo vòng/category nếu có lọc), đã áp quy tắc đồng điểm; null khi chưa có điểm */
        Integer viewRank
) {
}
