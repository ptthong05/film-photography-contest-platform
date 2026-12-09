package com.example.backend.service;

import com.example.backend.dto.AdvancementCandidateResponse;
import com.example.backend.dto.AdvancementDecisionResponse;
import com.example.backend.dto.AdvancementOverviewResponse;
import com.example.backend.dto.AdvancementRequest;
import com.example.backend.dto.SubmissionSummaryResponse;
import com.example.backend.entity.Evaluation;
import com.example.backend.entity.JudgeAssignment;
import com.example.backend.entity.Round;
import com.example.backend.entity.RoundAdvancement;
import com.example.backend.entity.Submission;
import com.example.backend.entity.User;
import com.example.backend.enums.AdvancementDecision;
import com.example.backend.enums.EvaluationStatus;
import com.example.backend.enums.PublicationStatus;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.ConflictException;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.EvaluationRepository;
import com.example.backend.repository.JudgeAssignmentRepository;
import com.example.backend.repository.ResultPublicationRepository;
import com.example.backend.repository.RoundAdvancementRepository;
import com.example.backend.repository.RoundRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.security.AuthenticatedUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Chuyển vòng: xét bài đủ điều kiện ở một vòng (mọi giám khảo được phân công đã chốt phiếu), chọn bài qua vòng
 * kế tiếp và lưu lịch sử quyết định. Bài qua vòng mới được phân công/chấm ở vòng sau (AssignedSubmissionResolver).
 */
@Service
public class RoundAdvancementService {

    private static final double SCORE_EPSILON = 1e-9;
    private static final LocalTime END_OF_DAY = LocalTime.of(23, 59);

    private record Candidate(Submission submission, Double average, int finalized, int assigned, int recommend) {
        boolean eligible() {
            return assigned > 0 && finalized >= assigned;
        }
    }

    private final ContestRepository contestRepository;
    private final RoundRepository roundRepository;
    private final JudgeAssignmentRepository assignmentRepository;
    private final EvaluationRepository evaluationRepository;
    private final RoundAdvancementRepository advancementRepository;
    private final ResultPublicationRepository publicationRepository;
    private final SubmissionRepository submissionRepository;
    private final UserRepository userRepository;
    private final AssignedSubmissionResolver submissionResolver;

    public RoundAdvancementService(
            ContestRepository contestRepository,
            RoundRepository roundRepository,
            JudgeAssignmentRepository assignmentRepository,
            EvaluationRepository evaluationRepository,
            RoundAdvancementRepository advancementRepository,
            ResultPublicationRepository publicationRepository,
            SubmissionRepository submissionRepository,
            UserRepository userRepository,
            AssignedSubmissionResolver submissionResolver) {
        this.contestRepository = contestRepository;
        this.roundRepository = roundRepository;
        this.assignmentRepository = assignmentRepository;
        this.evaluationRepository = evaluationRepository;
        this.advancementRepository = advancementRepository;
        this.publicationRepository = publicationRepository;
        this.submissionRepository = submissionRepository;
        this.userRepository = userRepository;
        this.submissionResolver = submissionResolver;
    }

    public AdvancementOverviewResponse getOverview(Long contestId, Long roundId) {
        requireContest(contestId);
        List<Round> rounds = rounds(contestId);
        Round from = requireRound(rounds, roundId);
        Round next = nextRound(rounds, from);
        List<Candidate> candidates = candidates(contestId, from);
        Map<String, RoundAdvancement> current = currentDecisions(from.getId());
        Map<Long, String> roundNames = rounds.stream().collect(Collectors.toMap(Round::getId, Round::getName));
        return new AdvancementOverviewResponse(
                String.valueOf(from.getId()),
                from.getName(),
                next == null ? null : String.valueOf(next.getId()),
                next == null ? null : next.getName(),
                (int) candidates.stream().filter(Candidate::eligible).count(),
                candidates.stream().map(item -> toCandidateResponse(item, current.get(item.submission().getId()), roundNames)).toList());
    }

