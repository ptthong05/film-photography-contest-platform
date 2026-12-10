package com.example.backend.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.example.backend.dto.ActivityLogResponse;
import com.example.backend.dto.AdminAccountProvisionRequest;
import com.example.backend.dto.AdminAiStatsResponse;
import com.example.backend.dto.AdminAiStatusResponse;
import com.example.backend.dto.AdminSystemStatusResponse;
import com.example.backend.dto.AdminAiContestAnalyticsResponse;
import com.example.backend.dto.AdminStatsResponse;
import com.example.backend.dto.AdminSystemSettingsRequest;
import com.example.backend.dto.AdminSystemSettingsResponse;
import com.example.backend.dto.AdminUserStatusRequest;
import com.example.backend.dto.NotificationResponse;
import com.example.backend.dto.UserResponse;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.AdminAiStatusService;
import com.example.backend.service.AdminOperationsService;
import com.example.backend.service.AdminSystemStatusService;
import com.example.backend.service.AdminSystemSettingsService;
import com.example.backend.service.NotificationService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/admin")
public class AdminOperationsController {

    private final AdminOperationsService adminOperationsService;
    private final AdminSystemSettingsService adminSystemSettingsService;
    private final AdminAiStatusService adminAiStatusService;
    private final AdminSystemStatusService adminSystemStatusService;
    private final NotificationService notificationService;

    public AdminOperationsController(
            AdminOperationsService adminOperationsService,
            AdminSystemSettingsService adminSystemSettingsService,
            AdminAiStatusService adminAiStatusService,
            AdminSystemStatusService adminSystemStatusService,
            NotificationService notificationService) {
        this.adminOperationsService = adminOperationsService;
        this.adminSystemSettingsService = adminSystemSettingsService;
        this.adminAiStatusService = adminAiStatusService;
        this.adminSystemStatusService = adminSystemStatusService;
        this.notificationService = notificationService;
    }

    @GetMapping("/stats")
    public ResponseEntity<AdminStatsResponse> getStats() {
        return ResponseEntity.ok(adminOperationsService.getStats());
    }

    @GetMapping("/ai-stats")
    public ResponseEntity<AdminAiStatsResponse> getAiStats() {
        return ResponseEntity.ok(adminOperationsService.getAiStats());
    }

    @GetMapping("/ai-status")
    public ResponseEntity<AdminAiStatusResponse> getAiStatus() {
        return ResponseEntity.ok(adminAiStatusService.checkStatus());
    }

    @PostMapping("/ai-status/disconnect")
    public ResponseEntity<AdminAiStatusResponse> disconnectAi(
            @AuthenticationPrincipal AuthenticatedUser admin) {
        return ResponseEntity.ok(adminAiStatusService.disconnect(admin == null ? null : admin.id()));
    }

    @PostMapping("/ai-status/connect")
    public ResponseEntity<AdminAiStatusResponse> connectAi(
            @AuthenticationPrincipal AuthenticatedUser admin) {
        return ResponseEntity.ok(adminAiStatusService.connect(admin == null ? null : admin.id()));
    }

    @GetMapping("/ai-analytics")
    public ResponseEntity<List<AdminAiContestAnalyticsResponse>> getAiAnalytics(
            @RequestParam(required = false) String contestId) {
        return ResponseEntity.ok(adminOperationsService.getAiContestAnalytics(contestId));
    }

    @GetMapping("/settings")
    public ResponseEntity<AdminSystemSettingsResponse> getSettings() {
        return ResponseEntity.ok(adminSystemSettingsService.getSettings());
    }

    @GetMapping("/system-status")
    public ResponseEntity<AdminSystemStatusResponse> getSystemStatus() {
        return ResponseEntity.ok(adminSystemStatusService.getStatus());
    }

    @PatchMapping("/settings")
    public ResponseEntity<AdminSystemSettingsResponse> updateSettings(
            @Valid @RequestBody AdminSystemSettingsRequest request,
            @AuthenticationPrincipal AuthenticatedUser admin) {
        return ResponseEntity.ok(adminSystemSettingsService.updateSettings(request, admin.id()));
    }

    @PostMapping("/accounts")
    public ResponseEntity<UserResponse> provisionAccount(
            @Valid @RequestBody AdminAccountProvisionRequest request,
            @AuthenticationPrincipal AuthenticatedUser admin) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminOperationsService.provisionAccount(request, admin.id()));
    }

    @GetMapping("/logs")
    public ResponseEntity<List<ActivityLogResponse>> getLogs(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new IllegalArgumentException("Trang phải từ 0 và số dòng mỗi trang từ 1 đến 100");
        }
        return ResponseEntity.ok(adminOperationsService.getLogs(page, size));
    }

    // Thông báo cá nhân của admin đang đăng nhập. Tái dùng nguyên NotificationService
    // như JudgeController (/api/judge/me/notifications); không tạo service/bảng mới.
    // Khu /api/admin/** đã được SecurityConfig khoá hasRole('ADMIN') nên không thêm
    // cơ chế bảo mật thứ hai ở đây (giống các endpoint còn lại của controller này).
    // Lưu ý: hiện chưa có producer nào gửi thông báo cho admin, danh sách có thể rỗng.
    @GetMapping("/notifications")
    public ResponseEntity<List<NotificationResponse>> getNotifications(
            @AuthenticationPrincipal AuthenticatedUser admin) {
        return ResponseEntity.ok(notificationService.getForUser(admin.id()));
    }

    @PatchMapping("/notifications/read-all")
    public ResponseEntity<Void> markAllNotificationsRead(
            @AuthenticationPrincipal AuthenticatedUser admin) {
        notificationService.markAllRead(admin.id());
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/notifications/{notificationId}/read")
    public ResponseEntity<NotificationResponse> markNotificationRead(
            @AuthenticationPrincipal AuthenticatedUser admin,
            @PathVariable String notificationId) {
        return ResponseEntity.ok(notificationService.markRead(admin.id(), notificationId));
    }

    @PatchMapping("/users/{userId}/status")
    public ResponseEntity<UserResponse> updateUserStatus(
            @PathVariable String userId,
            @Valid @RequestBody AdminUserStatusRequest request,
            @AuthenticationPrincipal AuthenticatedUser admin) {
        return ResponseEntity.ok(adminOperationsService.updateUserStatus(
                userId, request.status(), admin.id()));
    }
}
