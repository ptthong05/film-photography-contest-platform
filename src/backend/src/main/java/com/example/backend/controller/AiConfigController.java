package com.example.backend.controller;

import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.AiConfigService;
import com.example.backend.service.AiConfigService.AiConfigDto;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Đọc và cập nhật cấu hình AI toàn hệ thống (lưu trong MySQL system_settings).
 */
@RestController
public class AiConfigController {

    private final AiConfigService aiConfigService;

    public AiConfigController(AiConfigService aiConfigService) {
        this.aiConfigService = aiConfigService;
    }

    @GetMapping("/api/ai-config")
    public ResponseEntity<AiConfigDto> getPublicAiConfig() {
        return ResponseEntity.ok(aiConfigService.getCurrent());
    }

    @PutMapping("/api/admin/ai-config")
    public ResponseEntity<AiConfigDto> updateAiConfig(
            @AuthenticationPrincipal AuthenticatedUser admin,
            @Valid @RequestBody AiConfigDto request) {
        String adminId = admin == null ? "ADMIN" : admin.id();
        return ResponseEntity.ok(aiConfigService.update(request, adminId));
    }
}
