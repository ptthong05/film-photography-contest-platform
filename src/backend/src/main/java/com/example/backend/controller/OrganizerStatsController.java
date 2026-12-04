package com.example.backend.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.example.backend.dto.OrganizerStatsResponse;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.OrganizerStatsService;

@RestController
@RequestMapping("/api/organizer")
public class OrganizerStatsController {

    private final OrganizerStatsService organizerStatsService;

    public OrganizerStatsController(OrganizerStatsService organizerStatsService) {
        this.organizerStatsService = organizerStatsService;
    }

    @GetMapping("/stats")
    @PreAuthorize("hasRole('ORGANIZER')")
    public ResponseEntity<OrganizerStatsResponse> getStats(
            @AuthenticationPrincipal AuthenticatedUser organizer) {
        return ResponseEntity.ok(organizerStatsService.getStats(organizer.id()));
    }
}