    @Transactional
    public List<AdvancementDecisionResponse> decide(Long contestId, Long roundId, AdvancementRequest request, AuthenticatedUser actor) {
        requireContest(contestId);
        if (publicationRepository.existsByContestIdAndStatus(contestId, PublicationStatus.PUBLISHED)) {
            throw new ConflictException("Cuộc thi đang công bố kết quả, hãy thu hồi trước khi chuyển vòng");
        }
        List<Round> rounds = new ArrayList<>(rounds(contestId));
        Round from = requireRound(rounds, roundId);
        Round target = request.toRoundId() == null || request.toRoundId().isBlank()
                ? nextRound(rounds, from)
                : requireRound(rounds, parseId(request.toRoundId()));
        if (target == null && request.newRoundDeadline() != null) {
            // Vòng chấm kế tiếp tạo cùng lúc với quyết định (rollback cùng giao dịch nếu quyết định không hợp lệ)
            target = createNextRound(from, rounds, request);
            rounds.add(target);
        }
        if (target == null) {
            throw new BadRequestException("Cuộc thi chưa có vòng sau \"" + from.getName() + "\". Hãy nhập hạn chấm để tạo vòng mới khi chuyển vòng");
        }
        Round to = target;
        if (JudgeService.order(to) <= JudgeService.order(from)) {
            throw new BadRequestException("Vòng nhận bài phải đứng sau vòng đang xét");
        }

        List<Candidate> eligible = candidates(contestId, from).stream().filter(Candidate::eligible).toList();
        if (eligible.isEmpty()) {
            throw new BadRequestException("Chưa có bài đủ điều kiện xét: mọi giám khảo được phân công phải chốt phiếu ở vòng này");
        }
        Set<String> advanced = chooseAdvanced(eligible, request);
        String rule = describeRule(request);

        // Bài đã được chấm ở vòng sau thì không loại được nữa
        Set<String> scoredInTarget = evaluationRepository.findByContestId(contestId).stream()
                .filter(item -> to.getId().equals(item.getRoundId()))
                .map(Evaluation::getSubmissionId)
                .collect(Collectors.toSet());
        for (Candidate candidate : eligible) {
            String id = candidate.submission().getId();
            if (!advanced.contains(id) && scoredInTarget.contains(id)) {
                throw new ConflictException("Bài \"" + candidate.submission().getTitle()
                        + "\" đã được chấm ở vòng \"" + to.getName() + "\", không thể loại");
            }
        }

        // Thay quyết định hiện hành: bỏ khóa của bản cũ (flush trước để không vấp ràng buộc duy nhất) rồi ghi bản mới
        Set<String> keys = eligible.stream()
                .map(item -> RoundAdvancement.keyOf(from.getId(), item.submission().getId()))
                .collect(Collectors.toSet());
        List<RoundAdvancement> superseded = advancementRepository.findByCurrentKeyIn(keys);
        superseded.forEach(item -> item.setCurrentKey(null));
        advancementRepository.saveAllAndFlush(superseded);

        Instant now = Instant.now();
        String reason = request.reason() == null || request.reason().isBlank() ? null : request.reason().trim();
        List<RoundAdvancement> decisions = eligible.stream().map(candidate -> {
            RoundAdvancement decision = new RoundAdvancement();
            decision.setContestId(contestId);
            decision.setFromRoundId(from.getId());
            decision.setToRoundId(to.getId());
            decision.setSubmissionId(candidate.submission().getId());
            decision.setDecision(advanced.contains(candidate.submission().getId())
                    ? AdvancementDecision.ADVANCED : AdvancementDecision.ELIMINATED);
            decision.setAverageScore(candidate.average());
            decision.setFinalizedCount(candidate.finalized());
            decision.setRecommendCount(candidate.recommend());
            decision.setRule(rule);
            decision.setReason(reason);
            decision.setDecidedBy(actor.id());
            decision.setDecidedAt(now);
            decision.setCurrentKey(RoundAdvancement.keyOf(from.getId(), candidate.submission().getId()));
            return decision;
        }).toList();
        List<RoundAdvancement> saved = advancementRepository.saveAllAndFlush(decisions);
        return toDecisionResponses(saved, rounds);
    }

