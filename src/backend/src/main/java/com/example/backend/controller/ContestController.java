package com.example.backend.controller;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.example.backend.dto.ContestRequest;
import com.example.backend.dto.ContestResponse;
import com.example.backend.enums.ContestStatus;
import com.example.backend.enums.Role;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.ContestService;

import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import com.example.backend.security.AuthenticatedUser;

@RestController
@RequestMapping("/api/contests")
public class ContestController {

    private static final Path BANNER_DIR = Paths.get("uploads", "contest-banners");
    private static final long MAX_BANNER_BYTES = 5L * 1024L * 1024L;

    private final ContestService contestService;

    public ContestController(ContestService contestService) {
        this.contestService = contestService;
    }

    @GetMapping
    public ResponseEntity<List<ContestResponse>> getAllContests(
            @RequestParam(required = false) ContestStatus status,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) String keyword) {
        return ResponseEntity.ok(contestService.getAllContests(status, categoryId, keyword));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ContestResponse> getContestById(@PathVariable Long id) {
        return ResponseEntity.ok(contestService.getContestById(id));
    }

    @PostMapping(value = "/banner", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, String>> uploadBanner(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @RequestParam("file") MultipartFile file) {
        if (currentUser == null || (currentUser.role() != Role.ORGANIZER && currentUser.role() != Role.ADMIN)) {
            throw new AccessDeniedException("Chỉ Ban tổ chức hoặc Quản trị viên mới được tải lên ảnh bìa cuộc thi");
        }
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Vui lòng chọn tệp ảnh bìa");
        }
        if (file.getSize() > MAX_BANNER_BYTES) {
            throw new BadRequestException("Ảnh bìa tối đa 5 MB");
        }

        String contentType = file.getContentType() == null ? "" : file.getContentType().toLowerCase(Locale.ROOT);
        String ext = switch (contentType) {
            case MediaType.IMAGE_PNG_VALUE -> ".png";
            case MediaType.IMAGE_JPEG_VALUE -> ".jpg";
            case "image/webp" -> ".webp";
            default -> throw new BadRequestException("Chỉ hỗ trợ ảnh PNG, JPG hoặc WebP");
        };

        String fileName = "contest-banner-" + UUID.randomUUID() + ext;
        try {
            Files.createDirectories(BANNER_DIR);
            Files.write(BANNER_DIR.resolve(fileName), file.getBytes());
            return ResponseEntity.ok(Map.of("url", "/api/contests/banner/" + fileName));
        } catch (IOException ex) {
            throw new BadRequestException("Không lưu được ảnh bìa lên máy chủ");
        }
    }

    @GetMapping("/banner/{fileName}")
    public ResponseEntity<byte[]> readBanner(@PathVariable String fileName) {
        if (fileName == null || !fileName.matches("[a-zA-Z0-9._-]+") || fileName.contains("..")) {
            throw new BadRequestException("Tên file ảnh không hợp lệ");
        }
        Path target = BANNER_DIR.resolve(fileName);
        if (!Files.exists(target)) {
            throw new ResourceNotFoundException("Không tìm thấy ảnh bìa cuộc thi");
        }
        MediaType mediaType = MediaType.IMAGE_JPEG;
        String lower = fileName.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".png")) {
            mediaType = MediaType.IMAGE_PNG;
        } else if (lower.endsWith(".webp")) {
            mediaType = MediaType.parseMediaType("image/webp");
        }
        try {
            byte[] bytes = Files.readAllBytes(target);
            return ResponseEntity.ok()
                    .cacheControl(CacheControl.maxAge(Duration.ofDays(30)))
                    .contentType(mediaType)
                    .body(bytes);
        } catch (IOException ex) {
            throw new ResourceNotFoundException("Không đọc được file ảnh bìa");
        }
    }

    @PostMapping
    public ResponseEntity<ContestResponse> createContest(
            @Valid @RequestBody ContestRequest request,
            @AuthenticationPrincipal AuthenticatedUser actor) {
        return ResponseEntity.status(HttpStatus.CREATED).body(contestService.createContest(request, actor));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ContestResponse> updateContest(@PathVariable Long id,

        @Valid @RequestBody ContestRequest request, @AuthenticationPrincipal AuthenticatedUser actor) {
        return ResponseEntity.ok(contestService.updateContest(id, request, actor));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteContest(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser actor) {
        contestService.deleteContest(id, actor);
        return ResponseEntity.noContent().build();
    }
}