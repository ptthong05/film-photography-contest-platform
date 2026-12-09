package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.backend.dto.EvaluationHistoryResponse;
import com.example.backend.dto.EvaluationRequest;
import com.example.backend.dto.EvaluationResponse;
import com.example.backend.dto.JudgeSubmissionResponse;
import com.example.backend.entity.Contest;
import com.example.backend.entity.Evaluation;
import com.example.backend.entity.EvaluationAudit;
import com.example.backend.entity.JudgeAssignment;
import com.example.backend.entity.JudgingCriterion;
import com.example.backend.entity.Round;
import com.example.backend.entity.Submission;
import com.example.backend.entity.embedded.CriterionScore;
import com.example.backend.enums.EvaluationAuditAction;
import com.example.backend.enums.EvaluationStatus;
import com.example.backend.enums.PublicationStatus;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.ConflictException;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.EvaluationAuditRepository;
import com.example.backend.repository.EvaluationRepository;
import com.example.backend.repository.JudgeAssignmentRepository;
import com.example.backend.repository.JudgingCriterionRepository;
import com.example.backend.repository.ResultPublicationRepository;
import com.example.backend.repository.RoundRepository;
import com.example.backend.service.AssignedSubmissionResolver;
import com.example.backend.service.JudgeService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * Minh chứng các task: API bài được giao (phạm vi, ẩn tác giả), API chấm & lưu nháp, BR-007 chặn hết hạn vòng,
 * API lịch sử chấm, chốt phiếu (khóa sau chốt, ghi audit).
 */
@ExtendWith(MockitoExtension.class)
class JudgeServiceTest {

    @Mock JudgeAssignmentRepository assignments;
    @Mock ContestRepository contests;
    @Mock RoundRepository rounds;
    @Mock AssignedSubmissionResolver resolver;
    @Mock EvaluationRepository evaluations;
    @Mock EvaluationAuditRepository audits;
    @Mock JudgingCriterionRepository criteria;
    @Mock ResultPublicationRepository publications;
    JudgeService service;

    Contest contest;
    Round round;
    Submission submission;
    JudgingCriterion composition;
    JudgingCriterion technique;

    @BeforeEach
    void init() {
        service = new JudgeService(assignments, contests, rounds, resolver, evaluations, audits, criteria, publications);
        contest = new Contest();
        contest.setId(1L);
        contest.setTitle("Film 35mm");
        round = round(10L, 1, LocalDateTime.now().plusDays(3));
        submission = new Submission();
        submission.setTitle("Hoàng hôn");
        submission.setParticipantId("participant-1");
        submission.setCategory("Phong cảnh");
        submission.setImageUrl("https://picsum.photos/1");
        composition = criterion("Bố cục", 10, 60, 0);
        technique = criterion("Kỹ thuật phim", 10, 40, 1);

        JudgeAssignment assignment = new JudgeAssignment();
        assignment.setContestId(1L);
        assignment.setRoundId(10L);
        assignment.setJudgeId("judge-1");
        lenient().when(assignments.findByJudgeId("judge-1")).thenReturn(List.of(assignment));
        lenient().when(contests.findAllById(anyIterable())).thenReturn(List.of(contest));
        lenient().when(rounds.findAllById(anyIterable())).thenReturn(List.of(round));
        lenient().when(resolver.forAssignment(any(JudgeAssignment.class), any(Round.class))).thenReturn(List.of(submission));
        lenient().when(criteria.findByContestIdOrderByDisplayOrderAsc(1L)).thenReturn(List.of(composition, technique));
        lenient().when(evaluations.saveAndFlush(any(Evaluation.class))).thenAnswer(call -> call.getArgument(0));
        lenient().when(evaluations.findBySubmissionIdAndRoundIdAndJudgeId(any(), any(), any())).thenReturn(Optional.empty());
    }

