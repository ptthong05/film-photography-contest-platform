package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.backend.dto.ContestScoringResponse;
import com.example.backend.dto.DigitalArchiveRequest;
import com.example.backend.dto.DigitalArchiveResponse;
import com.example.backend.dto.PublishReadinessResponse;
import com.example.backend.dto.PublishResultsRequest;
import com.example.backend.dto.ScoringEntryResponse;
import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestResult;
import com.example.backend.entity.Evaluation;
import com.example.backend.entity.JudgeAssignment;
import com.example.backend.entity.JudgingCriterion;
import com.example.backend.entity.PrizeStructure;
import com.example.backend.entity.ResultPublication;
import com.example.backend.entity.Round;
import com.example.backend.entity.Submission;
import com.example.backend.entity.embedded.CriterionScore;
import com.example.backend.enums.EvaluationStatus;
import com.example.backend.enums.PrizeRank;
import com.example.backend.enums.Role;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.enums.TieBreakRule;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.ConflictException;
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
import com.example.backend.service.AssignedSubmissionResolver;
import com.example.backend.service.DigitalArchiveService;
import com.example.backend.service.ResultService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

/** Minh chứng task: Xếp hạng và đồng điểm, tổng hợp theo category/vòng, Điều kiện công bố, công bố đồng thời */
@ExtendWith(MockitoExtension.class)
class RankingAndReadinessTest {

    static final AuthenticatedUser ORGANIZER = new AuthenticatedUser("org-1", "org@gmail.com", Role.ORGANIZER);

    @Mock ContestRepository contests;
    @Mock RoundRepository rounds;
    @Mock SubmissionRepository submissions;
    @Mock EvaluationRepository evaluations;
    @Mock JudgeAssignmentRepository assignments;
    @Mock ContestResultRepository results;
    @Mock ResultPublicationRepository publications;
    @Mock PrizeStructureRepository prizeStructures;
    @Mock JudgingCriterionRepository criteria;
    @Mock UserRepository users;
    @Mock DigitalArchiveService archiveService;
    @Mock AssignedSubmissionResolver resolver;
    ResultService service;

    Round round;
    JudgingCriterion composition;
    JudgingCriterion technique;
    Submission best;
    Submission tiedStrong;
    Submission tiedWeak;
    List<Evaluation> stored;
    PrizeStructure structure;

    @BeforeEach
    void init() {
        service = new ResultService(contests, rounds, submissions, evaluations, assignments, results, publications,
                prizeStructures, criteria, users, archiveService, resolver);
        Contest contest = new Contest();
        contest.setId(1L);
        contest.setTitle("Phố cũ trên phim");
        contest.setEndDate(LocalDateTime.of(2026, 12, 31, 23, 59));
        round = new Round();
        round.setId(10L);
        round.setContest(contest);
        round.setName("Vòng chung khảo");
        round.setRoundOrder(1);
        composition = criterion("Bố cục", 60, 0);
        technique = criterion("Kỹ thuật phim", 40, 1);
        best = submission("Ngõ nhỏ", "Đường phố");
        tiedStrong = submission("Chợ sớm", "Đời sống");
        tiedWeak = submission("Hoàng hôn", "Phong cảnh");
        // best 9.0; tiedStrong và tiedWeak cùng 8.0 nhưng tiedStrong cao hơn ở tiêu chí trọng số lớn nhất
        stored = new ArrayList<>(List.of(
                finalized(best, "judge-1", 9.0, 9, 9),
                finalized(tiedStrong, "judge-1", 8.0, 9, 6.5),
                finalized(tiedWeak, "judge-1", 8.0, 7, 9.5)));
        structure = PrizeStructure.defaults(1L);

        JudgeAssignment assignment = new JudgeAssignment();
        assignment.setContestId(1L);
        assignment.setRoundId(10L);
        assignment.setJudgeId("judge-1");
        List<Submission> all = List.of(best, tiedStrong, tiedWeak);
        lenient().when(contests.findById(1L)).thenReturn(Optional.of(contest));
        lenient().when(rounds.findByContestIdOrderByRoundOrderAsc(1L)).thenReturn(List.of(round));
        lenient().when(submissions.findByContestIdAndStatus("1", SubmissionStatus.VERIFIED)).thenReturn(all);
        lenient().when(submissions.findAllById(anyIterable())).thenReturn(all);
        lenient().when(evaluations.findByContestId(1L)).thenAnswer(call -> stored);
        lenient().when(assignments.findByContestId(1L)).thenReturn(List.of(assignment));
        lenient().when(resolver.forAssignment(any(JudgeAssignment.class), any(Round.class))).thenReturn(all);
        lenient().when(resolver.eligibleForRound(eq(1L), any(Round.class))).thenReturn(all);
        lenient().when(criteria.findByContestIdOrderByDisplayOrderAsc(1L)).thenReturn(List.of(composition, technique));
        lenient().when(prizeStructures.findByContestId(1L)).thenAnswer(call -> Optional.of(structure));
        lenient().when(publications.saveAndFlush(any(ResultPublication.class))).thenAnswer(call -> call.getArgument(0));
        lenient().when(archiveService.createArchive(any(DigitalArchiveRequest.class))).thenAnswer(call -> {
            DigitalArchiveResponse archived = new DigitalArchiveResponse();
            archived.setId(99L);
            return archived;
        });
    }

