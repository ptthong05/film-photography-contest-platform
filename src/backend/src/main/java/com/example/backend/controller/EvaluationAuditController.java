package com.example.backend.controller;

import com.example.backend.dto.EvaluationAuditResponse;
import com.example.backend.service.EvaluationAuditService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Nhật ký phiếu chấm của một cuộc thi, chỉ ban tổ chức/quản trị viên */
@RestController
public class EvaluationAuditController {

    private final EvaluationAuditService auditService;

    public EvaluationAuditController(EvaluationAuditService auditService) {
        this.auditService = auditService;
    }

    @GetMapping("/api/contests/{contestId}/evaluation-audits")
    @PreAuthorize("hasAnyRole('ORGANIZER', 'ADMIN')")
    public ResponseEntity<List<EvaluationAuditResponse>> getForContest(
            @PathVariable Long contestId, @RequestParam(required = false) String submissionId) {
        return ResponseEntity.ok(auditService.getForContest(contestId, submissionId));
    }
}
