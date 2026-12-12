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
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.example.backend.dto.ArticleRequest;
import com.example.backend.dto.ArticleResponse;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.ArticleService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/articles")
public class ArticleController {

    private static final Path COVER_DIR = Paths.get("uploads", "article-covers");
    private static final long MAX_COVER_BYTES = 5L * 1024L * 1024L;

    private final ArticleService articleService;

    public ArticleController(ArticleService articleService) {
        this.articleService = articleService;
    }

    @GetMapping
    public ResponseEntity<List<ArticleResponse>> getPublishedArticles(
            @RequestParam(required = false) Long contestId) {
        return ResponseEntity.ok(articleService.getPublishedArticles(contestId));
    }

    @GetMapping("/mine")
    @PreAuthorize("hasAnyRole('JUDGE', 'ADMIN')")
    public ResponseEntity<List<ArticleResponse>> getMyArticles(
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(articleService.getMyArticles(currentUser));
    }

    @GetMapping("/author/{authorId}")
    public ResponseEntity<List<ArticleResponse>> getArticlesByAuthor(@PathVariable Long authorId) {
        return ResponseEntity.ok(articleService.getArticlesByAuthor(authorId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ArticleResponse> getArticleById(@PathVariable Long id) {
        return ResponseEntity.ok(articleService.getArticleById(id));
    }

    @PostMapping(value = "/cover", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('JUDGE', 'ADMIN')")
    public ResponseEntity<Map<String, String>> uploadCover(@RequestParam("file") MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Vui lòng chọn tệp ảnh bìa bài viết");
        }
        if (file.getSize() > MAX_COVER_BYTES) {
            throw new BadRequestException("Ảnh bìa tối đa 5 MB");
        }
        String contentType = file.getContentType() == null ? "" : file.getContentType().toLowerCase(Locale.ROOT);
        String ext = switch (contentType) {
            case MediaType.IMAGE_PNG_VALUE -> ".png";
            case MediaType.IMAGE_JPEG_VALUE -> ".jpg";
            case "image/webp" -> ".webp";
            default -> throw new BadRequestException("Chỉ hỗ trợ ảnh PNG, JPG hoặc WebP");
        };
        String fileName = "article-cover-" + UUID.randomUUID() + ext;
        try {
            Files.createDirectories(COVER_DIR);
            Files.write(COVER_DIR.resolve(fileName), file.getBytes());
            return ResponseEntity.ok(Map.of("url", "/api/articles/cover/" + fileName));
        } catch (IOException ex) {
            throw new BadRequestException("Không lưu được ảnh bìa bài viết lên máy chủ");
        }
    }

    @GetMapping("/cover/{fileName}")
    public ResponseEntity<byte[]> readCover(@PathVariable String fileName) {
        if (fileName == null || !fileName.matches("[a-zA-Z0-9._-]+") || fileName.contains("..")) {
            throw new BadRequestException("Tên file ảnh không hợp lệ");
        }
        Path target = COVER_DIR.resolve(fileName);
        if (!Files.exists(target)) {
            throw new ResourceNotFoundException("Không tìm thấy ảnh bìa bài viết");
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
    @PreAuthorize("hasAnyRole('JUDGE', 'ADMIN')")
    public ResponseEntity<ArticleResponse> createArticle(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody ArticleRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(articleService.createArticle(request, currentUser));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('JUDGE', 'ADMIN')")
    public ResponseEntity<ArticleResponse> updateArticle(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long id,
            @Valid @RequestBody ArticleRequest request) {
        return ResponseEntity.ok(articleService.updateArticle(id, request, currentUser));
    }

    @PatchMapping("/{id}/publish")
    @PreAuthorize("hasAnyRole('JUDGE', 'ADMIN')")
    public ResponseEntity<ArticleResponse> publishArticle(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long id) {
        return ResponseEntity.ok(articleService.publishArticle(id, currentUser));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('JUDGE', 'ADMIN')")
    public ResponseEntity<Void> deleteArticle(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable Long id) {
        articleService.deleteArticle(id, currentUser);
        return ResponseEntity.noContent().build();
    }
}