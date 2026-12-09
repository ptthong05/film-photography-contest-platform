package com.example.backend.service;

import com.example.backend.dto.EvaluationAuditResponse;
import com.example.backend.entity.EvaluationAudit;
import com.example.backend.entity.Round;
import com.example.backend.entity.Submission;
import com.example.backend.entity.User;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.EvaluationAuditRepository;
import com.example.backend.repository.RoundRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Đọc nhật ký phiếu chấm cho ban tổ chức (task Chốt phiếu chấm: lưu audit) */
@Service
public class EvaluationAuditService {

    private final EvaluationAuditRepository auditRepository;
    private final ContestRepository contestRepository;
    private final RoundRepository roundRepository;
    private final SubmissionRepository submissionRepository;
    private final UserRepository userRepository;

    public EvaluationAuditService(
            EvaluationAuditRepository auditRepository,
            ContestRepository contestRepository,
            RoundRepository roundRepository,
            SubmissionRepository submissionRepository,
            UserRepository userRepository) {
        this.auditRepository = auditRepository;
        this.contestRepository = contestRepository;
        this.roundRepository = roundRepository;
        this.submissionRepository = submissionRepository;
        this.userRepository = userRepository;
    }

    /** Mới nhất trước; submissionId (tuỳ chọn) để xem riêng một bài */
    public List<EvaluationAuditResponse> getForContest(Long contestId, String submissionId) {
        if (!contestRepository.existsById(contestId)) {
            throw new ResourceNotFoundException("Không tìm thấy cuộc thi");
        }
        List<EvaluationAudit> audits = auditRepository.findByContestIdOrderByCreatedAtDesc(contestId).stream()
                .filter(item -> submissionId == null || submissionId.isBlank() || submissionId.equals(item.getSubmissionId()))
                .toList();
        Map<Long, String> roundNames = roundRepository.findByContestIdOrderByRoundOrderAsc(contestId).stream()
                .collect(Collectors.toMap(Round::getId, Round::getName));
        Map<String, String> titles = submissionRepository
                .findAllById(audits.stream().map(EvaluationAudit::getSubmissionId).collect(Collectors.toSet())).stream()
                .collect(Collectors.toMap(Submission::getId, Submission::getTitle));
        Map<String, String> judgeNames = userRepository
                .findAllById(audits.stream().map(EvaluationAudit::getJudgeId).collect(Collectors.toSet())).stream()
                .collect(Collectors.toMap(User::getId, User::getName));
        return audits.stream().map(item -> new EvaluationAuditResponse(
                item.getId(),
                item.getCreatedAt(),
                item.getAction(),
                item.getEvaluationId(),
                item.getSubmissionId(),
                titles.get(item.getSubmissionId()),
                roundNames.get(item.getRoundId()),
                item.getJudgeId(),
                judgeNames.get(item.getJudgeId()),
                item.getTotalScore(),
                item.getScoresSnapshot(),
                item.getEvaluationVersion())).toList();
    }
}
