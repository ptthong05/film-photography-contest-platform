package com.example.backend.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.example.backend.entity.AiAnalysisResult;
import com.example.backend.enums.AiAnalysisStatus;
import com.example.backend.dto.AdminAiContestAnalyticsResponse;

public interface AiAnalysisResultRepository extends JpaRepository<AiAnalysisResult, String> {
    List<AiAnalysisResult> findByPerceptualHashIsNotNull();
    List<AiAnalysisResult> findByContestIdAndPerceptualHashIsNotNull(String contestId);
    Optional<AiAnalysisResult> findTopBySubmissionIdOrderByCheckedAtDesc(String submissionId);
    long countByStatus(AiAnalysisStatus status);
    long countByDuplicateFlagTrue();
    long countByAiGeneratedFlagTrue();
    long countByAiDetectionScoreIsNull();
    @Query("""
            select new com.example.backend.dto.AdminAiContestAnalyticsResponse(
                a.contestId,
                count(a),
                sum(case when a.status = :completed then 1 else 0 end),
                sum(case when a.status = :error then 1 else 0 end),
                sum(case when a.duplicateFlag = true then 1 else 0 end),
                sum(case when a.aiGeneratedFlag = true then 1 else 0 end),
                avg(a.aiDetectionScore))
            from AiAnalysisResult a
            where (:contestId is null or a.contestId = :contestId)
            group by a.contestId
            order by a.contestId
            """)
    List<AdminAiContestAnalyticsResponse> summarizeByContest(
            @Param("contestId") String contestId,
            @Param("completed") AiAnalysisStatus completed,
            @Param("error") AiAnalysisStatus error);
    void deleteBySubmissionId(String submissionId);
}
