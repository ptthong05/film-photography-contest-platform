package com.example.backend.dto;

import com.example.backend.enums.PrizeRank;

import java.time.Instant;
import java.util.List;

/**
 * Kết quả một bài của thí sinh sau khi cuộc thi công bố: hạng, điểm, giải, điểm trung bình từng tiêu chí và nhận xét.
 * Giám khảo được ẩn danh ("Giám khảo 1"…); ghi chú riêng của giám khảo không bao giờ trả về.
 */
public record ParticipantResultResponse(
        String contestId,
        String contestTitle,
        Instant publishedAt,
        String submissionId,
        String code,
        String title,
        String category,
        String imageUrl,
        /** null khi bài chưa có phiếu chấm chính thức nên không được xếp hạng */
        Integer ranking,
        Double averageScore,
        PrizeRank prizeRank,
        String roundName,
        List<CriterionFeedback> criteria,
        List<JudgeFeedback> judgeFeedback
) {
    public record CriterionFeedback(String name, double maxScore, double weight, Double averageScore) {
    }

    public record JudgeFeedback(String judgeLabel, double totalScore, String comment) {
    }
}
