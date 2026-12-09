package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.backend.dto.AssignmentRequest;
import com.example.backend.dto.AssignmentResponse;
import com.example.backend.dto.AssignmentSetupResponse;
import com.example.backend.entity.Contest;
import com.example.backend.entity.JudgeAssignment;
import com.example.backend.entity.Round;
import com.example.backend.entity.Submission;
import com.example.backend.entity.User;
import com.example.backend.enums.Role;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.EvaluationRepository;
import com.example.backend.repository.JudgeAssignmentRepository;
import com.example.backend.repository.JudgingCriterionRepository;
import com.example.backend.repository.RoundRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.AssignedSubmissionResolver;
import com.example.backend.service.AssignmentService;
import com.example.backend.service.CriteriaTemplateService;
import com.example.backend.service.NotificationService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/** Minh chứng task: API phân công bài thi, Phân công theo Category và vòng, tránh phân công trùng */
@ExtendWith(MockitoExtension.class)
class AssignmentServiceTest {

    static final AuthenticatedUser ORGANIZER = new AuthenticatedUser("org-1", "org@gmail.com", Role.ORGANIZER);

    @Mock JudgeAssignmentRepository assignments;
    @Mock ContestRepository contests;
    @Mock RoundRepository rounds;
    @Mock SubmissionRepository submissions;
    @Mock EvaluationRepository evaluations;
    @Mock UserRepository users;
    @Mock JudgingCriterionRepository criteria;
    @Mock NotificationService notifications;
    @Mock AssignedSubmissionResolver resolver;
    @Mock CriteriaTemplateService templates;
    AssignmentService service;

    Contest contest;
    Round round;
    User judge;
    Submission street;
    Submission street2;
    Submission landscape;

    @BeforeEach
    void init() {
        service = new AssignmentService(assignments, contests, rounds, submissions, evaluations, users, criteria,
                notifications, resolver, templates);
        contest = new Contest();
        contest.setId(1L);
        contest.setTitle("Film 35mm");
        round = new Round();
        round.setId(10L);
        round.setContest(contest);
        round.setName("Vòng sơ khảo");
        round.setRoundOrder(1);
        round.setEndDate(LocalDateTime.now().plusDays(5));
        judge = new User();
        judge.setId("judge-1");
        judge.setName("Trần Thị Bình");
        judge.setRole(Role.JUDGE);
        judge.setStatus("ACTIVE");
        street = submission("Chợ sớm", "Đường phố");
        street2 = submission("Ngõ nhỏ", "Đường phố");
        landscape = submission("Hoàng hôn", "Phong cảnh");

        lenient().when(contests.findById(1L)).thenReturn(Optional.of(contest));
        lenient().when(users.findById("judge-1")).thenReturn(Optional.of(judge));
        lenient().when(rounds.findByContestIdOrderByRoundOrderAsc(1L)).thenReturn(List.of(round));
        lenient().when(rounds.findById(10L)).thenReturn(Optional.of(round));
        lenient().when(resolver.isFirstRound(1L, round)).thenReturn(true);
        lenient().when(resolver.eligibleForRound(1L, round)).thenReturn(List.of(street, street2, landscape));
        lenient().when(assignments.save(any(JudgeAssignment.class))).thenAnswer(call -> call.getArgument(0));
        lenient().when(assignments.findByContestIdAndRoundIdAndJudgeId(1L, 10L, "judge-1")).thenReturn(Optional.empty());
        lenient().when(resolver.forAssignment(any(JudgeAssignment.class), any(Round.class))).thenAnswer(call -> {
            JudgeAssignment assignment = call.getArgument(0);
            return List.of(street, street2, landscape).stream()
                    .filter(item -> assignment.getSubmissionIds().contains(item.getId()))
                    .toList();
        });
        lenient().when(submissions.findAllById(anyIterable())).thenReturn(List.of());
    }

    @Test
    void assigningByCategoryTakesOnlyThatCategoryAndAppliesDefaultCriteria() {
        AssignmentResponse response = service.assign(request(List.of(), "đường phố"), ORGANIZER);

        assertThat(response.submissionIds()).containsExactlyInAnyOrder(street.getId(), street2.getId());
        assertThat(response.category()).isEqualTo("đường phố");
        verify(templates).applyDefaultIfMissing(1L);
    }

