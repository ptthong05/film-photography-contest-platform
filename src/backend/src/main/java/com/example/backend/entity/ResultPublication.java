package com.example.backend.entity;

import com.example.backend.enums.PublicationStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;

/**
 * Một lần công bố kết quả của cuộc thi. Thu hồi chỉ đổi trạng thái sang REVOKED kèm lý do,
 * kết quả (contest_results) của lần đó vẫn được giữ làm lịch sử; công bố lại tạo một lần mới.
 */
@Entity
@Table(
        name = "result_publications",
        indexes = @Index(name = "idx_publication_contest", columnList = "contest_id"),
        // MySQL cho phép nhiều NULL trong cột unique: chỉ lần công bố đang hiệu lực mới giữ contestId ở đây
        uniqueConstraints = @UniqueConstraint(name = "uk_publication_active_contest", columnNames = "active_contest_id"))
public class ResultPublication extends BaseEntity {

    /** -> contests.id */
    @Column(nullable = false)
    private Long contestId;

    /**
     * = contestId khi PUBLISHED, null khi REVOKED. Ràng buộc duy nhất trên cột này chặn hai lần công bố cùng hiệu lực
     * kể cả khi hai request công bố đến cùng lúc.
     */
    private Long activeContestId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private PublicationStatus status = PublicationStatus.PUBLISHED;

    /** -> users.id */
    @Column(nullable = false, length = 36)
    private String publishedBy;

    @Column(nullable = false)
    private Instant publishedAt;

    /** -> users.id; null khi chưa thu hồi */
    @Column(length = 36)
    private String revokedBy;

    private Instant revokedAt;

    @Column(length = 500)
    private String revokeReason;

    public Long getContestId() {
        return contestId;
    }

    public void setContestId(Long contestId) {
        this.contestId = contestId;
    }

    public Long getActiveContestId() {
        return activeContestId;
    }

    public void setActiveContestId(Long activeContestId) {
        this.activeContestId = activeContestId;
    }

    public PublicationStatus getStatus() {
        return status;
    }

    public void setStatus(PublicationStatus status) {
        this.status = status;
    }

    public String getPublishedBy() {
        return publishedBy;
    }

    public void setPublishedBy(String publishedBy) {
        this.publishedBy = publishedBy;
    }

    public Instant getPublishedAt() {
        return publishedAt;
    }

    public void setPublishedAt(Instant publishedAt) {
        this.publishedAt = publishedAt;
    }

    public String getRevokedBy() {
        return revokedBy;
    }

    public void setRevokedBy(String revokedBy) {
        this.revokedBy = revokedBy;
    }

    public Instant getRevokedAt() {
        return revokedAt;
    }

    public void setRevokedAt(Instant revokedAt) {
        this.revokedAt = revokedAt;
    }

    public String getRevokeReason() {
        return revokeReason;
    }

    public void setRevokeReason(String revokeReason) {
        this.revokeReason = revokeReason;
    }
}
