package com.example.backend;

import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestRegistration;
import com.example.backend.entity.JudgeAssignment;
import com.example.backend.entity.Round;
import com.example.backend.entity.Submission;
import com.example.backend.entity.User;
import com.example.backend.enums.ContestStatus;
import com.example.backend.enums.NotificationType;
import com.example.backend.enums.RegistrationStatus;
import com.example.backend.enums.Role;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.repository.ContestRegistrationRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.ContestResultRepository;
import com.example.backend.repository.EvaluationRepository;
import com.example.backend.repository.JudgeAssignmentRepository;
import com.example.backend.repository.RoundRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.service.NotificationService;
import com.example.backend.service.PortalNotificationSyncService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PortalNotificationSyncServiceTest {

    @Mock NotificationService notificationService;
    @Mock UserRepository userRepository;
    @Mock ContestRepository contestRepository;
    @Mock ContestRegistrationRepository registrationRepository;
    @Mock SubmissionRepository submissionRepository;
    @Mock JudgeAssignmentRepository assignmentRepository;
    @Mock RoundRepository roundRepository;
    @Mock EvaluationRepository evaluationRepository;
    @Mock ContestResultRepository resultRepository;

    PortalNotificationSyncService syncService;

    @BeforeEach
    void setUp() {
        syncService = new PortalNotificationSyncService(
                notificationService,
                userRepository,
                contestRepository,
                registrationRepository,
                submissionRepository,
                assignmentRepository,
                roundRepository,
                evaluationRepository,
                resultRepository);
    }

    @Test
    void notifiesParticipantWhenSubmissionDeadlineIsApproaching() {
        User participant = user("p-1", "Thí sinh A", Role.PARTICIPANT);
        Contest contest = contest(4L, "Nature on Film", LocalDateTime.now().plusHours(24), null);
        ContestRegistration reg = new ContestRegistration();
        reg.setContest(contest);
        reg.setUserId("p-1");
        reg.setStatus(RegistrationStatus.APPROVED);

        when(userRepository.findById("p-1")).thenReturn(Optional.of(participant));
        when(registrationRepository.findByUserId("p-1")).thenReturn(List.of(reg));
        when(submissionRepository.countByContestIdAndParticipantId("4", "p-1")).thenReturn(0L);

        syncService.syncForUser("p-1");

        verify(notificationService).notifyIfAbsent(
                eq("p-1"),
                eq(NotificationType.DEADLINE),
                eq("[HAN-NOP:4]"),
                contains("[Sắp hết hạn nộp bài]"));
    }

    @Test
    void notifiesJudgeWhenJudgingDeadlinePassedWithUnscoredEntries() {
        User judge = user("j-1", "Giám khảo B", Role.JUDGE);
        Contest contest = contest(8L, "Portraits in Grain", LocalDateTime.now().minusDays(2), LocalDateTime.now().minusHours(5));
        Round round = new Round();
        round.setId(10L);
        round.setEndDate(LocalDateTime.now().minusHours(5));

        JudgeAssignment assignment = new JudgeAssignment();
        assignment.setContestId(8L);
        assignment.setRoundId(10L);
        assignment.setJudgeId("j-1");
        assignment.setSubmissionIds(List.of("sub-1", "sub-2"));

        when(userRepository.findById("j-1")).thenReturn(Optional.of(judge));
        when(assignmentRepository.findByJudgeId("j-1")).thenReturn(List.of(assignment));
        when(evaluationRepository.findByJudgeId("j-1")).thenReturn(List.of());
        when(contestRepository.findById(8L)).thenReturn(Optional.of(contest));
        when(roundRepository.findById(10L)).thenReturn(Optional.of(round));

        syncService.syncForUser("j-1");

        verify(notificationService).notifyIfAbsent(
                eq("j-1"),
                eq(NotificationType.DEADLINE),
                eq("[HET-HAN-CHAM:8]"),
                contains("còn 2 bài chưa hoàn tất chấm"));
    }

    @Test
    void notifiesOrganizerOnPendingRegistrationAndSubmission() {
        Contest contest = contest(15L, "Street Analog", LocalDateTime.now().plusDays(10), null);
        contest.setCreatedById("org-1");
        User organizer = user("org-1", "BTC", Role.ORGANIZER);
        User participant = user("p-1", "Minh Anh", Role.PARTICIPANT);

        when(userRepository.findById("org-1")).thenReturn(Optional.of(organizer));
        when(userRepository.findById("p-1")).thenReturn(Optional.of(participant));
        when(contestRepository.findById(15L)).thenReturn(Optional.of(contest));

        syncService.notifyRegistrationCreated(contest, "p-1");
        verify(notificationService).notify(
                eq("org-1"),
                eq(NotificationType.SYSTEM_MESSAGE),
                contains("[Đơn đăng ký cần duyệt]"));

        Submission sub = new Submission();
        sub.setContestId("15");
        sub.setParticipantId("p-1");
        sub.setTitle("Chiều phố");
        sub.setStatus(SubmissionStatus.VERIFIED);
        syncService.notifySubmissionCreated(sub);
        verify(notificationService).notify(
                eq("org-1"),
                eq(NotificationType.NEW_SUBMISSION),
                contains("Chiều phố"));
        verify(notificationService, never()).notify(
                eq("j-1"),
                eq(NotificationType.NEW_SUBMISSION),
                any());
    }

    @Test
    void notifiesParticipantsAndJudgesWhenResultsPublished() {
        Contest contest = contest(12L, "Stories in 35mm", LocalDateTime.now().minusDays(5), LocalDateTime.now().minusDays(1));
        Submission sub = new Submission();
        sub.setContestId("12");
        sub.setParticipantId("p-9");
        JudgeAssignment assignment = new JudgeAssignment();
        assignment.setContestId(12L);
        assignment.setJudgeId("j-9");

        when(submissionRepository.findByContestIdIn(eq(java.util.Set.of("12")))).thenReturn(List.of(sub));
        when(assignmentRepository.findByContestId(12L)).thenReturn(List.of(assignment));

        syncService.notifyResultsPublished(contest);

        verify(notificationService).notify(eq("p-9"), eq(NotificationType.SYSTEM_MESSAGE), contains("[Công bố kết quả]"));
        verify(notificationService).notify(eq("j-9"), eq(NotificationType.SYSTEM_MESSAGE), contains("[Công bố kết quả]"));
    }

    @Test
    void notifiesOrganizerAndJudgeWhenEvaluationFinalized() {
        Contest contest = contest(20L, "Monochrome Street", LocalDateTime.now().minusDays(3), LocalDateTime.now().plusDays(4));
        contest.setCreatedById("org-1");
        User organizer = user("org-1", "Ban tổ chức A", Role.ORGANIZER);
        User judge = user("j-2", "Trần Thị Bình", Role.JUDGE);
        Submission sub = new Submission();
        sub.setContestId("20");
        sub.setTitle("Ánh sáng sớm");

        when(userRepository.findById("org-1")).thenReturn(Optional.of(organizer));
        when(userRepository.findById("j-2")).thenReturn(Optional.of(judge));

        syncService.notifyEvaluationFinalized(contest, sub, "j-2", 8.8, "Bố cục chặt chẽ và ánh sáng film đẹp");

        verify(notificationService).notify(
                eq("org-1"),
                eq(NotificationType.SYSTEM_MESSAGE),
                contains("[Giám khảo đã chấm xong] Giám khảo Trần Thị Bình"));
        verify(notificationService).notify(
                eq("j-2"),
                eq(NotificationType.SYSTEM_MESSAGE),
                contains("[Đã hoàn tất chấm bài]"));
    }

    private static User user(String id, String name, Role role) {
        User u = new User();
        u.setId(id);
        u.setName(name);
        u.setEmail(id + "@test.vn");
        u.setRole(role);
        u.setStatus("ACTIVE");
        return u;
    }

    private static Contest contest(Long id, String title, LocalDateTime endDate, LocalDateTime judgingEndDate) {
        Contest c = new Contest();
        c.setId(id);
        c.setTitle(title);
        c.setStartDate(LocalDateTime.now().minusDays(10));
        c.setEndDate(endDate);
        c.setJudgingEndDate(judgingEndDate);
        c.setStatus(ContestStatus.ACTIVE);
        return c;
    }
}
