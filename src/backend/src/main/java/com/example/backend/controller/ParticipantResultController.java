package com.example.backend.controller;

import com.example.backend.dto.ParticipantResultResponse;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.ParticipantResultService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Thí sinh xem điểm, kết quả và nhận xét các bài của mình sau khi cuộc thi công bố */
@RestController
public class ParticipantResultController {

    private final ParticipantResultService participantResultService;

    public ParticipantResultController(ParticipantResultService participantResultService) {
        this.participantResultService = participantResultService;
    }

    @GetMapping("/api/participant/me/results")
    @PreAuthorize("hasAnyRole('PARTICIPANT', 'ADMIN')")
    public ResponseEntity<List<ParticipantResultResponse>> getMyResults(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(participantResultService.getMyResults(currentUser.id()));
    }
}
