package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.example.backend.dto.AdminAccountProvisionRequest;
import com.example.backend.dto.AdminStatsResponse;
import com.example.backend.dto.UserRequest;
import com.example.backend.dto.UserResponse;
import com.example.backend.entity.ActivityLog;
import com.example.backend.entity.User;
import com.example.backend.enums.ContestStatus;
import com.example.backend.enums.Role;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.repository.ActivityLogRepository;
import com.example.backend.repository.AiAnalysisResultRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.service.AdminOperationsService;
import com.example.backend.service.UserService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

@ExtendWith(MockitoExtension.class)
class AdminOperationsServiceTest {

    @Mock ActivityLogRepository logs;
    @Mock ContestRepository contests;
    @Mock SubmissionRepository submissions;
    @Mock UserRepository users;
    @Mock UserService userService;
    @Mock AiAnalysisResultRepository analyses;
    AdminOperationsService service;

    @BeforeEach
    void init() {
        service = new AdminOperationsService(logs, contests, submissions, users, userService, analyses);
    }

    @Test
    void provisionsOrganizerThroughUserServiceAndAuditsTheAction() {
        User admin = new User();
        admin.setId("admin-id");
        admin.setName("Admin");
        admin.setRole(Role.ADMIN);
        when(users.findById(admin.getId())).thenReturn(Optional.of(admin));
        UserResponse created = new UserResponse(
                "organizer-1", "Organizer", "org@example.test", "0900000000",
                Role.ORGANIZER, "ACTIVE", true);
        when(userService.createUser(any(UserRequest.class))).thenReturn(created);

        UserResponse response = service.provisionAccount(
                new AdminAccountProvisionRequest(
                        "Organizer", "org@example.test", "0900000000", "ORGANIZER", "  temporary123  "),
                admin.getId());

        assertThat(response).isEqualTo(created);
        verify(userService).createUser(new UserRequest(
                "Organizer", "org@example.test", "0900000000", "temporary123", Role.ORGANIZER));
        ArgumentCaptor<ActivityLog> logCaptor = ArgumentCaptor.forClass(ActivityLog.class);
        verify(logs).save(logCaptor.capture());
        assertThat(logCaptor.getValue().getAction()).isEqualTo("ACCOUNT_PROVISIONED");
        assertThat(logCaptor.getValue().getTargetId()).isEqualTo("organizer-1");
        assertThat(logCaptor.getValue().getActorId()).isEqualTo(admin.getId());
    }

    @Test
    void locksAccountAndWritesAnAuditLog() {
        User admin = new User();
        admin.setId("admin-id");
        admin.setRole(Role.ADMIN);
        User target = new User();
        target.setId("target-id");
        target.setRole(Role.PARTICIPANT);
        target.setStatus("ACTIVE");
        when(users.findById(admin.getId())).thenReturn(Optional.of(admin));
        when(users.findById(target.getId())).thenReturn(Optional.of(target));
        when(users.save(target)).thenReturn(target);

        UserResponse response = service.updateUserStatus(target.getId(), "LOCKED", admin.getId());

        assertThat(response.status()).isEqualTo("LOCKED");
        ArgumentCaptor<ActivityLog> logCaptor = ArgumentCaptor.forClass(ActivityLog.class);
        verify(logs).save(logCaptor.capture());
        assertThat(logCaptor.getValue().getAction()).isEqualTo("USER_LOCKED");
        assertThat(logCaptor.getValue().getTargetId()).isEqualTo(target.getId());
        assertThat(logCaptor.getValue().getActorId()).isEqualTo(admin.getId());
    }

    @Test
    void updatesAccountWithoutRoleChangeStillWritesAnAuditLog() {
        // Input làm test fail-được: admin sửa thông tin nhưng KHÔNG đổi vai trò —
        // bản cũ không ghi ActivityLog nào ở nhánh này (verify(logs).save(...) sẽ fail).
        User admin = new User();
        admin.setId("admin-id");
        admin.setRole(Role.ADMIN);
        User existing = new User();
        existing.setId("user-1");
        existing.setRole(Role.PARTICIPANT);
        when(users.findById(admin.getId())).thenReturn(Optional.of(admin));
        when(users.findById(existing.getId())).thenReturn(Optional.of(existing));
        UserResponse updated = new UserResponse(
                "user-1", "Tên Mới", "user@example.test", "0900000001",
                Role.PARTICIPANT, "ACTIVE", false);
        when(userService.updateUser(eq("user-1"), any(UserRequest.class))).thenReturn(updated);

        UserResponse response = service.updateAccount(
                "user-1",
                new UserRequest("Tên Mới", "user@example.test", "0900000001", null, Role.PARTICIPANT),
                admin.getId());

        assertThat(response).isEqualTo(updated);
        ArgumentCaptor<ActivityLog> logCaptor = ArgumentCaptor.forClass(ActivityLog.class);
        verify(logs).save(logCaptor.capture());
        assertThat(logCaptor.getValue().getAction()).isEqualTo("USER_UPDATED");
        assertThat(logCaptor.getValue().getTargetId()).isEqualTo("user-1");
        assertThat(logCaptor.getValue().getActorId()).isEqualTo(admin.getId());
    }

    @Test
    void aggregatesAdminDashboardStatsFromRepositories() {
        when(users.count()).thenReturn(29L);
        when(users.countByRole(Role.ADMIN)).thenReturn(1L);
        when(users.countByRole(Role.ORGANIZER)).thenReturn(4L);
        when(users.countByRole(Role.JUDGE)).thenReturn(12L);
        when(users.countByRole(Role.PARTICIPANT)).thenReturn(12L);
        when(users.countByStatus("LOCKED")).thenReturn(1L);
        when(contests.count()).thenReturn(13L);
        when(contests.countByStatus(ContestStatus.ACTIVE)).thenReturn(3L);
        when(contests.countByStatus(ContestStatus.ENDED)).thenReturn(4L);
        when(submissions.count()).thenReturn(25L);
        when(submissions.countByStatus(SubmissionStatus.PENDING)).thenReturn(5L);
        when(submissions.countByStatus(SubmissionStatus.VERIFIED)).thenReturn(18L);
        when(submissions.countByStatus(SubmissionStatus.REJECTED)).thenReturn(2L);

        assertThat(service.getStats()).isEqualTo(
                new AdminStatsResponse(29, 1, 4, 12, 12, 1, 13, 3, 4, 25, 5, 18, 2));
    }
}
