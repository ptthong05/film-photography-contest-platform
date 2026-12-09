package com.example.backend.entity;

import com.example.backend.enums.AdvancementDecision;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;

/**
 * Một quyết định qua vòng / dừng ở vòng cho một bài. Không sửa bản ghi cũ: quyết định lại tạo bản ghi mới
 * và bản ghi trước mất currentKey, nên toàn bộ lịch sử quyết định được giữ.
 */
@Entity
@Table(
        name = "round_advancements",
        indexes = {
                @Index(name = "idx_advancement_contest", columnList = "contest_id"),
                @Index(name = "idx_advancement_to_round", columnList = "to_round_id")
        },
        // Mỗi (vòng, bài) chỉ có một quyết định hiện hành; currentKey = null ở các quyết định đã bị thay
        uniqueConstraints = @UniqueConstraint(name = "uk_advancement_decision", columnNames = "current_key"))
public class RoundAdvancement extends BaseEntity {

    @Column(nullable = false)
    private Long contestId;

    @Column(nullable = false)
    private Long fromRoundId;

    @Column(nullable = false)
    private Long toRoundId;

    @Column(nullable = false, length = 36)
    private String submissionId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private AdvancementDecision decision;

    /** Điểm trung bình ở vòng xét tại thời điểm quyết định */
    private Double averageScore;

    @Column(nullable = false)
    private int finalizedCount;

    @Column(nullable = false)
    private int recommendCount;

    /** Cách chọn: MANUAL / TOP_N / MIN_SCORE kèm tham số, để đọc lại lịch sử */
    @Column(nullable = false, length = 60)
    private String rule;

    @Column(length = 500)
    private String reason;

    @Column(nullable = false, length = 36)
    private String decidedBy;

    @Column(nullable = false)
    private Instant decidedAt;

    @Column(length = 80)
    private String currentKey;

    public static String keyOf(Long fromRoundId, String submissionId) {
        return fromRoundId + ":" + submissionId;
    }

    public boolean isCurrent() {
        return currentKey != null;
    }

    public Long getContestId() { return contestId; }
    public void setContestId(Long contestId) { this.contestId = contestId; }
    public Long getFromRoundId() { return fromRoundId; }
    public void setFromRoundId(Long fromRoundId) { this.fromRoundId = fromRoundId; }
    public Long getToRoundId() { return toRoundId; }
    public void setToRoundId(Long toRoundId) { this.toRoundId = toRoundId; }
    public String getSubmissionId() { return submissionId; }
    public void setSubmissionId(String submissionId) { this.submissionId = submissionId; }
    public AdvancementDecision getDecision() { return decision; }
    public void setDecision(AdvancementDecision decision) { this.decision = decision; }
    public Double getAverageScore() { return averageScore; }
    public void setAverageScore(Double averageScore) { this.averageScore = averageScore; }
    public int getFinalizedCount() { return finalizedCount; }
    public void setFinalizedCount(int finalizedCount) { this.finalizedCount = finalizedCount; }
    public int getRecommendCount() { return recommendCount; }
    public void setRecommendCount(int recommendCount) { this.recommendCount = recommendCount; }
    public String getRule() { return rule; }
    public void setRule(String rule) { this.rule = rule; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getDecidedBy() { return decidedBy; }
    public void setDecidedBy(String decidedBy) { this.decidedBy = decidedBy; }
    public Instant getDecidedAt() { return decidedAt; }
    public void setDecidedAt(Instant decidedAt) { this.decidedAt = decidedAt; }
    public String getCurrentKey() { return currentKey; }
    public void setCurrentKey(String currentKey) { this.currentKey = currentKey; }
}
