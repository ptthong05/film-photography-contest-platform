package com.example.backend.dto;

import com.example.backend.enums.PublicationStatus;

import java.time.Instant;

/** Một dòng lịch sử công bố/thu hồi kết quả của cuộc thi */
public record ResultPublicationResponse(
        String id,
        PublicationStatus status,
        Instant publishedAt,
        String publishedByName,
        Instant revokedAt,
        String revokedByName,
        String revokeReason,
        int resultCount,
        int awardedCount
) {
}
