package com.example.backend.service;

import com.example.backend.dto.ParticipantResultResponse;
import com.example.backend.dto.SubmissionSummaryResponse;
import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestResult;
import com.example.backend.entity.Evaluation;
import com.example.backend.entity.JudgingCriterion;
import com.example.backend.entity.ResultPublication;
import com.example.backend.entity.Round;
import com.example.backend.entity.Submission;
import com.example.backend.enums.EvaluationStatus;
import com.example.backend.enums.PublicationStatus;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.ContestResultRepository;
import com.example.backend.repository.EvaluationRepository;
import com.example.backend.repository.JudgingCriterionRepository;
import com.example.backend.repository.ResultPublicationRepository;
import com.example.backend.repository.RoundRepository;
import com.example.backend.repository.SubmissionRepository;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Phản hồi cho thí sinh (task Phản hồi thí sinh): chỉ bài của chính thí sinh, chỉ ở cuộc thi có lần công bố đang hiệu lực.
 * Điểm/hạng/giải lấy từ kết quả đã chụp lúc công bố; nhận xét là của các phiếu FINALIZED ở vòng tính điểm.
 */
@Service
public class ParticipantResultService {

    private final SubmissionRepository submissionRepository;
    private final ContestRepository contestRepository;
    private final ResultPublicationRepository publicationRepository;
    private final ContestResultRepository resultRepository;
    private final EvaluationRepository evaluationRepository;
    private final JudgingCriterionRepository criterionRepository;
    private final RoundRepository roundRepository;

    public ParticipantResultService(
            SubmissionRepository submissionRepository,
            ContestRepository contestRepository,
            ResultPublicationRepository publicationRepository,
            ContestResultRepository resultRepository,
            EvaluationRepository evaluationRepository,
            JudgingCriterionRepository criterionRepository,
            RoundRepository roundRepository) {
        this.submissionRepository = submissionRepository;
        this.contestRepository = contestRepository;
        this.publicationRepository = publicationRepository;
        this.resultRepository = resultRepository;
        this.evaluationRepository = evaluationRepository;
        this.criterionRepository = criterionRepository;
        this.roundRepository = roundRepository;
    }

    public List<ParticipantResultResponse> getMyResults(String participantId) {
        List<Submission> submissions = submissionRepository.findByParticipantId(participantId);
        if (submissions.isEmpty()) {
            return List.of();
        }
        Map<Long, ResultPublication> activeByContest = publicationRepository.findByStatus(PublicationStatus.PUBLISHED).stream()
                .collect(Collectors.toMap(ResultPublication::getContestId, Function.identity(), (a, b) -> a));
        List<Submission> published = submissions.stream()
                .filter(item -> activeByContest.containsKey(parseContestId(item.getContestId())))
                .toList();
        if (published.isEmpty()) {
            return List.of();
        }
        Map<String, ContestResult> resultBySubmission = resultRepository
                .findByPublicationIdIn(activeByContest.values().stream().map(ResultPublication::getId).toList()).stream()
                .collect(Collectors.toMap(ContestResult::getSubmissionId, Function.identity(), (a, b) -> a));
        Map<Long, Contest> contests = contestRepository
                .findAllById(published.stream().map(item -> parseContestId(item.getContestId())).collect(Collectors.toSet())).stream()
                .collect(Collectors.toMap(Contest::getId, Function.identity()));

        List<ParticipantResultResponse> responses = new ArrayList<>();
        for (Submission submission : published) {
            Long contestId = parseContestId(submission.getContestId());
            Contest contest = contests.get(contestId);
            if (contest == null) {
                continue;
            }
            Map<Long, Round> rounds = roundRepository.findByContestIdOrderByRoundOrderAsc(contestId).stream()
                    .collect(Collectors.toMap(Round::getId, Function.identity()));
            List<Evaluation> finalized = evaluationRepository
                    .findBySubmissionIdAndStatus(submission.getId(), EvaluationStatus.FINALIZED);
            Round scoredRound = finalized.stream()
                    .map(item -> rounds.get(item.getRoundId()))
                    .filter(Objects::nonNull)
                    .max(Comparator.comparingInt(JudgeService::order))
                    .orElse(null);
            List<Evaluation> counted = scoredRound == null ? finalized : finalized.stream()
                    .filter(item -> scoredRound.getId().equals(item.getRoundId()))
                    .sorted(Comparator.comparing(Evaluation::getFinalizedAt, Comparator.nullsLast(Comparator.naturalOrder())))
                    .toList();
            List<JudgingCriterion> criteria = criterionRepository.findByContestIdOrderByDisplayOrderAsc(contestId);
            ContestResult result = resultBySubmission.get(submission.getId());
            SubmissionSummaryResponse summary = SubmissionSummaryResponse.fromEntity(submission);

            List<ParticipantResultResponse.JudgeFeedback> feedback = new ArrayList<>();
            for (int i = 0; i < counted.size(); i++) {
                Evaluation evaluation = counted.get(i);
                feedback.add(new ParticipantResultResponse.JudgeFeedback(
                        "Giám khảo " + (i + 1), evaluation.getTotalScore(), evaluation.getComment()));
            }
            responses.add(new ParticipantResultResponse(
                    String.valueOf(contestId),
                    contest.getTitle(),
                    activeByContest.get(contestId).getPublishedAt(),
                    summary.id(),
                    summary.code(),
                    summary.title(),
                    summary.category(),
                    summary.imageUrl(),
                    result == null ? null : result.getRanking(),
                    result == null ? null : result.getAverageScore(),
                    result == null ? null : result.getPrizeRank(),
                    scoredRound == null ? null : scoredRound.getName(),
                    criteria.stream().map(criterion -> new ParticipantResultResponse.CriterionFeedback(
                            criterion.getName(),
                            criterion.getMaxScore(),
                            criterion.getWeight(),
                            criterionAverage(counted, criterion.getId()))).toList(),
                    feedback));
        }
        responses.sort(Comparator.comparing(ParticipantResultResponse::publishedAt, Comparator.nullsLast(Comparator.reverseOrder())));
        return responses;
    }

    private static Double criterionAverage(List<Evaluation> evaluations, String criterionId) {
        List<Double> values = evaluations.stream()
                .flatMap(item -> item.getScores().stream())
                .filter(score -> criterionId.equals(score.criterionId()))
                .map(score -> score.score())
                .toList();
        return values.isEmpty() ? null
                : Math.round(values.stream().mapToDouble(Double::doubleValue).average().orElse(0) * 10) / 10.0;
    }

    /** submissions.contest_id của tv3 là chuỗi; id lỗi thì coi như không thuộc cuộc thi nào */
    private static Long parseContestId(String value) {
        try {
            return value == null ? null : Long.valueOf(value.trim());
        } catch (NumberFormatException ex) {
            return null;
        }
    }
}
