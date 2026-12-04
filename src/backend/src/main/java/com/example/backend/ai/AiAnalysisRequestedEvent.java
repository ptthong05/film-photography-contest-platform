package com.example.backend.ai;

public record AiAnalysisRequestedEvent(String analysisResultId, AiModuleRequest request) {
}