    @Test
    void submissionOutsideAssignmentIsNotFound() {
        assertThatThrownBy(() -> service.getAssignedSubmission("judge-1", "another-submission"))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.saveEvaluation("judge-1", "another-submission", draft(score(composition, 8))))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void judgeOnlySeesAssignedSubmissionsWithAuthorHidden() {
        List<JudgeSubmissionResponse> list = service.getAssignedSubmissions("judge-1");

        assertThat(list).singleElement().satisfies(item -> {
            assertThat(item.id()).isEqualTo(submission.getId());
            assertThat(item.authorName()).isNull();
            assertThat(item.evaluationStatus()).isEqualTo("NOT_STARTED");
        });
        assertThat(service.getAssignedSubmissions("judge-without-assignment")).isEmpty();
    }

    @Test
    void draftCanBeSavedManyTimesThenFinalizedWithWeightedScoreAndAudit() {
        EvaluationResponse first = service.saveEvaluation("judge-1", submission.getId(), draft(score(composition, 8)));
        assertThat(first.status()).isEqualTo(EvaluationStatus.DRAFT);

        ArgumentCaptor<Evaluation> saved = ArgumentCaptor.forClass(Evaluation.class);
        verify(evaluations).saveAndFlush(saved.capture());
        Evaluation stored = saved.getValue();
        when(evaluations.findBySubmissionIdAndRoundIdAndJudgeId(submission.getId(), 10L, "judge-1"))
                .thenReturn(Optional.of(stored));

        EvaluationResponse last = service.saveEvaluation("judge-1", submission.getId(), new EvaluationRequest(
                List.of(score(composition, 8), score(technique, 7)), "Bố cục chắc, màu đẹp", "ghi chú riêng", true, true));

        // (8/10 × 60 + 7/10 × 40) / 100 × 10 = 7.6
        assertThat(last.status()).isEqualTo(EvaluationStatus.FINALIZED);
        assertThat(last.totalScore()).isEqualTo(7.6);
        assertThat(stored.getFinalizedAt()).isNotNull();
        ArgumentCaptor<EvaluationAudit> audit = ArgumentCaptor.forClass(EvaluationAudit.class);
        verify(audits, org.mockito.Mockito.times(2)).save(audit.capture());
        assertThat(audit.getAllValues()).extracting(EvaluationAudit::getAction)
                .containsExactly(EvaluationAuditAction.DRAFT_CREATED, EvaluationAuditAction.FINALIZED);
        assertThat(audit.getAllValues().get(1).getTotalScore()).isEqualTo(7.6);
        assertThat(audit.getAllValues().get(1).getScoresSnapshot()).contains(composition.getId() + "=8.0");
    }

    @Test
    void finalizedEvaluationIsLocked() {
        Evaluation finalized = evaluation(EvaluationStatus.FINALIZED, 10L);
        when(evaluations.findBySubmissionIdAndRoundIdAndJudgeId(submission.getId(), 10L, "judge-1"))
                .thenReturn(Optional.of(finalized));

        assertThatThrownBy(() -> service.saveEvaluation("judge-1", submission.getId(), draft(score(composition, 9))))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("không thể chỉnh sửa");
        verify(evaluations, never()).saveAndFlush(any());
        verify(audits, never()).save(any());
    }

    @Test
    void publishedContestCannotBeScored() {
        assertThat(service.getAssignedSubmissions("judge-1")).singleElement()
                .satisfies(item -> assertThat(item.resultPublished()).isFalse());
        when(publications.existsByContestIdAndStatus(1L, PublicationStatus.PUBLISHED)).thenReturn(true);

        // Danh sách báo cuộc thi đã công bố để giao diện khoá nút chấm
        assertThat(service.getAssignedSubmissions("judge-1")).singleElement()
                .satisfies(item -> assertThat(item.resultPublished()).isTrue());

        assertThatThrownBy(() -> service.saveEvaluation("judge-1", submission.getId(), draft(score(composition, 8))))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("công bố");
    }

