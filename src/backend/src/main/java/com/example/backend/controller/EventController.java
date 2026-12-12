package com.example.backend.controller;

import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.EventEmailService;
import com.example.backend.service.EventService;
import com.example.backend.service.EventService.EventDto;
import com.example.backend.service.EventService.EventRegistrationDto;
import com.example.backend.service.EventService.EventRequest;
import com.example.backend.service.EventService.RegisterEventRequest;
import com.example.backend.service.EventService.RegisterEventResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class EventController {

    private final EventService eventService;
    private final EventEmailService eventEmailService;

    public record SenderEmailDto(String senderEmail, boolean hasAppPassword) {
    }

    public record UpdateSenderEmailRequest(
            @NotBlank(message = "Vui lòng nhập email gửi thư mời")
            @Email(message = "Email gửi không hợp lệ")
            @Size(max = 180)
            String senderEmail,
            @Size(max = 120)
            String appPassword
    ) {
    }

    public record TestEmailRequest(
            @NotBlank(message = "Vui lòng nhập email nhận thử")
            @Email(message = "Email nhận không hợp lệ")
            @Size(max = 180)
            String recipientEmail
    ) {
    }

    public EventController(EventService eventService, EventEmailService eventEmailService) {
        this.eventService = eventService;
        this.eventEmailService = eventEmailService;
    }

    @GetMapping("/api/events/sender-email")
    public ResponseEntity<SenderEmailDto> getPublicSenderEmail() {
        var status = eventEmailService.getMailConfigStatus();
        return ResponseEntity.ok(new SenderEmailDto(status.senderEmail(), status.hasAppPassword()));
    }

    @GetMapping("/api/events")
    public ResponseEntity<List<EventDto>> listPublicEvents() {
        return ResponseEntity.ok(eventService.getAllEvents());
    }

    @GetMapping("/api/events/{eventId}")
    public ResponseEntity<EventDto> getPublicEvent(@PathVariable Long eventId) {
        return ResponseEntity.ok(eventService.getEventById(eventId));
    }

    @PostMapping("/api/events/{eventId}/register")
    public ResponseEntity<RegisterEventResponse> registerPublicEvent(
            @PathVariable Long eventId,
            @Valid @RequestBody RegisterEventRequest request) {
        return ResponseEntity.ok(eventService.register(eventId, request));
    }

    @GetMapping("/api/admin/events")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<EventDto>> listAdminEvents() {
        return ResponseEntity.ok(eventService.getAllEvents());
    }

    @PostMapping("/api/admin/events")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<EventDto> createEvent(
            @AuthenticationPrincipal AuthenticatedUser admin,
            @Valid @RequestBody EventRequest request) {
        return ResponseEntity.ok(eventService.createEvent(request, admin));
    }

    @PutMapping("/api/admin/events/{eventId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<EventDto> updateEvent(
            @AuthenticationPrincipal AuthenticatedUser admin,
            @PathVariable Long eventId,
            @Valid @RequestBody EventRequest request) {
        return ResponseEntity.ok(eventService.updateEvent(eventId, request, admin));
    }

    @DeleteMapping("/api/admin/events/{eventId}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteEvent(
            @AuthenticationPrincipal AuthenticatedUser admin,
            @PathVariable Long eventId) {
        eventService.deleteEvent(eventId, admin);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/admin/events/{eventId}/registrations")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<EventRegistrationDto>> getEventRegistrations(@PathVariable Long eventId) {
        return ResponseEntity.ok(eventService.getRegistrations(eventId));
    }

    @GetMapping("/api/admin/events/sender-email")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SenderEmailDto> getSenderEmail() {
        var status = eventEmailService.getMailConfigStatus();
        return ResponseEntity.ok(new SenderEmailDto(status.senderEmail(), status.hasAppPassword()));
    }

    @PutMapping("/api/admin/events/sender-email")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SenderEmailDto> updateSenderEmail(@Valid @RequestBody UpdateSenderEmailRequest request) {
        var status = eventEmailService.updateMailConfig(request.senderEmail(), request.appPassword());
        return ResponseEntity.ok(new SenderEmailDto(status.senderEmail(), status.hasAppPassword()));
    }

    @PostMapping("/api/admin/events/test-email")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<EventEmailService.EmailDispatchResult> sendTestEmail(
            @Valid @RequestBody TestEmailRequest request) {
        return ResponseEntity.ok(eventEmailService.sendTestEmail(request.recipientEmail()));
    }
}
