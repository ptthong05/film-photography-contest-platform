package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.backend.dto.DigitalArchiveRequest;
import com.example.backend.dto.DigitalArchiveResponse;
import com.example.backend.dto.PublishResultsRequest;
import com.example.backend.dto.ResultStatusRequest;
import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestResult;
import com.example.backend.entity.Evaluation;
import com.example.backend.entity.JudgeAssignment;
import com.example.backend.entity.PrizeStructure;
import com.example.backend.entity.ResultPublication;
import com.example.backend.entity.Round;
import com.example.backend.entity.Submission;
import com.example.backend.enums.EvaluationStatus;
import com.example.backend.enums.PrizeRank;
import com.example.backend.enums.PublicationStatus;
import com.example.backend.enums.Role;
import com.example.backend.enums.SubmissionStatus;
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

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Task 73 (công bố theo cơ cấu giải, gọi Archive Service) và 74 (thu hồi có lý do, giữ lịch sử). */
@ExtendWith(MockitoExtension.class)
class ResultPublicationTest {

    static final AuthenticatedUser ORGANIZER = new AuthenticatedUser("org-1", "org@gmail.com", Role.ORGANIZER);

    @Mock ContestRepository contests;
    @Mock RoundRepository rounds;
    @Mock SubmissionRepository submissions;
    @Mock EvaluationRepository evaluations;
    @Mock JudgeAssignmentRepository assignments;
    @Mock ContestResultRepository results;
    @Mock ResultPublicationRepository publications;
    @Mock PrizeStructureRepository prizeStructures;
    @Mock UserRepository users;
    @Mock DigitalArchiveService archiveService;
    @Mock JudgingCriterionRepository criteria;
    @Mock AssignedSubmissionResolver resolver;
    ResultService service;

    Contest contest;
    List<Submission> verified;
    long nextArchiveId = 100;

    @BeforeEach
    void init() {
        service = new ResultService(contests, rounds, submissions, evaluations, assignments, results,
                publications, prizeStructures, criteria, users, archiveService, resolver);
        contest = new Contest();
        contest.setId(1L);
        contest.setTitle("Film 35mm");
        contest.setEndDate(LocalDateTime.of(2026, 12, 10, 23, 59));
        lenient().when(contests.findById(1L)).thenReturn(Optional.of(contest));
        lenient().when(publications.save(any(ResultPublication.class))).thenAnswer(call -> call.getArgument(0));
        lenient().when(publications.saveAndFlush(any(ResultPublication.class))).thenAnswer(call -> call.getArgument(0));
        lenient().when(archiveService.createArchive(any(DigitalArchiveRequest.class))).thenAnswer(call -> {
            DigitalArchiveResponse response = new DigitalArchiveResponse();
            response.setId(nextArchiveId++);
            return response;
        });
    }

    @Test
    void publishWithoutAwardsFollowsPrizeStructureAndArchivesWinners() {
        scoredSubmissions(9.0, 8.0, 7.0);
        PrizeStructure structure = PrizeStructure.defaults(1L);
        structure.setSecondCount(0);
        structure.setThirdCount(0);
        structure.setHonorableCount(1);
        when(prizeStructures.findByContestId(1L)).thenReturn(Optional.of(structure));
        ArgumentCaptor<List<ContestResult>> saved = resultsCaptor();

        service.publish(1L, new PublishResultsRequest(null), ORGANIZER);

        Map<Integer, ContestResult> byRank = saved.getValue().stream()
                .collect(Collectors.toMap(ContestResult::getRanking, Function.identity()));
        assertThat(byRank.get(1).getPrizeRank()).isEqualTo(PrizeRank.FIRST);
        assertThat(byRank.get(2).getPrizeRank()).isEqualTo(PrizeRank.HONORABLE);
        assertThat(byRank.get(3).getPrizeRank()).isNull();
        assertThat(saved.getValue()).allSatisfy(result -> assertThat(result.getPublicationId()).isNotNull());
        // Chỉ 2 bài đạt giải được đưa vào Kho lưu trữ số
        ArgumentCaptor<DigitalArchiveRequest> archived = ArgumentCaptor.forClass(DigitalArchiveRequest.class);
        verify(archiveService, times(2)).createArchive(archived.capture());
        assertThat(archived.getAllValues()).extracting(DigitalArchiveRequest::getAwardName)
                .containsExactlyInAnyOrder("Giải Nhất", "Giải Khuyến khích");
        assertThat(archived.getValue().getArchiveYear()).isEqualTo(2026);
        assertThat(byRank.get(1).getArchiveId()).isNotNull();
        assertThat(byRank.get(3).getArchiveId()).isNull();
    }

