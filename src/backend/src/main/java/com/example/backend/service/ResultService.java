package com.example.backend.service;

import com.example.backend.dto.AwardArchiveResponse;
import com.example.backend.dto.ContestResultResponse;
import com.example.backend.dto.ContestScoringResponse;
import com.example.backend.dto.DigitalArchiveRequest;
import com.example.backend.dto.JudgeScoreResponse;
import com.example.backend.dto.PrizeStructureRequest;
import com.example.backend.dto.PrizeStructureResponse;
import com.example.backend.dto.PublishReadinessResponse;
import com.example.backend.dto.PublishResultsRequest;
import com.example.backend.dto.ResultPublicationResponse;
import com.example.backend.dto.ResultStatusRequest;
import com.example.backend.dto.ScoringEntryResponse;
import com.example.backend.dto.SubmissionSummaryResponse;
import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestResult;
import com.example.backend.entity.Evaluation;
import com.example.backend.entity.JudgeAssignment;
import com.example.backend.entity.JudgingCriterion;
import com.example.backend.entity.PrizeStructure;
import com.example.backend.entity.ResultPublication;
import com.example.backend.entity.Round;
import com.example.backend.entity.Submission;
import com.example.backend.entity.User;
import com.example.backend.entity.embedded.CriterionScore;
import com.example.backend.enums.EvaluationStatus;
import com.example.backend.enums.PrizeRank;
import com.example.backend.enums.PublicationStatus;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.enums.TieBreakRule;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.ConflictException;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.ContestResultRepository;
import com.example.backend.repository.EvaluationRepository;
import com.example.backend.repository.JudgeAssignmentRepository;
import com.example.backend.repository.JudgingCriterionRepository;
import com.example.backend.repository.PrizeStructureRepository;
import com.example.backend.repository.ResultPublicationRepository;
import com.example.backend.repository.RoundRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.security.AuthenticatedUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Tổng hợp điểm, xếp hạng, công bố và thu hồi kết quả cuộc thi.
 * <ul>
 *   <li>Điểm của bài = trung bình các phiếu FINALIZED ở vòng muộn nhất bài có phiếu (hoặc ở vòng đang xem khi lọc).</li>
 *   <li>Xếp hạng: bài đi tới vòng sâu hơn đứng trên; cùng vòng thì điểm cao hơn đứng trên; bằng điểm thì theo
 *       quy tắc đồng điểm của cuộc thi (TieBreakRule).</li>
 *   <li>Mỗi lần công bố là một ResultPublication; thu hồi chỉ đổi trạng thái để giữ điểm và lịch sử.</li>
 *   <li>Chỉ công bố khi đủ điều kiện (getReadiness): mọi phiếu được giao ở vòng cuối đã gửi chính thức.</li>
 * </ul>
 */
@Service
public class ResultService {

    private static final Logger log = LoggerFactory.getLogger(ResultService.class);

    /** Thứ tự trao giải khi tự động: hạng cao nhận giải cao trước */
    private static final List<PrizeRank> PRIZE_ORDER =
            List.of(PrizeRank.FIRST, PrizeRank.SECOND, PrizeRank.THIRD, PrizeRank.HONORABLE);
    private static final Map<PrizeRank, String> PRIZE_LABELS = Map.of(
            PrizeRank.FIRST, "Giải Nhất",
            PrizeRank.SECOND, "Giải Nhì",
            PrizeRank.THIRD, "Giải Ba",
            PrizeRank.HONORABLE, "Giải Khuyến khích");
    /** Giới hạn cột image_url của digital_archives (tv2) */
    private static final int ARCHIVE_IMAGE_MAX_LENGTH = 500;
    private static final double SCORE_EPSILON = 1e-9;

    /** Một bài trong bảng tổng hợp trước khi xếp hạng */
    private record Row(
            Submission submission,
            String authorName,
            Round targetRound,
            int reachedOrder,
            int assignedJudges,
            List<Evaluation> counted,
            Double average,
            Double topCriterion,
            ContestResult result) {
    }

    private record Ranked(Row row, Integer rank) {
    }

    private final ContestRepository contestRepository;
    private final RoundRepository roundRepository;
    private final SubmissionRepository submissionRepository;
    private final EvaluationRepository evaluationRepository;
    private final JudgeAssignmentRepository assignmentRepository;
    private final ContestResultRepository resultRepository;
    private final ResultPublicationRepository publicationRepository;
    private final PrizeStructureRepository prizeStructureRepository;
    private final JudgingCriterionRepository criterionRepository;
    private final UserRepository userRepository;
    private final DigitalArchiveService archiveService;
    private final AssignedSubmissionResolver submissionResolver;

