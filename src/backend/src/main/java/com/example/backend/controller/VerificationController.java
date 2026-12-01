package com.example.backend.controller;

import com.example.backend.dto.*;
import com.example.backend.service.SubmissionService;
import com.example.backend.storage.ImageStorage;

import jakarta.validation.Valid;

import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@Profile("tv3")
@RequestMapping("/api/submissions/{id}")
public class VerificationController {
    private final SubmissionService service;
    private final ImageStorage storage;

    public VerificationController(SubmissionService service, ImageStorage storage) {
        this.service = service;
        this.storage = storage;
    }

    /**
     * Nhận JSON reason đã validation cho bài id; service kiểm tra vai trò/quyền contest và tạo yêu cầu bằng
     * chứng, trả 204.
     */
    @PostMapping("/evidence-requests")
    public ResponseEntity<Void> request(
            @PathVariable String id, @Valid @RequestBody VerificationReasonRequest q) {
        service.requestEvidence(id, q);
        return ResponseEntity.noContent().build();
    }

    /**
     * Nhận ảnh file và ghi chú EvidenceNoteRequest cho bài id. Đây là bổ sung bằng chứng, không phải upload
     * thay tác phẩm.
     */
    @PostMapping(value = "/evidence", consumes = "multipart/form-data")
    public ResponseEntity<Void> provide(
            @PathVariable String id,
            @Valid @ModelAttribute EvidenceNoteRequest q,
            @RequestParam("file") MultipartFile file) {
        service.provideEvidence(id, q, file);
        return ResponseEntity.noContent().build();
    }

    /**
     * Đọc lịch sử của bài id sau kiểm tra chủ hoặc quyền quản lý cuộc thi; không công khai bằng chứng qua
     * URL cloud.
     */
    @GetMapping("/verification-history")
    public List<VerificationEventResponse> history(@PathVariable String id) {
        return service.verificationHistory(id);
    }

    /**
     * Trả trạng thái bằng chứng cùng snapshot AI nếu provider TV5 có sẵn; không thực hiện quyết định duyệt.
     */
    @GetMapping("/verification-context")
    public VerificationContextResponse context(@PathVariable String id) {
        return service.verificationContext(id);
    }

    /**
     * Đọc bằng chứng eventId phải thuộc bài id và người gọi có quyền xem bài. Trả bytes no-store; không trả
     * public ID hoặc URL ký.
     */
    @GetMapping("/verification-history/{eventId}/evidence")
    public ResponseEntity<byte[]> evidence(@PathVariable String id, @PathVariable String eventId) {
        var image = service.evidence(id, eventId, storage);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType(image.contentType()))
                .header("X-Content-Type-Options", "nosniff")
                .body(image.content());
    }
}
