package com.example.backend.dto;

public record AdminSystemSettingsResponse(
        int maxUploadMegabytes,
        int maxImageMegapixels,
        int maxSubmissionsPerParticipant) {
}
