package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

import com.example.backend.dto.ErrorResponse;
import com.example.backend.dto.ParticipantResultResponse;
import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestResult;
import com.example.backend.entity.Evaluation;
import com.example.backend.entity.JudgingCriterion;
import com.example.backend.entity.ResultPublication;
import com.example.backend.entity.Round;
import com.example.backend.entity.Submission;
import com.example.backend.entity.embedded.CriterionScore;
import com.example.backend.enums.EvaluationStatus;
import com.example.backend.enums.PrizeRank;
import com.example.backend.enums.PublicationStatus;
import com.example.backend.exception.GlobalExceptionHandler;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.ContestResultRepository;
import com.example.backend.repository.EvaluationRepository;
import com.example.backend.repository.JudgingCriterionRepository;
import com.example.backend.repository.ResultPublicationRepository;
import com.example.backend.repository.RoundRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.service.ParticipantResultService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/** Minh chứng task: Phản hồi thí sinh sau công bố; Chấm đồng thời (xung đột trả 409 với thông báo đúng nghiệp vụ) */
class ParticipantFeedbackAndErrorsTest {

    @Nested
    @ExtendWith(MockitoExtension.class)
    class ParticipantFeedback {
        @Mock SubmissionRepository submissions;
        @Mock ContestRepository contests;
        @Mock ResultPublicationRepository publications;
        @Mock ContestResultRepository results;
        @Mock EvaluationRepository evaluations;
        @Mock JudgingCriterionRepository criteria;
        @Mock RoundRepository rounds;
        ParticipantResultService service;
        Submission published;
        Submission notPublished;
        JudgingCriterion composition;

        @BeforeEach
        void init() {
            service = new ParticipantResultService(submissions, contests, publications, results, evaluations, criteria, rounds);
            Contest contest = new Contest();
            contest.setId(1L);
            contest.setTitle("Phố cũ trên phim");
            Round round = new Round();
            round.setId(10L);
            round.setName("Vòng chung khảo");
            round.setRoundOrder(1);
            published = submission("1", "Ngõ nhỏ");
            notPublished = submission("2", "Bài ở cuộc thi chưa công bố");
            composition = new JudgingCriterion();
            composition.setContestId(1L);
            composition.setName("Bố cục");
            composition.setMaxScore(10);
            composition.setWeight(100);

            ResultPublication publication = new ResultPublication();
            publication.setContestId(1L);
            publication.setStatus(PublicationStatus.PUBLISHED);
            publication.setPublishedAt(Instant.parse("2026-12-01T00:00:00Z"));
            ContestResult result = new ContestResult();
            result.setPublicationId(publication.getId());
            result.setSubmissionId(published.getId());
            result.setRanking(1);
            result.setAverageScore(8.5);
            result.setPrizeRank(PrizeRank.FIRST);

            when(submissions.findByParticipantId("participant-1")).thenReturn(List.of(published, notPublished));
            when(publications.findByStatus(PublicationStatus.PUBLISHED)).thenReturn(List.of(publication));
            when(results.findByPublicationIdIn(anyCollection())).thenReturn(List.of(result));
            when(contests.findAllById(anyIterable())).thenReturn(List.of(contest));
            lenient().when(rounds.findByContestIdOrderByRoundOrderAsc(1L)).thenReturn(List.of(round));
            lenient().when(criteria.findByContestIdOrderByDisplayOrderAsc(1L)).thenReturn(List.of(composition));
            lenient().when(evaluations.findBySubmissionIdAndStatus(published.getId(), EvaluationStatus.FINALIZED)).thenReturn(List.of(
                    evaluation("judge-1", 9, "Bố cục chắc", Instant.parse("2026-11-20T00:00:00Z")),
                    evaluation("judge-2", 8, "Màu đẹp", Instant.parse("2026-11-21T00:00:00Z"))));
        }

        @Test
        void participantSeesOnlyPublishedResultsWithAnonymousJudgeComments() {
            List<ParticipantResultResponse> list = service.getMyResults("participant-1");

            assertThat(list).singleElement().satisfies(item -> {
                assertThat(item.submissionId()).isEqualTo(published.getId());
                assertThat(item.ranking()).isEqualTo(1);
                assertThat(item.prizeRank()).isEqualTo(PrizeRank.FIRST);
                assertThat(item.averageScore()).isEqualTo(8.5);
                assertThat(item.criteria()).singleElement().satisfies(c -> assertThat(c.averageScore()).isEqualTo(8.5));
                assertThat(item.judgeFeedback()).extracting(ParticipantResultResponse.JudgeFeedback::judgeLabel)
                        .containsExactly("Giám khảo 1", "Giám khảo 2");
                assertThat(item.judgeFeedback()).extracting(ParticipantResultResponse.JudgeFeedback::comment)
                        .containsExactly("Bố cục chắc", "Màu đẹp")
                        .doesNotContain("ghi chú riêng của giám khảo");
            });
        }

        private Evaluation evaluation(String judgeId, double score, String comment, Instant at) {
            Evaluation value = new Evaluation();
            value.setSubmissionId(published.getId());
            value.setContestId(1L);
            value.setRoundId(10L);
            value.setJudgeId(judgeId);
            value.setTotalScore(score);
            value.setComment(comment);
            value.setPrivateNote("ghi chú riêng của giám khảo");
            value.setStatus(EvaluationStatus.FINALIZED);
            value.setFinalizedAt(at);
            value.setScores(new ArrayList<>(List.of(new CriterionScore(composition.getId(), score))));
            return value;
        }

        private Submission submission(String contestId, String title) {
            Submission value = new Submission();
            value.setContestId(contestId);
            value.setTitle(title);
            value.setParticipantId("participant-1");
            return value;
        }
    }

    @Nested
    class ConcurrentWriteErrors {
        GlobalExceptionHandler handler = new GlobalExceptionHandler();

        @Test
        void optimisticLockConflictReturns409() {
            ResponseEntity<ErrorResponse> response = handler.handleOptimisticLock(
                    new ObjectOptimisticLockingFailureException(Evaluation.class, "evaluation-1"));

            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(response.getBody().message()).contains("vừa được người khác cập nhật");
        }

        @Test
        void duplicateEvaluationReturnsJudgingMessageNotEmailMessage() {
            ResponseEntity<ErrorResponse> response = handler.handleDataIntegrityViolation(new DataIntegrityViolationException(
                    "Duplicate entry 'x-10-judge-1' for key 'evaluations.uk_evaluation_submission_round_judge'"));

            assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(response.getBody().message()).contains("Phiếu chấm").doesNotContain("email");
        }
    }
}