    /** Tạo vòng chấm sau vòng cuối hiện có: thứ tự kế tiếp, bắt đầu từ bây giờ, kết thúc cuối ngày hạn chấm */
    private Round createNextRound(Round from, List<Round> rounds, AdvancementRequest request) {
        LocalDate deadline = request.newRoundDeadline();
        if (deadline.isBefore(LocalDate.now())) {
            throw new BadRequestException("Hạn chấm vòng mới phải từ hôm nay trở đi");
        }
        int order = rounds.stream().mapToInt(JudgeService::order).max().orElse(0) + 1;
        Round created = new Round();
        created.setContest(from.getContest());
        created.setName(request.newRoundName() == null || request.newRoundName().isBlank()
                ? "Vòng chấm " + order
                : request.newRoundName().trim());
        created.setRoundOrder(order);
        created.setStartDate(LocalDateTime.now());
        created.setEndDate(deadline.atTime(END_OF_DAY));
        return roundRepository.save(created);
    }

    /** Lịch sử quyết định chuyển vòng của cuộc thi, mới nhất trước */
    public List<AdvancementDecisionResponse> getHistory(Long contestId) {
        requireContest(contestId);
        return toDecisionResponses(advancementRepository.findByContestIdOrderByDecidedAtDesc(contestId), rounds(contestId));
    }

    private Set<String> chooseAdvanced(List<Candidate> eligible, AdvancementRequest request) {
        Map<String, Candidate> byId = eligible.stream()
                .collect(Collectors.toMap(item -> item.submission().getId(), Function.identity()));
        return switch (request.mode()) {
            case MANUAL -> {
                List<String> ids = request.submissionIds() == null ? List.of() : request.submissionIds();
                for (String id : ids) {
                    if (!byId.containsKey(id)) {
                        throw new BadRequestException("Có bài chưa đủ điều kiện xét hoặc không thuộc vòng này");
                    }
                }
                yield new HashSet<>(ids);
            }
            case TOP_N -> {
                if (request.topN() == null) {
                    throw new BadRequestException("Vui lòng nhập số bài qua vòng");
                }
                List<Candidate> sorted = eligible.stream()
                        .sorted(Comparator.comparing(Candidate::average, Comparator.nullsLast(Comparator.reverseOrder())))
                        .toList();
                int n = Math.min(request.topN(), sorted.size());
                Double cutoff = sorted.get(n - 1).average();
                // Bằng điểm ở ngưỡng thì cùng qua vòng, không cắt ngẫu nhiên
                yield sorted.stream()
                        .filter(item -> item.average() != null && cutoff != null && item.average() >= cutoff - SCORE_EPSILON)
                        .map(item -> item.submission().getId())
                        .collect(Collectors.toSet());
            }
            case MIN_SCORE -> {
                if (request.minScore() == null) {
                    throw new BadRequestException("Vui lòng nhập điểm tối thiểu để qua vòng");
                }
                yield eligible.stream()
                        .filter(item -> item.average() != null && item.average() >= request.minScore() - SCORE_EPSILON)
                        .map(item -> item.submission().getId())
                        .collect(Collectors.toSet());
            }
        };
    }

    private static String describeRule(AdvancementRequest request) {
        return switch (request.mode()) {
            case MANUAL -> "MANUAL";
            case TOP_N -> "TOP_N:" + request.topN();
            case MIN_SCORE -> String.format(Locale.ROOT, "MIN_SCORE:%.1f", request.minScore());
        };
    }

    /** Mọi bài hợp lệ của vòng, kèm điểm trung bình phiếu đã chốt, số giám khảo được giao và đã chốt */
    private List<Candidate> candidates(Long contestId, Round round) {
        List<Submission> submissions = submissionResolver.eligibleForRound(contestId, round);
        List<JudgeAssignment> assignments = assignmentRepository.findByContestId(contestId).stream()
                .filter(item -> round.getId().equals(item.getRoundId()))
                .toList();
        Map<String, Set<String>> judgesBySubmission = new HashMap<>();
        for (JudgeAssignment assignment : assignments) {
            for (Submission submission : submissionResolver.forAssignment(assignment, round)) {
                judgesBySubmission.computeIfAbsent(submission.getId(), id -> new HashSet<>()).add(assignment.getJudgeId());
            }
        }
        Map<String, List<Evaluation>> finalizedBySubmission = evaluationRepository.findByContestId(contestId).stream()
                .filter(item -> round.getId().equals(item.getRoundId()))
                .filter(item -> item.getStatus() == EvaluationStatus.FINALIZED)
                .collect(Collectors.groupingBy(Evaluation::getSubmissionId));
        return submissions.stream().map(submission -> {
            List<Evaluation> finalized = finalizedBySubmission.getOrDefault(submission.getId(), List.of());
            Set<String> assignedJudges = judgesBySubmission.getOrDefault(submission.getId(), Set.of());
            int finalizedByAssigned = (int) finalized.stream().filter(item -> assignedJudges.contains(item.getJudgeId())).count();
            Double average = finalized.isEmpty() ? null
                    : Math.round(finalized.stream().mapToDouble(Evaluation::getTotalScore).average().orElse(0) * 10) / 10.0;
            int recommend = (int) finalized.stream().filter(Evaluation::isRecommendNextRound).count();
            return new Candidate(submission, average, finalizedByAssigned, assignedJudges.size(), recommend);
        }).sorted(Comparator.comparing(Candidate::average, Comparator.nullsLast(Comparator.reverseOrder()))).toList();
    }

