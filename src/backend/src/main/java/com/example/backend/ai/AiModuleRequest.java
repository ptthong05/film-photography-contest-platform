package com.example.backend.ai;

public record AiModuleRequest(
        String submissionId,
        String imageUrl,
        Metadata metadata) {

    public record Metadata(String filmStock, String camera) {
    }
}
