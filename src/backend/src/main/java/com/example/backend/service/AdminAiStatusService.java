package com.example.backend.service;

import java.time.Instant;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.example.backend.ai.AiModuleClient;
import com.example.backend.ai.AiModuleHealthResponse;
import com.example.backend.dto.AdminAiStatusResponse;

/** Kiểm tra AI module qua GET /health. Không bao giờ ném lỗi ra ngoài: AI sập thì trả DOWN kèm lý do. */
@Service
public class AdminAiStatusService {

    private static final Logger log = LoggerFactory.getLogger(AdminAiStatusService.class);

    private final AiModuleClient aiModuleClient;

    public AdminAiStatusService(AiModuleClient aiModuleClient) {
        this.aiModuleClient = aiModuleClient;
    }

    public AdminAiStatusResponse checkStatus() {
        Instant checkedAt = Instant.now();
        try {
            AiModuleHealthResponse health = aiModuleClient.health();
            if (!"ok".equalsIgnoreCase(health.status())) {
                return new AdminAiStatusResponse(
                        "DOWN", health.model(), health.tagSuggestionModel(),
                        "AI module đang tải model, chưa sẵn sàng", checkedAt);
            }
            return new AdminAiStatusResponse(
                    "UP", health.model(), health.tagSuggestionModel(), null, checkedAt);
        } catch (IllegalStateException notConfigured) {
            return new AdminAiStatusResponse("DOWN", null, null, notConfigured.getMessage(), checkedAt);
        } catch (RuntimeException unreachable) {
            log.warn("Kiểm tra trạng thái AI module thất bại: {}", unreachable.getClass().getSimpleName());
            return new AdminAiStatusResponse(
                    "DOWN", null, null, "Không kết nối được AI module hoặc AI module trả lỗi", checkedAt);
        }
    }
}
