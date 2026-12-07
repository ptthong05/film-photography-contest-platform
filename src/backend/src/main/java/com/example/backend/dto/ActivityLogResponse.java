package com.example.backend.dto;

import java.time.Instant;

import com.example.backend.entity.ActivityLog;

public record ActivityLogResponse(
        String id,
        String actorId,
        String actorRole,
        String action,
        String targetType,
        String targetId,
        String details,
        Instant createdAt) {

    public static ActivityLogResponse fromEntity(ActivityLog log) {
        return new ActivityLogResponse(
                log.getId(), log.getActorId(), log.getActorRole(), log.getAction(),
                log.getTargetType(), log.getTargetId(), log.getDetails(), log.getCreatedAt());
    }
}
