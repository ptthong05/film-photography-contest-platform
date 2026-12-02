package com.example.backend.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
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

import com.example.backend.dto.ArticleRequest;
import com.example.backend.dto.ArticleResponse;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.ArticleService;

import jakarta.validation.Valid;

/**
 * GET đọc bài đã xuất bản không cần đăng nhập (SecurityConfig cho phép GET /api/articles/**).
 * Viết bài dành cho giám khảo, ban tổ chức và quản trị viên; quyền sửa/xoá từng bài kiểm tra trong ArticleService.
 */
@RestController
@RequestMapping("/api/articles")
public class ArticleController {

    private static final String WRITER_ROLES = "hasAnyRole('ADMIN', 'ORGANIZER', 'JUDGE')";

    private final ArticleService articleService;

    public ArticleController(ArticleService articleService) {
        this.articleService = articleService;
    }

    @GetMapping
    public ResponseEntity<List<ArticleResponse>> getPublishedArticles(
            @RequestParam(required = false) Long contestId) {
        return ResponseEntity.ok(articleService.getPublishedArticles(contestId));
    }

    /** Bài của người đang đăng nhập, gồm cả nháp. Khai báo trước /{id} để không bị hiểu là id. */
    @GetMapping("/mine")
    @PreAuthorize(WRITER_ROLES)
    public ResponseEntity<List<ArticleResponse>> getMyArticles(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(articleService.getMyArticles(currentUser));
    }

    @GetMapping("/author/{authorId}")
    public ResponseEntity<List<ArticleResponse>> getArticlesByAuthor(@PathVariable String authorId) {
        return ResponseEntity.ok(articleService.getPublishedByAuthor(authorId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ArticleResponse> getArticleById(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(articleService.getArticleById(id, currentUser));
    }

    @PostMapping
    @PreAuthorize(WRITER_ROLES)
    public ResponseEntity<ArticleResponse> createArticle(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody ArticleRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(articleService.createArticle(request, currentUser));
    }

    @PutMapping("/{id}")
    @PreAuthorize(WRITER_ROLES)
    public ResponseEntity<ArticleResponse> updateArticle(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @RequestBody ArticleRequest request) {
        return ResponseEntity.ok(articleService.updateArticle(id, request, currentUser));
    }

    @PatchMapping("/{id}/publish")
    @PreAuthorize(WRITER_ROLES)
    public ResponseEntity<ArticleResponse> publishArticle(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(articleService.publishArticle(id, currentUser));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize(WRITER_ROLES)
    public ResponseEntity<Void> deleteArticle(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        articleService.deleteArticle(id, currentUser);
        return ResponseEntity.noContent().build();
    }
}
