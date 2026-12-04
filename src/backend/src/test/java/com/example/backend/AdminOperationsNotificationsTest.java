package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import com.example.backend.controller.AdminOperationsController;
import com.example.backend.dto.NotificationResponse;
import com.example.backend.enums.NotificationType;
import com.example.backend.enums.Role;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.AdminAiStatusService;
import com.example.backend.service.AdminOperationsService;
import com.example.backend.service.AdminSystemSettingsService;
import com.example.backend.service.AdminSystemStatusService;
import com.example.backend.service.NotificationService;

/**
 * Test wiring cho 3 endpoint thông báo admin (P5): controller phải lấy đúng
 * user từ @AuthenticationPrincipal và uỷ thác cho NotificationService.
 * Input làm test fail được: nếu controller dùng id khác id của admin đang
 * đăng nhập, hoặc nuốt ResourceNotFoundException khi đánh dấu thông báo
 * của người khác, các assert/verify dưới đây sẽ fail.
 */
@ExtendWith(MockitoExtension.class)
class AdminOperationsNotificationsTest {

    @Mock AdminOperationsService adminOperationsService;
    @Mock AdminSystemSettingsService adminSystemSettingsService;
    @Mock AdminAiStatusService adminAiStatusService;
    @Mock AdminSystemStatusService adminSystemStatusService;
    @Mock NotificationService notificationService;

    AdminOperationsController controller;
    AuthenticatedUser admin;

    @BeforeEach
    void init() {
        controller = new AdminOperationsController(
                adminOperationsService,
                adminSystemSettingsService,
                adminAiStatusService,
                adminSystemStatusService,
                notificationService);
        admin = new AuthenticatedUser("admin-1", "admin@gmail.com", Role.ADMIN);
    }

    @Test
    void getNotificationsReturnsOnlyCurrentAdminsNotifications() {
        NotificationResponse own = new NotificationResponse(
                "n-1", NotificationType.NEW_SUBMISSION, "Có bài nộp mới",
                Instant.parse("2026-12-04T00:00:00Z"), false);
        when(notificationService.getForUser("admin-1")).thenReturn(List.of(own));

        var response = controller.getNotifications(admin);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsExactly(own);
        verify(notificationService).getForUser("admin-1");
    }

    @Test
    void markNotificationReadDelegatesWithCurrentAdminId() {
        NotificationResponse read = new NotificationResponse(
                "n-1", NotificationType.NEW_SUBMISSION, "Có bài nộp mới",
                Instant.parse("2026-12-04T00:00:00Z"), true);
        when(notificationService.markRead("admin-1", "n-1")).thenReturn(read);

        var response = controller.markNotificationRead(admin, "n-1");

        assertThat(response.getBody()).isEqualTo(read);
        assertThat(response.getBody().isRead()).isTrue();
        verify(notificationService).markRead("admin-1", "n-1");
    }

    @Test
    void markNotificationReadOfAnotherUsersNotificationPropagatesNotFound() {
        // Thông báo "n-9" thuộc về người khác: NotificationService ném 404,
        // controller không được nuốt lỗi / tự đánh dấu đã đọc.
        when(notificationService.markRead("admin-1", "n-9"))
                .thenThrow(new ResourceNotFoundException("Không tìm thấy thông báo"));

        assertThatThrownBy(() -> controller.markNotificationRead(admin, "n-9"))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void markAllNotificationsReadDelegatesAndReturnsNoContent() {
        var response = controller.markAllNotificationsRead(admin);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        verify(notificationService).markAllRead("admin-1");
    }
}
