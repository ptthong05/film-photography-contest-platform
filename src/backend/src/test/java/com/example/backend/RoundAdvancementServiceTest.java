package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.backend.dto.AdvancementCandidateResponse;
import com.example.backend.dto.AdvancementDecisionResponse;
import com.example.backend.dto.AdvancementOverviewResponse;
import com.example.backend.dto.AdvancementRequest;
import com.example.backend.entity.Contest;
import com.example.backend.entity.Evaluation;
import com.example.backend.entity.JudgeAssignment;
import com.example.backend.entity.Round;
import com.example.backend.entity.RoundAdvancement;
import com.example.backend.entity.Submission;
import com.example.backend.enums.AdvancementDecision;
import com.example.backend.enums.EvaluationStatus;
import com.example.backend.enums.PublicationStatus;
import com.example.backend.enums.Role;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.ConflictException;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.EvaluationRepository;
import com.example.backend.repository.JudgeAssignmentRepository;
import com.example.backend.repository.ResultPublicationRepository;
import com.example.backend.repository.RoundAdvancementRepository;
import com.example.backend.repository.RoundRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.AssignedSubmissionResolver;
import com.example.backend.service.RoundAdvancementService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Minh chứng task Chuyển vòng: xét bài đủ điều kiện, lưu danh sách qua vòng và lịch sử quyết định */
@ExtendWith(MockitoExtension.class)
class RoundAdvancementServiceTest {

    static final AuthenticatedUser ORGANIZER = new AuthenticatedUser("org-1", "org@gmail.com", Role.ORGANIZER);

    @Mock ContestRepository contests;
    @Mock RoundRepository rounds;
    @Mock JudgeAssignmentRepository assignments;
    @Mock EvaluationRepository evaluations;
    @Mock RoundAdvancementRepository advancements;
    @Mock ResultPublicationRepository publications;
    @Mock SubmissionRepository submissions;
    @Mock UserRepository users;
    @Mock AssignedSubmissionResolver resolver;
    RoundAdvancementService service;

    Round first;
    Round second;
    Submission a;
    Submission b;
    Submission c;
    Submission d;
    List<Evaluation> allEvaluations;

    @BeforeEach
    void init() {
        service = new RoundAdvancementService(contests, rounds, assignments, evaluations, advancements, publications,
                submissions, users, resolver);
        Contest contest = new Contest();
        contest.setId(1L);
        first = round(10L, 1, "Vòng sơ khảo", contest);
        second = round(11L, 2, "Vòng chung khảo", contest);
        a = submission("A");
        b = submission("B");
        c = submission("C");
        d = submission("D");
        // a: 9/9, b: 8/8, c: 8/8 (bằng b), d: mới 1/2 giám khảo chốt -> chưa đủ điều kiện
        allEvaluations = new ArrayList<>(List.of(
                finalized(a, "judge-1", 9), finalized(a, "judge-2", 9),
                finalized(b, "judge-1", 8), finalized(b, "judge-2", 8),
                finalized(c, "judge-1", 8), finalized(c, "judge-2", 8),
                finalized(d, "judge-1", 7)));

        lenient().when(contests.existsById(1L)).thenReturn(true);
        lenient().when(rounds.findByContestIdOrderByRoundOrderAsc(1L)).thenReturn(List.of(first, second));
        lenient().when(resolver.eligibleForRound(1L, first)).thenReturn(List.of(a, b, c, d));
        lenient().when(resolver.forAssignment(any(JudgeAssignment.class), eq(first))).thenReturn(List.of(a, b, c, d));
        lenient().when(assignments.findByContestId(1L)).thenReturn(List.of(assignment("judge-1"), assignment("judge-2")));
        lenient().when(evaluations.findByContestId(1L)).thenAnswer(call -> allEvaluations);
        lenient().when(advancements.saveAllAndFlush(anyIterable())).thenAnswer(call -> call.getArgument(0));
        lenient().when(advancements.findByCurrentKeyIn(anyCollection())).thenReturn(List.of());
        lenient().when(submissions.findAllById(anyIterable())).thenReturn(List.of(a, b, c, d));
        lenient().when(users.findAllById(anyIterable())).thenReturn(List.of());
    }

