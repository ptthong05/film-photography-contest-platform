package com.example.backend.dto;

import com.example.backend.enums.EvaluationAuditAction;

import java.time.Instant;

/** Một dòng nhật ký phiếu chấm cho ban tổ chức */
public record EvaluationAuditResponse(
        String id,
        Instant at,
        EvaluationAuditAction action,
        String evaluationId,
        String submissionId,
        String submissionTitle,
        String roundName,
        String judgeId,
        String judgeName,
        Double totalScore,
        String scoresSnapshot,
        long evaluationVersion
) {
}
