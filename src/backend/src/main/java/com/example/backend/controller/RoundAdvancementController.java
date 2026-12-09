package com.example.backend.controller;

import com.example.backend.dto.AdvancementDecisionResponse;
import com.example.backend.dto.AdvancementOverviewResponse;
import com.example.backend.dto.AdvancementRequest;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.RoundAdvancementService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Chuyển vòng (ban tổ chức). GET /api/contests/** công khai ở SecurityConfig nên mọi hàm đều có @PreAuthorize. */
@RestController
@RequestMapping("/api/contests/{contestId}")
@PreAuthorize("hasAnyRole('ORGANIZER', 'ADMIN')")
public class RoundAdvancementController {

    private final RoundAdvancementService advancementService;

    public RoundAdvancementController(RoundAdvancementService advancementService) {
        this.advancementService = advancementService;
    }

    /** Bài của vòng: điểm, đủ điều kiện xét chưa, quyết định hiện hành */
    @GetMapping("/rounds/{roundId}/advancement")
    public ResponseEntity<AdvancementOverviewResponse> getOverview(@PathVariable Long contestId, @PathVariable Long roundId) {
        return ResponseEntity.ok(advancementService.getOverview(contestId, roundId));
    }

    @PostMapping("/rounds/{roundId}/advancement")
    public ResponseEntity<List<AdvancementDecisionResponse>> decide(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long contestId,
            @PathVariable Long roundId,
            @Valid @RequestBody AdvancementRequest request) {
        return ResponseEntity.ok(advancementService.decide(contestId, roundId, request, currentUser));
    }

    /** Lịch sử quyết định chuyển vòng */
    @GetMapping("/advancements")
    public ResponseEntity<List<AdvancementDecisionResponse>> getHistory(@PathVariable Long contestId) {
        return ResponseEntity.ok(advancementService.getHistory(contestId));
    }
}