    @Test
    void readinessBlocksPublishingUntilEveryAssignedEvaluationIsFinal() {
        Evaluation draft = finalized(best, "judge-2", 0, 5, 5);
        draft.setStatus(EvaluationStatus.DRAFT);
        stored.add(draft);
        JudgeAssignment second = new JudgeAssignment();
        second.setContestId(1L);
        second.setRoundId(10L);
        second.setJudgeId("judge-2");
        JudgeAssignment first = new JudgeAssignment();
        first.setContestId(1L);
        first.setRoundId(10L);
        first.setJudgeId("judge-1");
        when(assignments.findByContestId(1L)).thenReturn(List.of(first, second));

        PublishReadinessResponse readiness = service.getReadiness(1L);

        assertThat(readiness.ready()).isFalse();
        assertThat(readiness.assignedEvaluations()).isEqualTo(6);
        assertThat(readiness.finalizedEvaluations()).isEqualTo(3);
        assertThat(readiness.draftEvaluations()).isEqualTo(1);
        assertThat(readiness.missingEvaluations()).isEqualTo(2);
        assertThat(readiness.issues()).anyMatch(issue -> issue.contains("phiếu nháp"))
                .anyMatch(issue -> issue.contains("phiếu chưa chấm"));
        assertThatThrownBy(() -> service.publish(1L, new PublishResultsRequest(null), ORGANIZER))
                .isInstanceOf(ConflictException.class).hasMessageContaining("Chưa đủ điều kiện công bố");
        verify(publications, never()).saveAndFlush(any());
    }

    @Test
    void sharedRankGivesTiedSubmissionsSameRankAndSamePrize() {
        structure.setTieBreakRule(TieBreakRule.SHARED_RANK);
        structure.setHonorableCount(0);

        Map<String, ContestResult> published = publish();

        assertThat(published.get(best.getId()).getRanking()).isEqualTo(1);
        assertThat(published.get(tiedStrong.getId()).getRanking()).isEqualTo(2);
        assertThat(published.get(tiedWeak.getId()).getRanking()).isEqualTo(2);
        assertThat(published.get(best.getId()).getPrizeRank()).isEqualTo(PrizeRank.FIRST);
        assertThat(published.get(tiedStrong.getId()).getPrizeRank()).isEqualTo(PrizeRank.SECOND);
        assertThat(published.get(tiedWeak.getId()).getPrizeRank()).isEqualTo(PrizeRank.SECOND);
    }

    @Test
    void manualAwardsCountTiedSubmissionsAsOneSlotOnlyUnderSharedRank() {
        structure.setSecondCount(1);
        List<PublishResultsRequest.Award> bothSecond = List.of(
                new PublishResultsRequest.Award(tiedStrong.getId(), PrizeRank.SECOND),
                new PublishResultsRequest.Award(tiedWeak.getId(), PrizeRank.SECOND));

        // Quy tắc mặc định: hai bài là hai suất -> vượt 1 suất Giải Nhì
        assertThatThrownBy(() -> service.publish(1L, new PublishResultsRequest(bothSecond), ORGANIZER))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("chỉ có 1 suất");

        // Đồng hạng: hai bài cùng hạng 2 nhận chung một suất Giải Nhì
        structure.setTieBreakRule(TieBreakRule.SHARED_RANK);
        when(results.saveAll(anyIterable())).thenAnswer(call -> call.getArgument(0));
        service.publish(1L, new PublishResultsRequest(bothSecond), ORGANIZER);
        verify(publications).saveAndFlush(any(ResultPublication.class));
    }