    @Test
    void overviewShowsWhichSubmissionsAreEligible() {
        AdvancementOverviewResponse overview = service.getOverview(1L, 10L);

        assertThat(overview.nextRoundName()).isEqualTo("Vòng chung khảo");
        assertThat(overview.eligibleCount()).isEqualTo(3);
        AdvancementCandidateResponse pending = overview.candidates().stream()
                .filter(item -> item.submissionId().equals(d.getId())).findFirst().orElseThrow();
        assertThat(pending.eligible()).isFalse();
        assertThat(pending.ineligibleReason()).isEqualTo("Còn 1/2 giám khảo chưa chốt phiếu");
    }

    @Test
    void topNAdvancesBestAndRecordsEliminatedOnes() {
        Map<String, AdvancementDecision> decided = decide(new AdvancementRequest(null, AdvancementRequest.Mode.TOP_N, null, 1, null, "Chọn bài xuất sắc nhất", null, null));

        assertThat(decided).containsEntry(a.getId(), AdvancementDecision.ADVANCED)
                .containsEntry(b.getId(), AdvancementDecision.ELIMINATED)
                .containsEntry(c.getId(), AdvancementDecision.ELIMINATED)
                .doesNotContainKey(d.getId());
    }

    @Test
    void tiesAtTheCutoffAdvanceTogether() {
        Map<String, AdvancementDecision> decided = decide(new AdvancementRequest(null, AdvancementRequest.Mode.TOP_N, null, 2, null, null, null, null));

        assertThat(decided.values()).containsOnly(AdvancementDecision.ADVANCED).hasSize(3);
    }

    @Test
    void minScoreRuleAndManualRuleOnlyAcceptEligibleSubmissions() {
        Map<String, AdvancementDecision> decided = decide(new AdvancementRequest(null, AdvancementRequest.Mode.MIN_SCORE, null, null, 8.5, null, null, null));
        assertThat(decided).containsEntry(a.getId(), AdvancementDecision.ADVANCED)
                .containsEntry(b.getId(), AdvancementDecision.ELIMINATED);

        assertThatThrownBy(() -> service.decide(1L, 10L,
                new AdvancementRequest(null, AdvancementRequest.Mode.MANUAL, List.of(d.getId()), null, null, null, null, null), ORGANIZER))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("chưa đủ điều kiện");
    }

    @Test
    void newDecisionSupersedesPreviousButKeepsIt() {
        RoundAdvancement previous = new RoundAdvancement();
        previous.setCurrentKey(RoundAdvancement.keyOf(10L, a.getId()));
        when(advancements.findByCurrentKeyIn(anyCollection())).thenReturn(List.of(previous));

        decide(new AdvancementRequest(null, AdvancementRequest.Mode.TOP_N, null, 1, null, null, null, null));

        assertThat(previous.isCurrent()).isFalse();
        verify(advancements).saveAllAndFlush(List.of(previous));
    }

    @Test
    void guardsLastRoundPublishedContestAndAlreadyScoredSubmissions() {
        assertThatThrownBy(() -> service.decide(1L, 11L, new AdvancementRequest(null, AdvancementRequest.Mode.TOP_N, null, 1, null, null, null, null), ORGANIZER))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("chưa có vòng sau");

        // b đã được chấm ở vòng chung khảo -> không loại được
        Evaluation scoredLater = finalized(b, "judge-3", 8);
        scoredLater.setRoundId(11L);
        allEvaluations.add(scoredLater);
        assertThatThrownBy(() -> service.decide(1L, 10L, new AdvancementRequest(null, AdvancementRequest.Mode.TOP_N, null, 1, null, null, null, null), ORGANIZER))
                .isInstanceOf(ConflictException.class).hasMessageContaining("không thể loại");

        when(publications.existsByContestIdAndStatus(1L, PublicationStatus.PUBLISHED)).thenReturn(true);
        assertThatThrownBy(() -> service.decide(1L, 10L, new AdvancementRequest(null, AdvancementRequest.Mode.TOP_N, null, 1, null, null, null, null), ORGANIZER))
                .isInstanceOf(ConflictException.class).hasMessageContaining("thu hồi");
    }

