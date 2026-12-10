package com.example.backend.controller;

import com.example.backend.dto.NotificationResponse;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.NotificationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** API thông báo chung cho mọi tài khoản đã đăng nhập (Thí sinh, Ban tổ chức, Giám khảo, Admin). */
@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping("/mine")
    public ResponseEntity<List<NotificationResponse>> mine(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        AuthenticatedUser actor = requireAuthenticated(currentUser);
        return ResponseEntity.ok(notificationService.getForUser(actor.id()));
    }

    @PatchMapping("/read-all")
    public ResponseEntity<Void> markAllRead(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        AuthenticatedUser actor = requireAuthenticated(currentUser);
        notificationService.markAllRead(actor.id());
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{notificationId}/read")
    public ResponseEntity<NotificationResponse> markRead(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable String notificationId) {
        AuthenticatedUser actor = requireAuthenticated(currentUser);
        return ResponseEntity.ok(notificationService.markRead(actor.id(), notificationId));
    }

    private static AuthenticatedUser requireAuthenticated(AuthenticatedUser user) {
        if (user == null) {
            throw new AccessDeniedException("Vui lòng đăng nhập để xem thông báo");
        }
        return user;
    }
}
