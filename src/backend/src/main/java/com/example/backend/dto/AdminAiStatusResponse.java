package com.example.backend.dto;

import java.time.Instant;

/**
 * Trạng thái dịch vụ AI do backend kiểm tra thật.
 * status chỉ nhận UP hoặc DOWN; reason chỉ có khi DOWN.
 */
public record AdminAiStatusResponse(
        String status,
        String model,
        String tagSuggestionModel,
        String reason,
        Instant checkedAt) {
}