    @Test
    void lastRoundCreatesNextJudgingRoundWhenDeadlineGiven() {
        when(rounds.findByContestIdOrderByRoundOrderAsc(1L)).thenReturn(List.of(first));
        when(rounds.save(any(Round.class))).thenAnswer(call -> {
            Round saved = call.getArgument(0);
            saved.setId(12L);
            return saved;
        });
        LocalDate deadline = LocalDate.now().plusDays(7);

        List<AdvancementDecisionResponse> result = service.decide(1L, 10L,
                new AdvancementRequest(null, AdvancementRequest.Mode.TOP_N, null, 1, null, null, null, deadline), ORGANIZER);

        ArgumentCaptor<Round> created = ArgumentCaptor.forClass(Round.class);
        verify(rounds).save(created.capture());
        assertThat(created.getValue().getRoundOrder()).isEqualTo(2);
        assertThat(created.getValue().getName()).isEqualTo("Vòng chấm 2");
        assertThat(created.getValue().getEndDate()).isEqualTo(deadline.atTime(LocalTime.of(23, 59)));
        assertThat(result).allSatisfy(item -> assertThat(item.toRoundName()).isEqualTo("Vòng chấm 2"));
    }

    @Test
    void lastRoundWithoutDeadlineOrWithPastDeadlineIsRejected() {
        when(rounds.findByContestIdOrderByRoundOrderAsc(1L)).thenReturn(List.of(first));

        assertThatThrownBy(() -> service.decide(1L, 10L,
                new AdvancementRequest(null, AdvancementRequest.Mode.TOP_N, null, 1, null, null, null, null), ORGANIZER))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("hạn chấm");
        assertThatThrownBy(() -> service.decide(1L, 10L,
                new AdvancementRequest(null, AdvancementRequest.Mode.TOP_N, null, 1, null, null, null, LocalDate.now().minusDays(1)), ORGANIZER))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("từ hôm nay");
        verify(rounds, org.mockito.Mockito.never()).save(any());
    }

    @SuppressWarnings("unchecked")
    private Map<String, AdvancementDecision> decide(AdvancementRequest request) {
        List<AdvancementDecisionResponse> result = service.decide(1L, 10L, request, ORGANIZER);
        ArgumentCaptor<List<RoundAdvancement>> saved = ArgumentCaptor.forClass(List.class);
        verify(advancements, org.mockito.Mockito.atLeastOnce()).saveAllAndFlush(saved.capture());
        List<RoundAdvancement> decisions = saved.getAllValues().get(saved.getAllValues().size() - 1);
        assertThat(decisions).allSatisfy(item -> {
            assertThat(item.isCurrent()).isTrue();
            assertThat(item.getToRoundId()).isEqualTo(11L);
            assertThat(item.getDecidedBy()).isEqualTo("org-1");
        });
        assertThat(result).hasSameSizeAs(decisions);
        return decisions.stream().collect(Collectors.toMap(RoundAdvancement::getSubmissionId, RoundAdvancement::getDecision));
    }

    private static Round round(Long id, int order, String name, Contest contest) {
        Round value = new Round();
        value.setId(id);
        value.setRoundOrder(order);
        value.setName(name);
        value.setContest(contest);
        return value;
    }

    private static Submission submission(String title) {
        Submission value = new Submission();
        value.setTitle(title);
        value.setContestId("1");
        return value;
    }

    private static JudgeAssignment assignment(String judgeId) {
        JudgeAssignment value = new JudgeAssignment();
        value.setContestId(1L);
        value.setRoundId(10L);
        value.setJudgeId(judgeId);
        return value;
    }

    private static Evaluation finalized(Submission submission, String judgeId, double total) {
        Evaluation value = new Evaluation();
        value.setSubmissionId(submission.getId());
        value.setContestId(1L);
        value.setRoundId(10L);
        value.setJudgeId(judgeId);
        value.setTotalScore(total);
        value.setStatus(EvaluationStatus.FINALIZED);
        return value;
    }
}
