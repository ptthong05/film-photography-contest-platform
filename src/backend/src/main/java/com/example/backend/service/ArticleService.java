package com.example.backend.service;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.dto.ArticleRequest;
import com.example.backend.dto.ArticleResponse;
import com.example.backend.entity.Article;
import com.example.backend.entity.Contest;
import com.example.backend.entity.JudgeProfile;
import com.example.backend.entity.User;
import com.example.backend.enums.ArticleStatus;
import com.example.backend.enums.Role;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.ArticleRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.JudgeProfileRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.security.AuthenticatedUser;

@Service
public class ArticleService {

    private final ArticleRepository articleRepository;
    private final ContestRepository contestRepository;
    private final UserRepository userRepository;
    private final JudgeProfileRepository judgeProfileRepository;

    public ArticleService(
            ArticleRepository articleRepository,
            ContestRepository contestRepository,
            UserRepository userRepository,
            JudgeProfileRepository judgeProfileRepository) {
        this.articleRepository = articleRepository;
        this.contestRepository = contestRepository;
        this.userRepository = userRepository;
        this.judgeProfileRepository = judgeProfileRepository;
    }

    @Transactional(readOnly = true)
    public List<ArticleResponse> getPublishedArticles(Long contestId) {
        List<Article> articles = (contestId != null)
                ? articleRepository.findByContestIdAndStatusOrderByPublishedAtDescIdDesc(contestId, ArticleStatus.PUBLISHED)
                : articleRepository.findByStatusOrderByPublishedAtDescIdDesc(ArticleStatus.PUBLISHED);

        return articles.stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<ArticleResponse> getArticlesByAuthor(Long authorId) {
        return articleRepository.findByAuthorIdOrderByCreatedAtDescIdDesc(authorId)
                .stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<ArticleResponse> getMyArticles(AuthenticatedUser actor) {
        if (actor == null) {
            return List.of();
        }
        long legacyNumericId = stableNumericAuthorId(actor.id());
        Map<Long, Article> merged = new LinkedHashMap<>();
        for (Article item : articleRepository.findByAuthorUserIdOrderByPublishedAtDescCreatedAtDescIdDesc(actor.id())) {
            merged.putIfAbsent(item.getId(), item);
        }
        for (Article item : articleRepository.findByAuthorIdOrderByCreatedAtDescIdDesc(legacyNumericId)) {
            if (item.getAuthorUserId() == null || item.getAuthorUserId().equals(actor.id())) {
                merged.putIfAbsent(item.getId(), item);
            }
        }
        return merged.values().stream()
                .sorted(Comparator
                        .comparing((Article a) -> a.getPublishedAt() != null ? a.getPublishedAt() : a.getCreatedAt(),
                                Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Article::getId, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public ArticleResponse getArticleById(Long id) {
        Article article = articleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bài viết với id: " + id));
        return toResponse(article);
    }

    @Transactional
    public ArticleResponse createArticle(ArticleRequest request, AuthenticatedUser actor) {
        Article article = new Article();
        mapRequestToEntity(request, article, actor);

        ArticleStatus targetStatus = (request.getStatus() != null) ? request.getStatus() : ArticleStatus.DRAFT;
        article.setStatus(targetStatus);
        if (targetStatus == ArticleStatus.PUBLISHED) {
            article.setPublishedAt(LocalDateTime.now());
        }

        Article saved = articleRepository.save(article);
        return toResponse(saved);
    }

    @Transactional
    public ArticleResponse updateArticle(Long id, ArticleRequest request, AuthenticatedUser actor) {
        Article article = articleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bài viết với id: " + id));
        verifyOwnership(article, actor);

        ArticleStatus previousStatus = article.getStatus();
        mapRequestToEntity(request, article, actor);

        if (request.getStatus() != null) {
            article.setStatus(request.getStatus());
            if (previousStatus != ArticleStatus.PUBLISHED && request.getStatus() == ArticleStatus.PUBLISHED) {
                article.setPublishedAt(LocalDateTime.now());
            }
        }

        Article updated = articleRepository.save(article);
        return toResponse(updated);
    }

    @Transactional
    public ArticleResponse publishArticle(Long id, AuthenticatedUser actor) {
        Article article = articleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bài viết với id: " + id));
        verifyOwnership(article, actor);

        article.setStatus(ArticleStatus.PUBLISHED);
        article.setPublishedAt(LocalDateTime.now());

        Article published = articleRepository.save(article);
        return toResponse(published);
    }

    @Transactional
    public void deleteArticle(Long id, AuthenticatedUser actor) {
        Article article = articleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bài viết với id: " + id));
        verifyOwnership(article, actor);
        articleRepository.delete(article);
    }

    private void verifyOwnership(Article article, AuthenticatedUser actor) {
        if (actor == null || actor.role() == Role.ADMIN) {
            return;
        }
        String ownerUserId = article.getAuthorUserId();
        if (ownerUserId != null && !ownerUserId.isBlank()) {
            if (!ownerUserId.equals(actor.id())) {
                throw new AccessDeniedException("Bạn chỉ có thể thao tác trên bài viết do mình viết");
            }
            return;
        }
        if (!Objects.equals(article.getAuthorId(), stableNumericAuthorId(actor.id()))) {
            throw new AccessDeniedException("Bạn chỉ có thể thao tác trên bài viết do mình viết");
        }
    }

    private void mapRequestToEntity(ArticleRequest request, Article article, AuthenticatedUser actor) {
        article.setTitle(request.getTitle().trim());
        article.setSummary(trimToNull(request.getSummary()));
        article.setContent(request.getContent());
        article.setCoverImage(trimToNull(request.getCoverImage()));
        article.setCategory(trimToNull(request.getCategory()));
        article.setReadTime(trimToNull(request.getReadTime()));
        article.setTags(trimToNull(request.getTags()));

        if (actor != null) {
            article.setAuthorUserId(actor.id());
            article.setAuthorId(request.getAuthorId() != null ? request.getAuthorId() : stableNumericAuthorId(actor.id()));
            User user = userRepository.findById(actor.id()).orElse(null);
            JudgeProfile profile = judgeProfileRepository.findByUserId(actor.id()).orElse(null);
            String resolvedName = user != null && user.getName() != null && !user.getName().isBlank()
                    ? user.getName().trim()
                    : trimToNull(request.getAuthorName());
            String resolvedAvatar = profile != null && profile.getAvatarUrl() != null && !profile.getAvatarUrl().isBlank()
                    ? profile.getAvatarUrl().trim()
                    : trimToNull(request.getAuthorAvatar());
            if (resolvedName != null) {
                article.setAuthorName(resolvedName);
            }
            if (resolvedAvatar != null) {
                article.setAuthorAvatar(resolvedAvatar);
            }
        } else {
            article.setAuthorId(request.getAuthorId() != null ? request.getAuthorId() : 1L);
            if (trimToNull(request.getAuthorName()) != null) {
                article.setAuthorName(request.getAuthorName().trim());
            }
            if (trimToNull(request.getAuthorAvatar()) != null) {
                article.setAuthorAvatar(request.getAuthorAvatar().trim());
            }
        }

        if (request.getContestId() != null) {
            Contest contest = contestRepository.findById(request.getContestId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cuộc thi với id: " + request.getContestId()));
            article.setContest(contest);
        } else {
            article.setContest(null);
        }
    }

    private ArticleResponse toResponse(Article article) {
        ArticleResponse response = new ArticleResponse();
        response.setId(article.getId());
        response.setTitle(article.getTitle());
        response.setSummary(article.getSummary());
        response.setContent(article.getContent());
        response.setCoverImage(article.getCoverImage());
        response.setCategory(article.getCategory());
        response.setReadTime(article.getReadTime());
        response.setTags(article.getTags());
        response.setAuthorId(article.getAuthorId());
        response.setAuthorUserId(article.getAuthorUserId());
        response.setAuthorName(resolveAuthorName(article));
        response.setAuthorAvatar(resolveAuthorAvatar(article));
        if (article.getContest() != null) {
            response.setContestId(article.getContest().getId());
            response.setContestTitle(article.getContest().getTitle());
        }
        response.setStatus(article.getStatus());
        response.setPublishedAt(article.getPublishedAt());
        response.setCreatedAt(article.getCreatedAt());
        response.setUpdatedAt(article.getUpdatedAt());
        return response;
    }

    private String resolveAuthorName(Article article) {
        if (article.getAuthorName() != null && !article.getAuthorName().isBlank()) {
            return article.getAuthorName();
        }
        if (article.getAuthorUserId() != null && !article.getAuthorUserId().isBlank()) {
            User user = userRepository.findById(article.getAuthorUserId()).orElse(null);
            if (user != null && user.getName() != null && !user.getName().isBlank()) {
                return user.getName();
            }
        }
        if (Objects.equals(article.getAuthorId(), 1L)) {
            return "Ban Giám Khảo";
        }
        if (Objects.equals(article.getAuthorId(), 2L)) {
            return "Trần Thị Bình";
        }
        return "Hội đồng Giám khảo";
    }

    private String resolveAuthorAvatar(Article article) {
        if (article.getAuthorAvatar() != null && !article.getAuthorAvatar().isBlank()) {
            return article.getAuthorAvatar();
        }
        if (article.getAuthorUserId() != null && !article.getAuthorUserId().isBlank()) {
            return judgeProfileRepository.findByUserId(article.getAuthorUserId())
                    .map(JudgeProfile::getAvatarUrl)
                    .orElse(null);
        }
        return null;
    }

    private static String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    public static long stableNumericAuthorId(String userId) {
        if (userId == null || userId.isBlank()) {
            return 1L;
        }
        String raw = userId.trim();
        try {
            long parsed = Long.parseLong(raw);
            if (parsed > 0) {
                return parsed;
            }
        } catch (NumberFormatException ignored) {
            // Tiếp tục băm chuỗi ID không phải số
        }
        long hash = 0;
        for (int i = 0; i < raw.length(); i++) {
            hash = (hash * 31 + raw.charAt(i)) % 1_000_000_000L;
        }
        return Math.max(1L, Math.abs(hash));
    }
}