    public ResultService(
            ContestRepository contestRepository,
            RoundRepository roundRepository,
            SubmissionRepository submissionRepository,
            EvaluationRepository evaluationRepository,
            JudgeAssignmentRepository assignmentRepository,
            ContestResultRepository resultRepository,
            ResultPublicationRepository publicationRepository,
            PrizeStructureRepository prizeStructureRepository,
            JudgingCriterionRepository criterionRepository,
            UserRepository userRepository,
            DigitalArchiveService archiveService,
            AssignedSubmissionResolver submissionResolver) {
        this.contestRepository = contestRepository;
        this.roundRepository = roundRepository;
        this.submissionRepository = submissionRepository;
        this.evaluationRepository = evaluationRepository;
        this.assignmentRepository = assignmentRepository;
        this.resultRepository = resultRepository;
        this.publicationRepository = publicationRepository;
        this.prizeStructureRepository = prizeStructureRepository;
        this.criterionRepository = criterionRepository;
        this.userRepository = userRepository;
        this.archiveService = archiveService;
        this.submissionResolver = submissionResolver;
    }

    public boolean isPublished(Long contestId) {
        return publicationRepository.existsByContestIdAndStatus(contestId, PublicationStatus.PUBLISHED);
    }

    public ContestScoringResponse getScoring(Long contestId) {
        return getScoring(contestId, null, null);
    }

    /**
     * Bảng tổng hợp điểm. roundId: chỉ tính phiếu của vòng đó và chỉ các bài thuộc vòng đó;
     * category: chỉ bài thuộc hạng mục đó. viewRank xếp trong phạm vi đang xem.
     */
    public ContestScoringResponse getScoring(Long contestId, Long roundId, String category) {
        Contest contest = requireContest(contestId);
        Optional<ResultPublication> active = activePublication(contestId);
        List<ContestResult> results = active
                .map(publication -> resultRepository.findByPublicationIdOrderByRankingAsc(publication.getId()))
                .orElse(List.of());
        Map<String, ContestResult> resultBySubmission = results.stream()
                .collect(Collectors.toMap(ContestResult::getSubmissionId, Function.identity()));
        Round filterRound = roundId == null ? null : requireRound(contestId, roundId);
        PrizeStructure structure = loadPrizeStructure(contestId);

        List<Row> rows = buildRows(contest, resultBySubmission, filterRound).stream()
                .filter(row -> matchesCategory(row.submission(), category))
                .toList();
        List<Ranked> ranked = rank(rows, structure.getTieBreakRule());
        boolean filtered = filterRound != null || (category != null && !category.isBlank());
        if (!results.isEmpty() && !filtered) {
            // Đã công bố: giữ đúng thứ tự chính thức đã chụp lúc công bố
            ranked = ranked.stream()
                    .sorted(Comparator.comparing((Ranked item) -> item.row().result() == null ? null : item.row().result().getRanking(),
                            Comparator.nullsLast(Comparator.naturalOrder())))
                    .toList();
        }
        Map<String, String> judgeNames = userNames(rows.stream()
                .flatMap(row -> row.counted().stream())
                .map(Evaluation::getJudgeId));
        return new ContestScoringResponse(
                String.valueOf(contest.getId()),
                contest.getTitle(),
                active.isPresent(),
                active.map(ResultPublication::getPublishedAt).orElse(null),
                active.map(ResultPublication::getId).orElse(null),
                PrizeStructureResponse.from(structure, prizeStructureRepository.findByContestId(contestId).isPresent()),
                ranked.stream().map(item -> toEntry(item, judgeNames)).toList());
    }

    /** Điều kiện công bố: vòng cuối có phân công, mọi phiếu được giao ở vòng cuối đã chốt, có ít nhất một bài có điểm */
    public PublishReadinessResponse getReadiness(Long contestId) {
        return computeReadiness(requireContest(contestId));
    }