    @Test
    void manualAwardsCannotExceedPrizeStructure() {
        List<Submission> scored = scoredSubmissions(9.0, 8.0);

        assertThatThrownBy(() -> service.publish(1L, new PublishResultsRequest(List.of(
                new PublishResultsRequest.Award(scored.get(0).getId(), PrizeRank.FIRST),
                new PublishResultsRequest.Award(scored.get(1).getId(), PrizeRank.FIRST))), ORGANIZER))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("Giải Nhất chỉ có 1 suất");
    }

    @Test
    void cannotPublishWhileAnotherPublicationIsActive() {
        when(publications.existsByContestIdAndStatus(1L, PublicationStatus.PUBLISHED)).thenReturn(true);

        assertThatThrownBy(() -> service.publish(1L, new PublishResultsRequest(null), ORGANIZER))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void revokeKeepsScoresWithReasonAndHidesArchive() {
        ResultPublication active = activePublication();
        ContestResult winner = result(active, 1, PrizeRank.FIRST, 55L);
        ContestResult other = result(active, 2, null, null);
        when(results.findByPublicationIdOrderByRankingAsc(active.getId())).thenReturn(List.of(winner, other));

        service.changeStatus(1L, new ResultStatusRequest(PublicationStatus.REVOKED, "  Sai điểm bài số 2  "), ORGANIZER);

        assertThat(active.getStatus()).isEqualTo(PublicationStatus.REVOKED);
        assertThat(active.getRevokeReason()).isEqualTo("Sai điểm bài số 2");
        assertThat(active.getRevokedBy()).isEqualTo("org-1");
        assertThat(active.getRevokedAt()).isNotNull();
        verify(archiveService).deleteArchive(55L);
        // Điểm và thứ hạng vẫn còn để làm lịch sử
        verify(results, never()).deleteAll(anyIterable());
        assertThat(winner.getAverageScore()).isEqualTo(9.0);
        assertThat(winner.getArchiveId()).isNull();
    }

    @Test
    void revokeNeedsAnActivePublication() {
        assertThatThrownBy(() -> service.changeStatus(1L,
                new ResultStatusRequest(PublicationStatus.REVOKED, "Lý do bất kỳ"), ORGANIZER))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("chưa công bố");
    }

    @Test
    void statusEndpointOnlyRevokes() {
        assertThatThrownBy(() -> service.changeStatus(1L,
                new ResultStatusRequest(PublicationStatus.PUBLISHED, "Công bố lại"), ORGANIZER))
                .isInstanceOf(BadRequestException.class);
        verify(publications, never()).save(any(ResultPublication.class));
    }

    @Test
    void legacyResultsAreGroupedIntoOnePublicationPerContest() {
        ContestResult a = legacy(1L);
        ContestResult b = legacy(1L);
        ContestResult c = legacy(2L);
        when(results.findByPublicationIdIsNull()).thenReturn(List.of(a, b, c));

        assertThat(service.adoptLegacyResults()).isEqualTo(2);

        assertThat(a.getPublicationId()).isNotNull().isEqualTo(b.getPublicationId());
        assertThat(c.getPublicationId()).isNotNull().isNotEqualTo(a.getPublicationId());
    }

    /** Mỗi bài có một phiếu FINALIZED với điểm tương ứng ở vòng 10 */
    private List<Submission> scoredSubmissions(double... scores) {
        Round round = new Round();
        round.setId(10L);
        round.setContest(contest);
        round.setRoundOrder(1);
        round.setName("Vòng sơ khảo");
        verified = new ArrayList<>();
        List<Evaluation> finalized = new ArrayList<>();
        for (double score : scores) {
            Submission submission = new Submission();
            submission.setTitle("Bài " + score);
            submission.setParticipantId("p-" + score);
            submission.setImageUrl("https://picsum.photos/" + (int) score);
            submission.setStatus(SubmissionStatus.VERIFIED);
            verified.add(submission);
            Evaluation evaluation = new Evaluation();
            evaluation.setSubmissionId(submission.getId());
            evaluation.setContestId(1L);
            evaluation.setRoundId(10L);
            evaluation.setJudgeId("judge-1");
            evaluation.setTotalScore(score);
            evaluation.setStatus(EvaluationStatus.FINALIZED);
            finalized.add(evaluation);
        }
        lenient().when(submissions.findByContestIdAndStatus("1", SubmissionStatus.VERIFIED)).thenReturn(verified);
        JudgeAssignment assignment = new JudgeAssignment();
        assignment.setContestId(1L);
        assignment.setRoundId(10L);
        assignment.setJudgeId("judge-1");
        lenient().when(assignments.findByContestId(1L)).thenReturn(List.of(assignment));
        lenient().when(resolver.forAssignment(any(JudgeAssignment.class), any(Round.class))).thenReturn(verified);
        lenient().when(resolver.eligibleForRound(eq(1L), any(Round.class))).thenReturn(verified);
        lenient().when(submissions.findAllById(anyIterable())).thenReturn(verified);
        lenient().when(rounds.findByContestIdOrderByRoundOrderAsc(1L)).thenReturn(List.of(round));
        lenient().when(evaluations.findByContestId(1L)).thenReturn(finalized);
        return verified;
    }

    @SuppressWarnings("unchecked")
    private ArgumentCaptor<List<ContestResult>> resultsCaptor() {
        ArgumentCaptor<List<ContestResult>> captor = ArgumentCaptor.forClass(List.class);
        when(results.saveAll(captor.capture())).thenAnswer(call -> call.getArgument(0));
        return captor;
    }

    private ResultPublication activePublication() {
        ResultPublication publication = new ResultPublication();
        publication.setContestId(1L);
        publication.setStatus(PublicationStatus.PUBLISHED);
        publication.setPublishedBy("org-1");
        publication.setPublishedAt(Instant.parse("2026-11-20T00:00:00Z"));
        when(publications.findFirstByContestIdAndStatus(1L, PublicationStatus.PUBLISHED))
                .thenReturn(Optional.of(publication), Optional.empty());
        return publication;
    }

    private static ContestResult result(ResultPublication publication, int ranking, PrizeRank prize, Long archiveId) {
        ContestResult result = new ContestResult();
        result.setPublicationId(publication.getId());
        result.setContestId(1L);
        result.setSubmissionId("s-" + ranking);
        result.setRanking(ranking);
        result.setAverageScore(10 - ranking);
        result.setPrizeRank(prize);
        result.setArchiveId(archiveId);
        result.setPublishedBy("org-1");
        result.setPublishedAt(publication.getPublishedAt());
        return result;
    }

    private static ContestResult legacy(Long contestId) {
        ContestResult result = new ContestResult();
        result.setContestId(contestId);
        result.setSubmissionId("s-" + contestId);
        result.setRanking(1);
        result.setPublishedBy("org-1");
        result.setPublishedAt(Instant.parse("2026-11-20T00:00:00Z"));
        return result;
    }
}
