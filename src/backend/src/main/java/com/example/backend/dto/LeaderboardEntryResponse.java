package com.example.backend.dto;

public record LeaderboardEntryResponse(
        int rank,
        String participantId,
        String participantName,
        int totalPoints,
        int firstAwards,
        int secondAwards,
        int thirdAwards,
        int honorableAwards,
        int totalAwards) {
}