    /**
     * Xếp hạng mọi bài đã có điểm, trao giải theo cơ cấu giải của cuộc thi,
     * lưu thành một lần công bố mới và đưa bài đạt giải vào Kho lưu trữ số.
     */
    @Transactional
    public ContestScoringResponse publish(Long contestId, PublishResultsRequest request, AuthenticatedUser actor) {
        Contest contest = requireContest(contestId);
        if (isPublished(contestId)) {
            throw new ConflictException("Kết quả cuộc thi đã được công bố");
        }
        PublishReadinessResponse readiness = computeReadiness(contest);
        if (!readiness.ready()) {
            throw new ConflictException("Chưa đủ điều kiện công bố: " + String.join("; ", readiness.issues()));
        }
        PrizeStructure structure = loadPrizeStructure(contestId);
        List<Ranked> ranked = rank(buildRows(contest, Map.of(), null), structure.getTieBreakRule()).stream()
                .filter(item -> item.rank() != null)
                .toList();
        if (ranked.isEmpty()) {
            throw new BadRequestException("Chưa có bài nào được chấm xong, chưa thể công bố kết quả");
        }
        Map<String, PrizeRank> prizeBySubmission = request == null || request.awards() == null
                ? autoAwards(ranked, structure)
                : validateAwards(request.awards(), ranked, structure);

        Instant now = Instant.now();
        ResultPublication publication = new ResultPublication();
        publication.setContestId(contestId);
        publication.setActiveContestId(contestId);
        publication.setStatus(PublicationStatus.PUBLISHED);
        publication.setPublishedBy(actor.id());
        publication.setPublishedAt(now);
        try {
            // Flush ngay: request công bố thứ hai chạy song song sẽ vấp ràng buộc uk_publication_active_contest ở đây
            publication = publicationRepository.saveAndFlush(publication);
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("Kết quả cuộc thi đã được công bố");
        }

        List<ContestResult> results = new ArrayList<>();
        for (Ranked item : ranked) {
            Row row = item.row();
            ContestResult result = new ContestResult();
            result.setPublicationId(publication.getId());
            result.setContestId(contestId);
            result.setSubmissionId(row.submission().getId());
            result.setRanking(item.rank());
            result.setAverageScore(row.average());
            result.setPrizeRank(prizeBySubmission.get(row.submission().getId()));
            result.setPublishedBy(actor.id());
            result.setPublishedAt(now);
            if (result.getPrizeRank() != null) {
                result.setArchiveId(archiveAward(contest, result, row));
            }
            results.add(result);
        }
        resultRepository.saveAll(results);
        return getScoring(contestId);
    }

    /**
     * Thu hồi lần công bố đang hiệu lực kèm lý do. Điểm và thứ hạng vẫn giữ trong lịch sử;
     * bài đạt giải bị gỡ khỏi Kho lưu trữ số công khai và giám khảo được chấm tiếp.
     */
    @Transactional
    public ContestScoringResponse changeStatus(Long contestId, ResultStatusRequest request, AuthenticatedUser actor) {
        requireContest(contestId);
        if (request.status() != PublicationStatus.REVOKED) {
            throw new BadRequestException("Chỉ hỗ trợ thu hồi kết quả; để công bố lại hãy dùng chức năng Công bố");
        }
        ResultPublication publication = activePublication(contestId)
                .orElseThrow(() -> new BadRequestException("Cuộc thi chưa công bố kết quả"));
        publication.setStatus(PublicationStatus.REVOKED);
        publication.setActiveContestId(null);
        publication.setRevokedBy(actor.id());
        publication.setRevokedAt(Instant.now());
        publication.setRevokeReason(request.reason().trim());
        publicationRepository.save(publication);

        List<ContestResult> results = resultRepository.findByPublicationIdOrderByRankingAsc(publication.getId());
        for (ContestResult result : results) {
            if (result.getArchiveId() != null) {
                removeArchive(result.getArchiveId());
                result.setArchiveId(null);
            }
        }
        resultRepository.saveAll(results);
        return getScoring(contestId);
    }

    /** Lịch sử công bố/thu hồi, lần mới nhất trước */
    public List<ResultPublicationResponse> getHistory(Long contestId) {
        requireContest(contestId);
        List<ResultPublication> publications = publicationRepository.findByContestIdOrderByPublishedAtDesc(contestId);
        if (publications.isEmpty()) {
            return List.of();
        }
        Map<String, List<ContestResult>> resultsByPublication = resultRepository
                .findByPublicationIdIn(publications.stream().map(ResultPublication::getId).toList()).stream()
                .collect(Collectors.groupingBy(ContestResult::getPublicationId));
        Map<String, String> names = userNames(publications.stream()
                .flatMap(item -> Stream.of(item.getPublishedBy(), item.getRevokedBy())));
        return publications.stream().map(item -> {
            List<ContestResult> results = resultsByPublication.getOrDefault(item.getId(), List.of());
            return new ResultPublicationResponse(
                    item.getId(),
                    item.getStatus(),
                    item.getPublishedAt(),
                    names.get(item.getPublishedBy()),
                    item.getRevokedAt(),
                    item.getRevokedBy() == null ? null : names.get(item.getRevokedBy()),
                    item.getRevokeReason(),
                    results.size(),
                    (int) results.stream().filter(result -> result.getPrizeRank() != null).count());
        }).toList();
    }

    public PrizeStructureResponse getPrizeStructure(Long contestId) {
        Optional<PrizeStructure> stored = prizeStructureRepository.findByContestId(contestId);
        return PrizeStructureResponse.from(stored.orElseGet(() -> PrizeStructure.defaults(contestId)), stored.isPresent());
    }