    @Test
    void topCriterionRuleBreaksTieByHighestWeightCriterion() {
        structure.setTieBreakRule(TieBreakRule.TOP_CRITERION);

        Map<String, ContestResult> published = publish();

        assertThat(published.get(tiedStrong.getId()).getRanking()).isEqualTo(2);
        assertThat(published.get(tiedWeak.getId()).getRanking()).isEqualTo(3);
        assertThat(published.get(tiedStrong.getId()).getPrizeRank()).isEqualTo(PrizeRank.SECOND);
        assertThat(published.get(tiedWeak.getId()).getPrizeRank()).isEqualTo(PrizeRank.THIRD);
    }

    @Test
    void scoringCanBeAggregatedPerCategory() {
        ContestScoringResponse street = service.getScoring(1L, null, "đường phố");
        ContestScoringResponse round10 = service.getScoring(1L, 10L, null);

        assertThat(street.entries()).extracting(entry -> entry.submission().title()).containsExactly("Ngõ nhỏ");
        assertThat(street.entries().get(0).viewRank()).isEqualTo(1);
        assertThat(round10.entries()).extracting(ScoringEntryResponse::averageScore).containsExactly(9.0, 8.0, 8.0);
    }

    @Test
    void secondConcurrentPublishIsRejectedByActiveKey() {
        when(publications.saveAndFlush(any(ResultPublication.class)))
                .thenThrow(new DataIntegrityViolationException("Duplicate entry '1' for key 'uk_publication_active_contest'"));

        assertThatThrownBy(() -> service.publish(1L, new PublishResultsRequest(null), ORGANIZER))
                .isInstanceOf(ConflictException.class).hasMessageContaining("đã được công bố");
        verify(results, never()).saveAll(anyIterable());
    }

    @SuppressWarnings("unchecked")
    private Map<String, ContestResult> publish() {
        ArgumentCaptor<ResultPublication> publication = ArgumentCaptor.forClass(ResultPublication.class);
        ArgumentCaptor<List<ContestResult>> saved = ArgumentCaptor.forClass(List.class);
        when(results.saveAll(saved.capture())).thenAnswer(call -> call.getArgument(0));
        service.publish(1L, new PublishResultsRequest(null), ORGANIZER);
        verify(publications).saveAndFlush(publication.capture());
        assertThat(publication.getValue().getActiveContestId()).isEqualTo(1L);
        return saved.getValue().stream().collect(Collectors.toMap(ContestResult::getSubmissionId, item -> item));
    }

    private Evaluation finalized(Submission submission, String judgeId, double total, double compositionScore, double techniqueScore) {
        Evaluation value = new Evaluation();
        value.setSubmissionId(submission.getId());
        value.setContestId(1L);
        value.setRoundId(10L);
        value.setJudgeId(judgeId);
        value.setTotalScore(total);
        value.setStatus(EvaluationStatus.FINALIZED);
        value.setScores(new ArrayList<>(List.of(
                new CriterionScore(composition.getId(), compositionScore),
                new CriterionScore(technique.getId(), techniqueScore))));
        return value;
    }

    private static JudgingCriterion criterion(String name, double weight, int order) {
        JudgingCriterion value = new JudgingCriterion();
        value.setContestId(1L);
        value.setName(name);
        value.setMaxScore(10);
        value.setWeight(weight);
        value.setDisplayOrder(order);
        return value;
    }

    private static Submission submission(String title, String category) {
        Submission value = new Submission();
        value.setTitle(title);
        value.setCategory(category);
        value.setContestId("1");
        value.setImageUrl("https://picsum.photos/" + title.length());
        value.setStatus(SubmissionStatus.VERIFIED);
        return value;
    }
}
