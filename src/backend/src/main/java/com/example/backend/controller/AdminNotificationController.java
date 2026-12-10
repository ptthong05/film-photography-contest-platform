package com.example.backend.controller;

import com.example.backend.entity.ActivityLog;
import com.example.backend.entity.User;
import com.example.backend.enums.NotificationType;
import com.example.backend.enums.Role;
import com.example.backend.exception.BadRequestException;
import com.example.backend.repository.ActivityLogRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.NotificationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Cho phép Admin gửi tin nhắn/thông báo từ tab Nhật ký log tới Judge, Thí sinh
 * (Participant) và Ban tổ chức (Organizer),
 * đồng thời lưu lịch sử tin nhắn đã gửi.
 */
@RestController
@RequestMapping("/api/admin/messages")
public class AdminNotificationController {

    private static final String ACTION_SENT = "ADMIN_MESSAGE_SENT";
    private static final Set<Role> ALLOWED_TARGET_ROLES = EnumSet.of(Role.JUDGE, Role.PARTICIPANT, Role.ORGANIZER,
            Role.ADMIN);

    public record AdminBroadcastRequest(
            String title,
            @NotBlank(message = "Nội dung thông báo không được để trống") String message,
            List<Role> targetRoles,
            List<String> recipientIds) {
    }

    public record AdminBroadcastResponse(
            String id,
            String senderId,
            List<String> targetRoles,
            int recipientCount,
            String title,
            String message,
            Instant sentAt) {
    }

    public record AdminSentMessageItem(
            String id,
            String senderId,
            String targetSummary,
            String message,
            Instant sentAt) {
    }

    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final ActivityLogRepository activityLogRepository;

    public AdminNotificationController(
            UserRepository userRepository,
            NotificationService notificationService,
            ActivityLogRepository activityLogRepository) {
        this.userRepository = userRepository;
        this.notificationService = notificationService;
        this.activityLogRepository = activityLogRepository;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<List<AdminSentMessageItem>> listSentMessages() {
        List<AdminSentMessageItem> history = activityLogRepository
                .findTop50ByActionOrderByCreatedAtDesc(ACTION_SENT).stream()
                .map(log -> new AdminSentMessageItem(
                        log.getId(),
                        log.getActorId() == null ? "ADMIN" : log.getActorId(),
                        log.getTargetId() == null ? "" : log.getTargetId(),
                        log.getDetails() == null ? "" : log.getDetails(),
                        log.getCreatedAt()))
                .toList();
        return ResponseEntity.ok(history);
    }

    @PostMapping
    @Transactional
    public ResponseEntity<AdminBroadcastResponse> sendBroadcast(
            @AuthenticationPrincipal AuthenticatedUser admin,
            @Valid @RequestBody AdminBroadcastRequest request) {
        String cleanTitle = request.title() == null ? "" : request.title().trim();
        String cleanBody = request.message().trim();
        String formattedMessage = cleanTitle.isEmpty() ? cleanBody : "[" + cleanTitle + "] " + cleanBody;

        List<Role> roles = request.targetRoles() == null ? List.of()
                : request.targetRoles().stream()
                        .filter(ALLOWED_TARGET_ROLES::contains)
                        .distinct()
                        .toList();
        List<String> explicitIds = request.recipientIds() == null ? List.of()
                : request.recipientIds().stream()
                        .filter(id -> id != null && !id.isBlank())
                        .map(String::trim)
                        .distinct()
                        .toList();

        if (roles.isEmpty() && explicitIds.isEmpty()) {
            throw new BadRequestException("Vui lòng chọn ít nhất một nhóm hoặc tài khoản nhận thông báo");
        }

        Map<String, User> recipientsById = new LinkedHashMap<>();
        if (!explicitIds.isEmpty()) {
            for (User user : userRepository.findAllById(explicitIds)) {
                if (isActive(user)) {
                    recipientsById.put(user.getId(), user);
                }
            }
        } else {
            for (User user : userRepository.findByRoleIn(roles)) {
                if (isActive(user)) {
                    recipientsById.put(user.getId(), user);
                }
            }
        }

        if (recipientsById.isEmpty()) {
            throw new BadRequestException("Không tìm thấy tài khoản đang hoạt động nào thuộc nhóm đã chọn");
        }

        for (User recipient : recipientsById.values()) {
            notificationService.notify(recipient.getId(), NotificationType.SYSTEM_MESSAGE, formattedMessage);
        }

        String roleSummary = roles.isEmpty()
                ? recipientsById.values().stream()
                        .map(u -> u.getRole().name())
                        .distinct()
                        .collect(Collectors.joining(", "))
                : roles.stream().map(Role::name).collect(Collectors.joining(", "));

        ActivityLog log = new ActivityLog();
        log.setActorId(admin == null ? "ADMIN" : admin.id());
        log.setActorRole("ADMIN");
        log.setAction(ACTION_SENT);
        log.setTargetType("NOTIFICATION");
        log.setTargetId(roleSummary + " (" + recipientsById.size() + " người nhận)");
        log.setDetails(formattedMessage);
        ActivityLog savedLog = activityLogRepository.save(log);

        return ResponseEntity.status(HttpStatus.CREATED).body(new AdminBroadcastResponse(
                savedLog.getId(),
                savedLog.getActorId(),
                roles.isEmpty() ? List.of(roleSummary) : roles.stream().map(Role::name).toList(),
                recipientsById.size(),
                cleanTitle,
                cleanBody,
                savedLog.getCreatedAt()));
    }

    private static boolean isActive(User user) {
        return user != null && (user.getStatus() == null || !"LOCKED".equalsIgnoreCase(user.getStatus()));
    }
}
