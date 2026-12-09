package com.example.backend.controller;

import com.example.backend.dto.ContestResultResponse;
import com.example.backend.dto.ContestScoringResponse;
import com.example.backend.dto.PrizeStructureRequest;
import com.example.backend.dto.PrizeStructureResponse;
import com.example.backend.dto.PublishReadinessResponse;
import com.example.backend.dto.PublishResultsRequest;
import com.example.backend.dto.ResultPublicationResponse;
import com.example.backend.dto.ResultStatusRequest;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.ResultService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Tổng hợp điểm, cơ cấu giải, công bố/thu hồi (ban tổ chức) và kết quả công bố (công khai) của một cuộc thi.
 * SecurityConfig cho phép GET /api/contests/** không cần đăng nhập nên các GET nội bộ phải có @PreAuthorize.
 */
@RestController
@RequestMapping("/api/contests/{contestId}")
public class ResultController {

    private static final String ORGANIZER_ROLES = "hasAnyRole('ORGANIZER', 'ADMIN')";

    private final ResultService resultService;

    public ResultController(ResultService resultService) {
        this.resultService = resultService;
    }

    /** roundId: tổng hợp riêng một vòng; category: chỉ một hạng mục. Bỏ trống cả hai = bảng xếp hạng chung */
    @GetMapping("/scoring")
    @PreAuthorize(ORGANIZER_ROLES)
    public ResponseEntity<ContestScoringResponse> getScoring(
            @PathVariable Long contestId,
            @RequestParam(required = false) Long roundId,
            @RequestParam(required = false) String category) {
        return ResponseEntity.ok(resultService.getScoring(contestId, roundId, category));
    }

    /** Điều kiện công bố: phiếu đã chốt, vòng cuối đã chấm xong */
    @GetMapping("/results/readiness")
    @PreAuthorize(ORGANIZER_ROLES)
    public ResponseEntity<PublishReadinessResponse> getReadiness(@PathVariable Long contestId) {
        return ResponseEntity.ok(resultService.getReadiness(contestId));
    }

    @GetMapping("/prize-structure")
    @PreAuthorize(ORGANIZER_ROLES)
    public ResponseEntity<PrizeStructureResponse> getPrizeStructure(@PathVariable Long contestId) {
        return ResponseEntity.ok(resultService.getPrizeStructure(contestId));
    }

    @PutMapping("/prize-structure")
    @PreAuthorize(ORGANIZER_ROLES)
    public ResponseEntity<PrizeStructureResponse> updatePrizeStructure(
            @PathVariable Long contestId,
            @Valid @RequestBody PrizeStructureRequest request) {
        return ResponseEntity.ok(resultService.updatePrizeStructure(contestId, request));
    }

    @GetMapping("/results")
    public ResponseEntity<List<ContestResultResponse>> getResults(@PathVariable Long contestId) {
        return ResponseEntity.ok(resultService.getPublished(contestId));
    }

    @PostMapping("/results")
    @PreAuthorize(ORGANIZER_ROLES)
    public ResponseEntity<ContestScoringResponse> publish(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long contestId,
            @Valid @RequestBody(required = false) PublishResultsRequest request) {
        return ResponseEntity.ok(resultService.publish(contestId, request, currentUser));
    }

    /** Thu hồi công bố kèm lý do; điểm và lịch sử được giữ lại */
    @PatchMapping("/results/status")
    @PreAuthorize(ORGANIZER_ROLES)
    public ResponseEntity<ContestScoringResponse> changeStatus(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long contestId,
            @Valid @RequestBody ResultStatusRequest request) {
        return ResponseEntity.ok(resultService.changeStatus(contestId, request, currentUser));
    }

    @GetMapping("/results/history")
    @PreAuthorize(ORGANIZER_ROLES)
    public ResponseEntity<List<ResultPublicationResponse>> getHistory(@PathVariable Long contestId) {
        return ResponseEntity.ok(resultService.getHistory(contestId));
    }
}
