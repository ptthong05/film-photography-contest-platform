package com.example.backend.entity;

import com.example.backend.enums.EvaluationAuditAction;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Index;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;

/** Nhật ký mỗi lần lưu phiếu chấm: ai, lúc nào (createdAt), thao tác gì và điểm tại thời điểm đó. Chỉ thêm, không sửa. */
@Entity
@Table(
        name = "evaluation_audits",
        indexes = {
                @Index(name = "idx_audit_contest", columnList = "contest_id"),
                @Index(name = "idx_audit_evaluation", columnList = "evaluation_id")
        })
public class EvaluationAudit extends BaseEntity {

    @Column(nullable = false, length = 36)
    private String evaluationId;

    @Column(nullable = false)
    private Long contestId;

    @Column(nullable = false)
    private Long roundId;

    @Column(nullable = false, length = 36)
    private String submissionId;

    @Column(nullable = false, length = 36)
    private String judgeId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private EvaluationAuditAction action;

    /** Tổng điểm thang 10; null khi nháp chưa chấm đủ tiêu chí */
    private Double totalScore;

    /** Điểm từng tiêu chí dạng "criterionId=điểm;…" để đối chiếu sau này */
    @Lob
    @Column(columnDefinition = "TEXT")
    private String scoresSnapshot;

    @Column(nullable = false)
    private long evaluationVersion;

    public String getEvaluationId() { return evaluationId; }
    public void setEvaluationId(String evaluationId) { this.evaluationId = evaluationId; }
    public Long getContestId() { return contestId; }
    public void setContestId(Long contestId) { this.contestId = contestId; }
    public Long getRoundId() { return roundId; }
    public void setRoundId(Long roundId) { this.roundId = roundId; }
    public String getSubmissionId() { return submissionId; }
    public void setSubmissionId(String submissionId) { this.submissionId = submissionId; }
    public String getJudgeId() { return judgeId; }
    public void setJudgeId(String judgeId) { this.judgeId = judgeId; }
    public EvaluationAuditAction getAction() { return action; }
    public void setAction(EvaluationAuditAction action) { this.action = action; }
    public Double getTotalScore() { return totalScore; }
    public void setTotalScore(Double totalScore) { this.totalScore = totalScore; }
    public String getScoresSnapshot() { return scoresSnapshot; }
    public void setScoresSnapshot(String scoresSnapshot) { this.scoresSnapshot = scoresSnapshot; }
    public long getEvaluationVersion() { return evaluationVersion; }
    public void setEvaluationVersion(long evaluationVersion) { this.evaluationVersion = evaluationVersion; }
}
