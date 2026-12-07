package com.example.backend.dto;

public record OrganizerStatsResponse(
        long totalContests,
        long upcomingContests,
        long activeContests,
        long endedContests,
        long totalSubmissions,
        long pendingSubmissions,
        long verifiedSubmissions,
        long rejectedSubmissions) {
}