    /** Đổi cơ cấu giải và quy tắc đồng điểm; bị chặn khi kết quả đang được công bố để giải đã trao không lệch cơ cấu */
    @Transactional
    public PrizeStructureResponse updatePrizeStructure(Long contestId, PrizeStructureRequest request) {
        requireContest(contestId);
        if (isPublished(contestId)) {
            throw new ConflictException("Kết quả đang được công bố, hãy thu hồi trước khi đổi cơ cấu giải");
        }
        PrizeStructure structure = prizeStructureRepository.findByContestId(contestId)
                .orElseGet(() -> PrizeStructure.defaults(contestId));
        structure.setFirstCount(request.first());
        structure.setSecondCount(request.second());
        structure.setThirdCount(request.third());
        structure.setHonorableCount(request.honorable());
        if (request.tieBreak() != null) {
            structure.setTieBreakRule(request.tieBreak());
        }
        return PrizeStructureResponse.from(prizeStructureRepository.save(structure), true);
    }

    /** Kết quả công khai của lần công bố đang hiệu lực; rỗng khi chưa công bố hoặc đã thu hồi */
    public List<ContestResultResponse> getPublished(Long contestId) {
        requireContest(contestId);
        List<ContestResult> results = activePublication(contestId)
                .map(publication -> resultRepository.findByPublicationIdOrderByRankingAsc(publication.getId()))
                .orElse(List.of());
        if (results.isEmpty()) {
            return List.of();
        }
        Map<String, Submission> submissions = submissionRepository
                .findAllById(results.stream().map(ContestResult::getSubmissionId).toList()).stream()
                .collect(Collectors.toMap(Submission::getId, Function.identity()));
        Map<String, String> authorNames = userNames(submissions.values().stream().map(Submission::getParticipantId));
        return results.stream()
                .filter(result -> submissions.containsKey(result.getSubmissionId()))
                .map(result -> {
                    SubmissionSummaryResponse summary =
                            SubmissionSummaryResponse.fromEntity(submissions.get(result.getSubmissionId()));
                    return new ContestResultResponse(
                            result.getRanking(),
                            summary.id(),
                            summary.code(),
                            summary.title(),
                            authorNames.get(submissions.get(result.getSubmissionId()).getParticipantId()),
                            summary.category(),
                            summary.imageUrl(),
                            result.getAverageScore(),
                            result.getPrizeRank(),
                            result.getPublishedAt());
                })
                .toList();
    }

