package com.example.backend.ai;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** Phản hồi của GET /health từ AI module. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record AiModuleHealthResponse(
        String status,
        String model,
        String tagSuggestionModel) {
}
