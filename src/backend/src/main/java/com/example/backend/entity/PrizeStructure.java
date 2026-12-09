package com.example.backend.entity;

import com.example.backend.enums.PrizeRank;
import com.example.backend.enums.TieBreakRule;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

/** Số suất của từng hạng giải trong một cuộc thi. Cuộc thi chưa cấu hình thì dùng mặc định 1-1-1-3. */
@Entity
@Table(
        name = "contest_prize_structures",
        uniqueConstraints = @UniqueConstraint(name = "uk_prize_structure_contest", columnNames = "contest_id"))
public class PrizeStructure extends BaseEntity {

    public static final int DEFAULT_FIRST = 1;
    public static final int DEFAULT_SECOND = 1;
    public static final int DEFAULT_THIRD = 1;
    public static final int DEFAULT_HONORABLE = 3;

    /** -> contests.id */
    @Column(nullable = false)
    private Long contestId;

    @Column(nullable = false)
    private int firstCount = DEFAULT_FIRST;

    @Column(nullable = false)
    private int secondCount = DEFAULT_SECOND;

    @Column(nullable = false)
    private int thirdCount = DEFAULT_THIRD;

    @Column(nullable = false)
    private int honorableCount = DEFAULT_HONORABLE;

    /** null ở bản ghi cũ = SUBMITTED_EARLIER */
    @Enumerated(EnumType.STRING)
    @Column(length = 24)
    private TieBreakRule tieBreakRule = TieBreakRule.SUBMITTED_EARLIER;

    public static PrizeStructure defaults(Long contestId) {
        PrizeStructure structure = new PrizeStructure();
        structure.setContestId(contestId);
        return structure;
    }

    public int slotsFor(PrizeRank rank) {
        return switch (rank) {
            case FIRST -> firstCount;
            case SECOND -> secondCount;
            case THIRD -> thirdCount;
            case HONORABLE -> honorableCount;
        };
    }

    public TieBreakRule getTieBreakRule() {
        return tieBreakRule == null ? TieBreakRule.SUBMITTED_EARLIER : tieBreakRule;
    }

    public void setTieBreakRule(TieBreakRule tieBreakRule) {
        this.tieBreakRule = tieBreakRule;
    }

    public Long getContestId() {
        return contestId;
    }

    public void setContestId(Long contestId) {
        this.contestId = contestId;
    }

    public int getFirstCount() {
        return firstCount;
    }

    public void setFirstCount(int firstCount) {
        this.firstCount = firstCount;
    }

    public int getSecondCount() {
        return secondCount;
    }

    public void setSecondCount(int secondCount) {
        this.secondCount = secondCount;
    }

    public int getThirdCount() {
        return thirdCount;
    }

    public void setThirdCount(int thirdCount) {
        this.thirdCount = thirdCount;
    }

    public int getHonorableCount() {
        return honorableCount;
    }

    public void setHonorableCount(int honorableCount) {
        this.honorableCount = honorableCount;
    }
}
