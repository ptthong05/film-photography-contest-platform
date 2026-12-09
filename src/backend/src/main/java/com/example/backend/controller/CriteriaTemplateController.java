package com.example.backend.controller;

import com.example.backend.dto.CriteriaTemplateRequest;
import com.example.backend.dto.CriteriaTemplateResponse;
import com.example.backend.dto.JudgingCriterionResponse;
import com.example.backend.service.CriteriaTemplateService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Bộ tiêu chí chấm mẫu. Quản trị viên (TV5) tạo/sửa/xóa; ban tổ chức xem và áp vào cuộc thi.
 */
@RestController
public class CriteriaTemplateController {

    private final CriteriaTemplateService templateService;

    public CriteriaTemplateController(CriteriaTemplateService templateService) {
        this.templateService = templateService;
    }

    @GetMapping("/api/criteria-templates")
    @PreAuthorize("hasAnyRole('ADMIN', 'ORGANIZER')")
    public ResponseEntity<List<CriteriaTemplateResponse>> getAll() {
        return ResponseEntity.ok(templateService.getAll());
    }

    @GetMapping("/api/criteria-templates/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'ORGANIZER')")
    public ResponseEntity<CriteriaTemplateResponse> getById(@PathVariable String id) {
        return ResponseEntity.ok(templateService.getById(id));
    }

    @PostMapping("/api/criteria-templates")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CriteriaTemplateResponse> create(@Valid @RequestBody CriteriaTemplateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(templateService.create(request));
    }

    @PutMapping("/api/criteria-templates/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<CriteriaTemplateResponse> update(
            @PathVariable String id, @Valid @RequestBody CriteriaTemplateRequest request) {
        return ResponseEntity.ok(templateService.update(id, request));
    }

    @DeleteMapping("/api/criteria-templates/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        templateService.delete(id);
        return ResponseEntity.noContent().build();
    }

    /** Áp bộ mẫu thành bộ tiêu chí của cuộc thi (thay toàn bộ, chặn khi đã có phiếu chấm) */
    @PostMapping("/api/contests/{contestId}/criteria/from-template/{templateId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'ORGANIZER')")
    public ResponseEntity<List<JudgingCriterionResponse>> applyToContest(
            @PathVariable Long contestId, @PathVariable String templateId) {
        return ResponseEntity.ok(templateService.applyToContest(contestId, templateId));
    }
}