    private AdvancementCandidateResponse toCandidateResponse(Candidate item, RoundAdvancement current, Map<Long, String> roundNames) {
        SubmissionSummaryResponse summary = SubmissionSummaryResponse.fromEntity(item.submission());
        String reason = null;
        if (item.assigned() == 0) {
            reason = "Chưa được phân công giám khảo";
        } else if (!item.eligible()) {
            reason = "Còn " + (item.assigned() - item.finalized()) + "/" + item.assigned() + " giám khảo chưa chốt phiếu";
        }
        return new AdvancementCandidateResponse(
                summary.id(), summary.code(), summary.title(), summary.category(), summary.imageUrl(),
                item.average(), item.finalized(), item.assigned(), item.recommend(),
                item.eligible(), reason,
                current == null ? null : current.getDecision(),
                current == null ? null : roundNames.get(current.getToRoundId()));
    }

    private List<AdvancementDecisionResponse> toDecisionResponses(List<RoundAdvancement> decisions, List<Round> rounds) {
        Map<Long, String> roundNames = rounds.stream().collect(Collectors.toMap(Round::getId, Round::getName));
        Map<String, String> titles = submissionRepository
                .findAllById(decisions.stream().map(RoundAdvancement::getSubmissionId).collect(Collectors.toSet())).stream()
                .collect(Collectors.toMap(Submission::getId, Submission::getTitle));
        Set<String> userIds = decisions.stream().map(RoundAdvancement::getDecidedBy).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<String, String> names = userIds.isEmpty() ? Map.of() : userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getId, User::getName));
        List<AdvancementDecisionResponse> result = new ArrayList<>();
        for (RoundAdvancement item : decisions) {
            result.add(new AdvancementDecisionResponse(
                    item.getId(),
                    item.getSubmissionId(),
                    titles.get(item.getSubmissionId()),
                    roundNames.get(item.getFromRoundId()),
                    roundNames.get(item.getToRoundId()),
                    item.getDecision(),
                    item.getAverageScore(),
                    item.getFinalizedCount(),
                    item.getRecommendCount(),
                    item.getRule(),
                    item.getReason(),
                    names.get(item.getDecidedBy()),
                    item.getDecidedAt(),
                    item.isCurrent()));
        }
        return result;
    }

    private Map<String, RoundAdvancement> currentDecisions(Long fromRoundId) {
        return advancementRepository.findByFromRoundIdAndCurrentKeyIsNotNull(fromRoundId).stream()
                .collect(Collectors.toMap(RoundAdvancement::getSubmissionId, Function.identity(), (a, b) -> a));
    }

    private List<Round> rounds(Long contestId) {
        return roundRepository.findByContestIdOrderByRoundOrderAsc(contestId);
    }

    private static Round nextRound(List<Round> rounds, Round from) {
        return rounds.stream()
                .filter(item -> JudgeService.order(item) > JudgeService.order(from))
                .min(Comparator.comparingInt(JudgeService::order))
                .orElse(null);
    }

    private static Round requireRound(List<Round> rounds, Long roundId) {
        return rounds.stream()
                .filter(item -> item.getId().equals(roundId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy vòng chấm của cuộc thi"));
    }

    private void requireContest(Long contestId) {
        if (!contestRepository.existsById(contestId)) {
            throw new ResourceNotFoundException("Không tìm thấy cuộc thi");
        }
    }

    private static Long parseId(String value) {
        try {
            return Long.valueOf(value.trim());
        } catch (NumberFormatException ex) {
            throw new BadRequestException("Mã vòng chấm không hợp lệ");
        }
    }
}