    /**
     * Tác phẩm đạt giải của các lần công bố đang hiệu lực, năm mới nhất trước rồi theo thứ hạng.
     * Bài hoặc cuộc thi đã bị xoá sau khi công bố thì bỏ qua.
     */
    public List<AwardArchiveResponse> getAwardArchive() {
        List<String> activeIds = publicationRepository.findByStatus(PublicationStatus.PUBLISHED).stream()
                .map(ResultPublication::getId)
                .toList();
        if (activeIds.isEmpty()) {
            return List.of();
        }
        List<ContestResult> awarded = resultRepository.findByPublicationIdInAndPrizeRankIsNotNull(activeIds);
        if (awarded.isEmpty()) {
            return List.of();
        }
        Map<Long, Contest> contests = contestRepository
                .findAllById(awarded.stream().map(ContestResult::getContestId).distinct().toList()).stream()
                .collect(Collectors.toMap(Contest::getId, Function.identity()));
        Map<String, Submission> submissions = submissionRepository
                .findAllById(awarded.stream().map(ContestResult::getSubmissionId).toList()).stream()
                .collect(Collectors.toMap(Submission::getId, Function.identity()));
        Map<String, String> authorNames = userNames(submissions.values().stream().map(Submission::getParticipantId));
        return awarded.stream()
                .filter(result -> contests.containsKey(result.getContestId())
                        && submissions.containsKey(result.getSubmissionId()))
                .map(result -> {
                    Contest contest = contests.get(result.getContestId());
                    Submission submission = submissions.get(result.getSubmissionId());
                    SubmissionSummaryResponse summary = SubmissionSummaryResponse.fromEntity(submission);
                    return new AwardArchiveResponse(
                            summary.id(),
                            summary.code(),
                            String.valueOf(contest.getId()),
                            contest.getTitle(),
                            archiveYear(contest, result),
                            result.getRanking(),
                            result.getPrizeRank(),
                            result.getAverageScore(),
                            summary.title(),
                            authorNames.get(submission.getParticipantId()),
                            summary.category(),
                            summary.imageUrl(),
                            submission.getMetadata(),
                            result.getPublishedAt());
                })
                .sorted(Comparator.comparingInt(AwardArchiveResponse::year).reversed()
                        .thenComparing(AwardArchiveResponse::contestTitle, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparingInt(AwardArchiveResponse::ranking))
                .toList();
    }

    /**
     * Kết quả công bố trước khi có bảng result_publications: gom theo cuộc thi thành một lần công bố PUBLISHED.
     * Gọi một lần khi khởi động (ResultSchemaUpgrade); không có dữ liệu cũ thì không làm gì.
     */
    @Transactional
    public int adoptLegacyResults() {
        List<ContestResult> legacy = resultRepository.findByPublicationIdIsNull();
        Map<Long, List<ContestResult>> byContest = legacy.stream()
                .collect(Collectors.groupingBy(ContestResult::getContestId));
        byContest.forEach((contestId, results) -> {
            ContestResult first = results.get(0);
            ResultPublication publication = new ResultPublication();
            publication.setContestId(contestId);
            publication.setActiveContestId(contestId);
            publication.setStatus(PublicationStatus.PUBLISHED);
            publication.setPublishedBy(first.getPublishedBy());
            publication.setPublishedAt(first.getPublishedAt());
            String publicationId = publicationRepository.save(publication).getId();
            results.forEach(result -> result.setPublicationId(publicationId));
        });
        resultRepository.saveAll(legacy);
        return byContest.size();
    }

    /**
     * Lần công bố PUBLISHED tạo trước khi có cột active_contest_id: gán khóa cho lần mới nhất của mỗi cuộc thi,
     * các lần cũ hơn (nếu lỡ có) chuyển REVOKED để mỗi cuộc thi chỉ còn một lần đang hiệu lực.
     */
    @Transactional
    public int backfillActivePublicationKeys() {
        List<ResultPublication> missing = publicationRepository.findByStatusAndActiveContestIdIsNull(PublicationStatus.PUBLISHED);
        Map<Long, List<ResultPublication>> byContest = missing.stream()
                .collect(Collectors.groupingBy(ResultPublication::getContestId));
        byContest.forEach((contestId, list) -> {
            boolean alreadyKeyed = publicationRepository.findByContestIdOrderByPublishedAtDesc(contestId).stream()
                    .anyMatch(item -> item.getActiveContestId() != null);
            List<ResultPublication> newestFirst = list.stream()
                    .sorted(Comparator.comparing(ResultPublication::getPublishedAt).reversed())
                    .toList();
            for (int i = 0; i < newestFirst.size(); i++) {
                ResultPublication item = newestFirst.get(i);
                if (i == 0 && !alreadyKeyed) {
                    item.setActiveContestId(contestId);
                } else {
                    item.setStatus(PublicationStatus.REVOKED);
                    item.setRevokedBy(item.getPublishedBy());
                    item.setRevokedAt(Instant.now());
                    item.setRevokeReason("Tự động thu hồi: trùng với lần công bố đang hiệu lực");
                }
            }
            publicationRepository.saveAll(newestFirst);
        });
        return missing.size();
    }

    // ------------------------------------------------------------------ tổng hợp và xếp hạng

    private List<Row> buildRows(Contest contest, Map<String, ContestResult> resultBySubmission, Round filterRound) {
        Long contestId = contest.getId();
        List<Submission> submissions = filterRound == null
                ? submissionRepository.findByContestIdAndStatus(String.valueOf(contestId), SubmissionStatus.VERIFIED)
                : submissionResolver.eligibleForRound(contestId, filterRound);
        Map<Long, Round> roundById = roundRepository.findByContestIdOrderByRoundOrderAsc(contestId).stream()
                .collect(Collectors.toMap(Round::getId, Function.identity()));
        Round currentRound = roundById.values().stream().max(Comparator.comparingInt(JudgeService::order)).orElse(null);
        Map<String, List<Evaluation>> finalizedBySubmission = evaluationRepository.findByContestId(contestId).stream()
                .filter(item -> item.getStatus() == EvaluationStatus.FINALIZED)
                .collect(Collectors.groupingBy(Evaluation::getSubmissionId));
        List<JudgeAssignment> assignments = assignmentRepository.findByContestId(contestId);
        Map<Long, Set<String>> eligibleByRound = new HashMap<>();
        String topCriterionId = topCriterionId(contestId);
        Map<String, String> authorNames = userNames(submissions.stream().map(Submission::getParticipantId));

        return submissions.stream().map(submission -> {
            List<Evaluation> finalized = finalizedBySubmission.getOrDefault(submission.getId(), List.of());
            Round scoredRound = filterRound != null ? filterRound : finalized.stream()
                    .map(item -> roundById.get(item.getRoundId()))
                    .filter(Objects::nonNull)
                    .max(Comparator.comparingInt(JudgeService::order))
                    .orElse(null);
            // Vòng đã bị xoá thì vẫn dùng mọi phiếu đã chốt thay vì bỏ trắng điểm
            List<Evaluation> counted = scoredRound == null
                    ? (filterRound == null ? finalized : List.of())
                    : finalized.stream().filter(item -> scoredRound.getId().equals(item.getRoundId())).toList();
            Round targetRound = scoredRound != null ? scoredRound : currentRound;
            Double average = counted.isEmpty() ? null : round1(counted.stream().mapToDouble(Evaluation::getTotalScore).average().orElse(0));
            int assigned = targetRound == null ? 0 : (int) assignments.stream()
                    .filter(item -> targetRound.getId().equals(item.getRoundId()))
                    .filter(item -> item.getSubmissionIds().isEmpty()
                            ? eligibleByRound.computeIfAbsent(targetRound.getId(), id -> submissionResolver
                                    .eligibleForRound(contestId, targetRound).stream()
                                    .map(Submission::getId).collect(Collectors.toSet()))
                                    .contains(submission.getId())
                            : item.getSubmissionIds().contains(submission.getId()))
                    .map(JudgeAssignment::getJudgeId)
                    .distinct()
                    .count();
            return new Row(
                    submission,
                    authorNames.get(submission.getParticipantId()),
                    targetRound,
                    scoredRound == null ? 0 : JudgeService.order(scoredRound),
                    assigned,
                    counted,
                    average,
                    criterionAverage(counted, topCriterionId),
                    resultBySubmission.get(submission.getId()));
        }).toList();
    }

    /**
     * Xếp hạng: vòng đạt được (sâu hơn trước) → điểm trung bình → quy tắc đồng điểm.
     * SHARED_RANK: các bài cùng vòng và cùng điểm nhận cùng thứ hạng (1, 1, 3). Bài chưa có điểm không có hạng.
     */
    private List<Ranked> rank(List<Row> rows, TieBreakRule rule) {
        Comparator<Row> order = Comparator.comparingInt(Row::reachedOrder).reversed()
                .thenComparing(Row::average, Comparator.nullsLast(Comparator.reverseOrder()));
        if (rule == TieBreakRule.TOP_CRITERION) {
            order = order.thenComparing(Row::topCriterion, Comparator.nullsLast(Comparator.reverseOrder()));
        }
        order = order.thenComparing(row -> row.submission().getCreatedAt(), Comparator.nullsLast(Comparator.naturalOrder()));

        List<Row> sorted = rows.stream().sorted(order).toList();
        List<Ranked> ranked = new ArrayList<>();
        Row previous = null;
        Integer previousRank = null;
        int position = 0;
        for (Row row : sorted) {
            if (row.average() == null) {
                ranked.add(new Ranked(row, null));
                continue;
            }
            position++;
            boolean tied = previous != null && rule == TieBreakRule.SHARED_RANK
                    && previous.reachedOrder() == row.reachedOrder()
                    && Math.abs(previous.average() - row.average()) < SCORE_EPSILON;
            Integer rank = tied ? previousRank : Integer.valueOf(position);
            ranked.add(new Ranked(row, rank));
            previous = row;
            previousRank = rank;
        }
        return ranked;
    }

    private ScoringEntryResponse toEntry(Ranked item, Map<String, String> judgeNames) {
        Row row = item.row();
        return new ScoringEntryResponse(
                SubmissionSummaryResponse.fromEntity(row.submission()),
                row.authorName(),
                row.targetRound() == null ? null : String.valueOf(row.targetRound().getId()),
                row.targetRound() == null ? null : row.targetRound().getName(),
                row.assignedJudges(),
                row.counted().size(),
                row.average(),
                row.counted().stream()
                        .map(evaluation -> new JudgeScoreResponse(
                                evaluation.getJudgeId(),
                                judgeNames.get(evaluation.getJudgeId()),
                                evaluation.getTotalScore(),
                                evaluation.getComment(),
                                evaluation.isRecommendNextRound(),
                                evaluation.getFinalizedAt()))
                        .toList(),
                row.result() == null ? null : row.result().getRanking(),
                row.result() == null ? null : row.result().getPrizeRank(),
                item.rank());
    }

    private PublishReadinessResponse computeReadiness(Contest contest) {
        List<String> issues = new ArrayList<>();
        List<Round> rounds = roundRepository.findByContestIdOrderByRoundOrderAsc(contest.getId());
        Round finalRound = rounds.stream().max(Comparator.comparingInt(JudgeService::order)).orElse(null);
        if (finalRound == null) {
            issues.add("Cuộc thi chưa có vòng chấm");
            return new PublishReadinessResponse(false, null, null, null, false, 0, 0, 0, 0, 0, issues);
        }
        List<JudgeAssignment> assignments = assignmentRepository.findByContestId(contest.getId()).stream()
                .filter(item -> finalRound.getId().equals(item.getRoundId()))
                .toList();
        Map<String, Evaluation> evaluationByKey = evaluationRepository.findByContestId(contest.getId()).stream()
                .filter(item -> finalRound.getId().equals(item.getRoundId()))
                .collect(Collectors.toMap(item -> item.getSubmissionId() + "|" + item.getJudgeId(), Function.identity(),
                        (first, second) -> first));
        int assigned = 0;
        int finalized = 0;
        int drafts = 0;
        Set<String> scored = new java.util.HashSet<>();
        for (JudgeAssignment assignment : assignments) {
            for (Submission submission : submissionResolver.forAssignment(assignment, finalRound)) {
                assigned++;
                Evaluation evaluation = evaluationByKey.get(submission.getId() + "|" + assignment.getJudgeId());
                if (evaluation == null) {
                    continue;
                }
                if (evaluation.getStatus() == EvaluationStatus.FINALIZED) {
                    finalized++;
                    scored.add(submission.getId());
                } else {
                    drafts++;
                }
            }
        }
        int missing = assigned - finalized - drafts;
        if (assignments.isEmpty()) {
            issues.add("Vòng \"" + finalRound.getName() + "\" chưa phân công giám khảo");
        }
        if (drafts > 0) {
            issues.add("Còn " + drafts + " phiếu nháp chưa gửi chính thức ở vòng \"" + finalRound.getName() + "\"");
        }
        if (missing > 0) {
            issues.add("Còn " + missing + " phiếu chưa chấm ở vòng \"" + finalRound.getName() + "\"");
        }
        if (!assignments.isEmpty() && scored.isEmpty()) {
            issues.add("Chưa có bài nào được chấm xong");
        }
        LocalDateTime end = finalRound.getEndDate();
        return new PublishReadinessResponse(
                issues.isEmpty(),
                String.valueOf(finalRound.getId()),
                finalRound.getName(),
                end,
                end != null && LocalDateTime.now().isAfter(end),
                assigned,
                finalized,
                drafts,
                missing,
                scored.size(),
                issues);
    }

    /** Trao lần lượt theo thứ hạng; SHARED_RANK: bài đồng hạng với bài vừa nhận giải nhận cùng giải đó */
    private static Map<String, PrizeRank> autoAwards(List<Ranked> ranked, PrizeStructure structure) {
        List<PrizeRank> slots = new ArrayList<>();
        for (PrizeRank prize : PRIZE_ORDER) {
            for (int i = 0; i < structure.slotsFor(prize); i++) {
                slots.add(prize);
            }
        }
        boolean shared = structure.getTieBreakRule() == TieBreakRule.SHARED_RANK;
        Map<String, PrizeRank> prizeBySubmission = new HashMap<>();
        int next = 0;
        Integer previousRank = null;
        PrizeRank previousPrize = null;
        for (Ranked item : ranked) {
            PrizeRank prize;
            if (shared && previousPrize != null && Objects.equals(item.rank(), previousRank)) {
                prize = previousPrize;
            } else {
                prize = next < slots.size() ? slots.get(next++) : null;
            }
            if (prize != null) {
                prizeBySubmission.put(item.row().submission().getId(), prize);
            }
            previousRank = item.rank();
            previousPrize = prize;
        }
        return prizeBySubmission;
    }

    /**
     * Giải ban tổ chức tự chọn: số bài mỗi hạng không vượt số suất. SHARED_RANK: các bài đồng hạng nhận cùng một giải
     * chỉ tính là một suất (khớp cách autoAwards trao).
     */
    private static Map<String, PrizeRank> validateAwards(
            List<PublishResultsRequest.Award> awards, List<Ranked> ranked, PrizeStructure structure) {
        Map<String, Integer> rankById = new HashMap<>();
        ranked.forEach(item -> rankById.put(item.row().submission().getId(), item.rank()));
        boolean shared = structure.getTieBreakRule() == TieBreakRule.SHARED_RANK;
        Map<String, PrizeRank> prizeBySubmission = new HashMap<>();
        Map<PrizeRank, Set<String>> used = new EnumMap<>(PrizeRank.class);
        for (PublishResultsRequest.Award award : awards) {
            if (!rankById.containsKey(award.submissionId())) {
                throw new BadRequestException("Chỉ trao giải cho bài đã được chấm xong của cuộc thi này");
            }
            if (prizeBySubmission.putIfAbsent(award.submissionId(), award.prizeRank()) != null) {
                throw new BadRequestException("Mỗi bài chỉ nhận một giải");
            }
            Set<String> slotKeys = used.computeIfAbsent(award.prizeRank(), key -> new HashSet<>());
            slotKeys.add(shared ? "rank:" + rankById.get(award.submissionId()) : award.submissionId());
            int count = slotKeys.size();
            int slots = structure.slotsFor(award.prizeRank());
            if (count > slots) {
                throw new BadRequestException(String.format("%s chỉ có %d suất theo cơ cấu giải của cuộc thi",
                        PRIZE_LABELS.get(award.prizeRank()), slots));
            }
        }
        return prizeBySubmission;
    }

    /** Tiêu chí có trọng số cao nhất (bằng nhau thì tiêu chí đứng trước), dùng cho TOP_CRITERION */
    private String topCriterionId(Long contestId) {
        return criterionRepository.findByContestIdOrderByDisplayOrderAsc(contestId).stream()
                .max(Comparator.comparingDouble(JudgingCriterion::getWeight)
                        .thenComparing(Comparator.comparingInt(JudgingCriterion::getDisplayOrder).reversed()))
                .map(JudgingCriterion::getId)
                .orElse(null);
    }

    private static Double criterionAverage(List<Evaluation> evaluations, String criterionId) {
        if (criterionId == null) {
            return null;
        }
        List<Double> values = evaluations.stream()
                .flatMap(evaluation -> evaluation.getScores().stream())
                .filter(score -> criterionId.equals(score.criterionId()))
                .map(CriterionScore::score)
                .toList();
        return values.isEmpty() ? null : values.stream().mapToDouble(Double::doubleValue).average().orElse(0);
    }

    private static boolean matchesCategory(Submission submission, String category) {
        if (category == null || category.isBlank()) {
            return true;
        }
        return submission.getCategory() != null && submission.getCategory().trim().equalsIgnoreCase(category.trim());
    }

    private static double round1(double value) {
        return Math.round(value * 10) / 10.0;
    }

    // ------------------------------------------------------------------ kho lưu trữ

    private Optional<ResultPublication> activePublication(Long contestId) {
        return publicationRepository.findFirstByContestIdAndStatus(contestId, PublicationStatus.PUBLISHED);
    }

    private PrizeStructure loadPrizeStructure(Long contestId) {
        return prizeStructureRepository.findByContestId(contestId).orElseGet(() -> PrizeStructure.defaults(contestId));
    }

    /** Gọi Archive Service (tv2) cho một bài đạt giải; bài không có ảnh hợp lệ thì không đưa vào kho */
    private Long archiveAward(Contest contest, ContestResult result, Row row) {
        String imageUrl = row.submission().getImageUrl();
        if (imageUrl == null || imageUrl.isBlank() || imageUrl.length() > ARCHIVE_IMAGE_MAX_LENGTH) {
            log.warn("Bỏ qua lưu trữ bài {}: ảnh trống hoặc dài quá {} ký tự", result.getSubmissionId(), ARCHIVE_IMAGE_MAX_LENGTH);
            return null;
        }
        DigitalArchiveRequest request = new DigitalArchiveRequest();
        request.setTitle(row.submission().getTitle());
        request.setImageUrl(imageUrl);
        request.setArchiveYear(archiveYear(contest, result));
        request.setAwardName(PRIZE_LABELS.get(result.getPrizeRank()));
        request.setContestId(contest.getId());
        request.setDescription(String.format(Locale.ROOT, "Hạng %d · %.1f/10 điểm · Tác giả: %s",
                result.getRanking(), result.getAverageScore(),
                row.authorName() == null ? "Thí sinh" : row.authorName()));
        return archiveService.createArchive(request).getId();
    }

    /** Bản lưu trữ có thể đã bị quản trị viên xoá tay; khi đó coi như đã gỡ */
    private void removeArchive(Long archiveId) {
        try {
            archiveService.deleteArchive(archiveId);
        } catch (ResourceNotFoundException ex) {
            log.info("Bản lưu trữ {} không còn, bỏ qua", archiveId);
        }
    }

    private static int archiveYear(Contest contest, ContestResult result) {
        if (contest.getEndDate() != null) {
            return contest.getEndDate().getYear();
        }
        return result.getPublishedAt().atZone(ZoneId.systemDefault()).getYear();
    }

    private Map<String, String> userNames(Stream<String> ids) {
        Set<String> uniqueIds = ids.filter(Objects::nonNull).collect(Collectors.toSet());
        if (uniqueIds.isEmpty()) {
            // HashMap thay vì Map.of(): Map.of().get(null) ném NullPointerException khi bài thiếu participantId
            return new HashMap<>();
        }
        return userRepository.findAllById(uniqueIds).stream()
                .collect(Collectors.toMap(User::getId, User::getName));
    }

    private Contest requireContest(Long contestId) {
        return contestRepository.findById(contestId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cuộc thi"));
    }

    private Round requireRound(Long contestId, Long roundId) {
        return roundRepository.findByContestIdOrderByRoundOrderAsc(contestId).stream()
                .filter(round -> round.getId().equals(roundId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy vòng chấm của cuộc thi"));
    }
}
