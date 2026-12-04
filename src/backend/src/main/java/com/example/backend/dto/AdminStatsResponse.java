package com.example.backend.dto;

public record AdminStatsResponse(
        long totalUsers,
        long admins,
        long organizers,
        long judges,
        long participants,
        long lockedUsers,
        long totalContests,
        long activeContests,
        long endedContests,
        long totalSubmissions,
        long pendingSubmissions,
        long verifiedSubmissions,
        long rejectedSubmissions) {
}
