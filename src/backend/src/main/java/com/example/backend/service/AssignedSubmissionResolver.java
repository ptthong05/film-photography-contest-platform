package com.example.backend.service;

import com.example.backend.entity.JudgeAssignment;
import com.example.backend.entity.Round;
import com.example.backend.entity.RoundAdvancement;
import com.example.backend.entity.Submission;
import com.example.backend.enums.AdvancementDecision;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.repository.RoundAdvancementRepository;
import com.example.backend.repository.RoundRepository;
import com.example.backend.repository.SubmissionRepository;
import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Xác định bài nào thuộc một vòng chấm. Vòng đầu: mọi bài VERIFIED của cuộc thi.
 * Từ vòng thứ hai: chỉ bài VERIFIED có quyết định hiện hành ADVANCED vào đúng vòng đó.
 * Dùng chung cho chấm điểm, phân công, điều kiện công bố để ba nơi hiểu phạm vi giống nhau.
 */
@Component
public class AssignedSubmissionResolver {

    private final SubmissionRepository submissionRepository;
    private final RoundRepository roundRepository;
    private final RoundAdvancementRepository advancementRepository;

    public AssignedSubmissionResolver(
            SubmissionRepository submissionRepository,
            RoundRepository roundRepository,
            RoundAdvancementRepository advancementRepository) {
        this.submissionRepository = submissionRepository;
        this.roundRepository = roundRepository;
        this.advancementRepository = advancementRepository;
    }

    /** Bài hợp lệ của một vòng */
    public List<Submission> eligibleForRound(Long contestId, Round round) {
        List<Submission> verified = submissionRepository
                .findByContestIdAndStatus(String.valueOf(contestId), SubmissionStatus.VERIFIED);
        if (isFirstRound(contestId, round)) {
            return verified;
        }
        Set<String> advanced = advancedInto(round.getId());
        return verified.stream().filter(item -> advanced.contains(item.getId())).toList();
    }

    /** Bài của một phân công: danh sách rỗng = mọi bài hợp lệ của vòng */
    public List<Submission> forAssignment(JudgeAssignment assignment, Round round) {
        List<Submission> eligible = eligibleForRound(assignment.getContestId(), round);
        if (assignment.getSubmissionIds().isEmpty()) {
            return eligible;
        }
        // Lọc lại: id phân công nhầm, bài bị loại hoặc không được qua vòng vẫn không được chấm
        Set<String> chosen = Set.copyOf(assignment.getSubmissionIds());
        return eligible.stream().filter(item -> chosen.contains(item.getId())).toList();
    }

    public boolean isFirstRound(Long contestId, Round round) {
        return roundRepository.findByContestIdOrderByRoundOrderAsc(contestId).stream()
                .min(Comparator.comparingInt(JudgeService::order))
                .map(first -> first.getId().equals(round.getId()))
                .orElse(true);
    }

    private Set<String> advancedInto(Long roundId) {
        return advancementRepository
                .findByToRoundIdAndDecisionAndCurrentKeyIsNotNull(roundId, AdvancementDecision.ADVANCED).stream()
                .map(RoundAdvancement::getSubmissionId)
                .collect(Collectors.toSet());
    }
}