    @Test
    void categoryWithoutSubmissionsOrForeignSubmissionIsRejected() {
        assertThatThrownBy(() -> service.assign(request(List.of(), "Chân dung"), ORGANIZER))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("không có bài hợp lệ");
        assertThatThrownBy(() -> service.assign(request(List.of(landscape.getId()), "Đường phố"), ORGANIZER))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("không thuộc hạng mục");
        verify(assignments, never()).save(any());
    }

    @Test
    void onlyEligibleSubmissionsOfTheRoundCanBeAssigned() {
        assertThatThrownBy(() -> service.assign(request(List.of("not-verified"), null), ORGANIZER))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("đã duyệt");

        when(resolver.isFirstRound(1L, round)).thenReturn(false);
        assertThatThrownBy(() -> service.assign(request(List.of("not-advanced"), null), ORGANIZER))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("đã được chuyển vào vòng");
    }

    @Test
    void reassigningMergesWithoutDuplicates() {
        JudgeAssignment existing = new JudgeAssignment();
        existing.setContestId(1L);
        existing.setRoundId(10L);
        existing.setJudgeId("judge-1");
        existing.setSubmissionIds(new ArrayList<>(List.of(street.getId())));
        when(assignments.findByContestIdAndRoundIdAndJudgeId(1L, 10L, "judge-1")).thenReturn(Optional.of(existing));

        AssignmentResponse response = service.assign(request(List.of(street.getId(), street2.getId()), null), ORGANIZER);

        assertThat(existing.getSubmissionIds()).containsExactly(street.getId(), street2.getId());
        assertThat(response.submissionIds()).hasSize(2);
        ArgumentCaptor<String> message = ArgumentCaptor.forClass(String.class);
        verify(notifications).notify(any(), any(), message.capture());
        assertThat(message.getValue()).contains("1 bài");
    }

    @Test
    void inactiveJudgeUnknownJudgeAndPastDeadlineAreRejected() {
        judge.setStatus("LOCKED");
        assertThatThrownBy(() -> service.assign(request(List.of(street.getId()), null), ORGANIZER))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("bị khóa");

        assertThatThrownBy(() -> service.assign(new AssignmentRequest("1", null, "ghost", List.of(street.getId()), null, null), ORGANIZER))
                .isInstanceOf(ResourceNotFoundException.class);

        judge.setStatus("ACTIVE");
        assertThatThrownBy(() -> service.assign(new AssignmentRequest("1", null, "judge-1", List.of(street.getId()), null,
                LocalDate.now().minusDays(1)), ORGANIZER))
                .isInstanceOf(BadRequestException.class).hasMessageContaining("Hạn chấm");
    }

    @Test
    void setupListsCategoriesAndAssignableSubmissionsOfTheCurrentRoundOnly() {
        Round later = new Round();
        later.setId(11L);
        later.setContest(contest);
        later.setName("Vòng chung khảo");
        later.setRoundOrder(2);
        when(rounds.findByContestIdOrderByRoundOrderAsc(1L)).thenReturn(List.of(round, later));
        when(submissions.findByContestIdAndStatus("1", SubmissionStatus.VERIFIED)).thenReturn(List.of(street, street2, landscape));
        // Vòng 2 chỉ có bài đã được chuyển vào
        when(resolver.eligibleForRound(1L, later)).thenReturn(List.of(street, landscape));

        AssignmentSetupResponse setup = service.getSetup("1");

        assertThat(setup.submissions()).hasSize(3);
        assertThat(setup.currentRoundSubmissionIds()).containsExactly(street.getId(), landscape.getId());
        assertThat(setup.categories()).extracting(AssignmentSetupResponse.CategoryCount::name, AssignmentSetupResponse.CategoryCount::submissionCount)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("Phong cảnh", 1), org.assertj.core.groups.Tuple.tuple("Đường phố", 1));
    }

    private static AssignmentRequest request(List<String> ids, String category) {
        return new AssignmentRequest("1", null, "judge-1", ids, category, null);
    }

    private static Submission submission(String title, String category) {
        Submission value = new Submission();
        value.setTitle(title);
        value.setCategory(category);
        value.setContestId("1");
        return value;
    }
}