    @Test
    void roundPastEndDateRejectsScoring() {
        round.setEndDate(LocalDateTime.now().minusMinutes(1));

        assertThatThrownBy(() -> service.saveEvaluation("judge-1", submission.getId(), draft(score(composition, 8))))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("hết thời hạn");
    }

    @Test
    void scoresMustRespectCriteriaLimitsAndStep() {
        assertThatThrownBy(() -> service.saveEvaluation("judge-1", submission.getId(), draft(score(composition, 0.5))))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("phải từ 1 đến 10");
        assertThatThrownBy(() -> service.saveEvaluation("judge-1", submission.getId(), draft(score(composition, 10.5))))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("phải từ 1 đến 10");
        assertThatThrownBy(() -> service.saveEvaluation("judge-1", submission.getId(), draft(score(composition, 7.3))))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("bước 0.5");
        assertThatThrownBy(() -> service.saveEvaluation("judge-1", submission.getId(),
                draft(score(composition, 7), score(composition, 8))))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("bị chấm trùng");
        assertThatThrownBy(() -> service.saveEvaluation("judge-1", submission.getId(),
                draft(new CriterionScore("criterion-of-other-contest", 5))))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("không thuộc cuộc thi");
    }

    @Test
    void finalSubmitNeedsAllCriteriaAndComment() {
        assertThatThrownBy(() -> service.saveEvaluation("judge-1", submission.getId(), new EvaluationRequest(
                List.of(score(composition, 8)), "Nhận xét", null, false, true)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("chấm đủ");
        assertThatThrownBy(() -> service.saveEvaluation("judge-1", submission.getId(), new EvaluationRequest(
                List.of(score(composition, 8), score(technique, 7)), "   ", null, false, true)))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("nhận xét");
    }

    @Test
    void historyListsFinalizedEvaluationsInRoundOrder() {
        Round second = round(11L, 2, LocalDateTime.now().plusDays(10));
        when(rounds.findByContestIdOrderByRoundOrderAsc(1L)).thenReturn(List.of(round, second));
        Evaluation inSecond = evaluation(EvaluationStatus.FINALIZED, 11L);
        inSecond.setTotalScore(8.5);
        Evaluation inFirst = evaluation(EvaluationStatus.FINALIZED, 10L);
        inFirst.setTotalScore(7.0);
        when(evaluations.findBySubmissionIdAndJudgeIdAndStatus(submission.getId(), "judge-1", EvaluationStatus.FINALIZED))
                .thenReturn(List.of(inSecond, inFirst));

        List<EvaluationHistoryResponse> history = service.getEvaluationHistory("judge-1", submission.getId());

        assertThat(history).extracting(EvaluationHistoryResponse::totalScore).containsExactly(7.0, 8.5);
    }

    private Round round(Long id, int order, LocalDateTime end) {
        Round value = new Round();
        value.setId(id);
        value.setContest(contest);
        value.setName("Vòng " + order);
        value.setRoundOrder(order);
        value.setEndDate(end);
        return value;
    }

    private static JudgingCriterion criterion(String name, double max, double weight, int order) {
        JudgingCriterion value = new JudgingCriterion();
        value.setContestId(1L);
        value.setName(name);
        value.setMaxScore(max);
        value.setWeight(weight);
        value.setDisplayOrder(order);
        return value;
    }

    private Evaluation evaluation(EvaluationStatus status, Long roundId) {
        Evaluation value = new Evaluation();
        value.setSubmissionId(submission.getId());
        value.setContestId(1L);
        value.setRoundId(roundId);
        value.setJudgeId("judge-1");
        value.setStatus(status);
        value.setFinalizedAt(Instant.now());
        return value;
    }

    private static CriterionScore score(JudgingCriterion criterion, double value) {
        return new CriterionScore(criterion.getId(), value);
    }

    private static EvaluationRequest draft(CriterionScore... scores) {
        return new EvaluationRequest(List.of(scores), "", null, false, false);
    }
}
