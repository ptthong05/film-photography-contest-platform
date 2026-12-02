package com.example.backend.service;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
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

/**
 * Bài viết của giám khảo, ban tổ chức và quản trị viên.
 * Tác giả là tài khoản đang đăng nhập; chỉ tác giả hoặc ADMIN được sửa, xoá, xuất bản.
 * Bài nháp chỉ tác giả (hoặc ADMIN) xem được, người khác nhận 404 như bài không tồn tại.
 */
@Service
public class ArticleService {

    private static final String TAG_SEPARATOR = ",";
    private static final Map<Role, String> ROLE_LABELS = Map.of(
            Role.JUDGE, "Hội đồng Giám khảo",
            Role.ORGANIZER, "Ban tổ chức",
            Role.ADMIN, "Quản trị viên",
            Role.PARTICIPANT, "Thí sinh");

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

    /** Đọc contest (lazy) khi map response nên cần session; dự án tắt open-in-view */
    @Transactional(readOnly = true)
    public List<ArticleResponse> getPublishedArticles(Long contestId) {
        List<Article> articles = (contestId != null)
                ? articleRepository.findByContestIdAndStatusOrderByPublishedAtDesc(contestId, ArticleStatus.PUBLISHED)
                : articleRepository.findByStatusOrderByPublishedAtDesc(ArticleStatus.PUBLISHED);
        return toResponses(articles);
    }

    /** Trang tác giả công khai: chỉ bài đã xuất bản */
    @Transactional(readOnly = true)
    public List<ArticleResponse> getPublishedByAuthor(String authorId) {
        return toResponses(articleRepository.findByAuthorIdOrderByCreatedAtDesc(authorId).stream()
                .filter(article -> article.getStatus() == ArticleStatus.PUBLISHED)
                .toList());
    }

    /** Mọi bài của người đang đăng nhập, kể cả nháp */
    @Transactional(readOnly = true)
    public List<ArticleResponse> getMyArticles(AuthenticatedUser actor) {
        return toResponses(articleRepository.findByAuthorIdOrderByCreatedAtDesc(actor.id()));
    }

    /** actor null = khách chưa đăng nhập */
    @Transactional(readOnly = true)
    public ArticleResponse getArticleById(Long id, AuthenticatedUser actor) {
        Article article = requireArticle(id);
        if (article.getStatus() != ArticleStatus.PUBLISHED && !canManage(article, actor)) {
            throw notFound(id);
        }
        return toResponses(List.of(article)).get(0);
    }

    @Transactional
    public ArticleResponse createArticle(ArticleRequest request, AuthenticatedUser actor) {
        Article article = new Article();
        article.setAuthorId(actor.id());
        mapRequestToEntity(request, article);

        ArticleStatus targetStatus = (request.getStatus() != null) ? request.getStatus() : ArticleStatus.DRAFT;
        article.setStatus(targetStatus);
        if (targetStatus == ArticleStatus.PUBLISHED) {
            article.setPublishedAt(LocalDateTime.now());
        }
        return toResponses(List.of(articleRepository.save(article))).get(0);
    }

    @Transactional
    public ArticleResponse updateArticle(Long id, ArticleRequest request, AuthenticatedUser actor) {
        Article article = requireManageable(id, actor);
        ArticleStatus previousStatus = article.getStatus();
        mapRequestToEntity(request, article);

        if (request.getStatus() != null) {
            article.setStatus(request.getStatus());
            if (previousStatus != ArticleStatus.PUBLISHED && request.getStatus() == ArticleStatus.PUBLISHED) {
                article.setPublishedAt(LocalDateTime.now());
            }
        }
        return toResponses(List.of(articleRepository.save(article))).get(0);
    }

    @Transactional
    public ArticleResponse publishArticle(Long id, AuthenticatedUser actor) {
        Article article = requireManageable(id, actor);
        article.setStatus(ArticleStatus.PUBLISHED);
        if (article.getPublishedAt() == null) {
            article.setPublishedAt(LocalDateTime.now());
        }
        return toResponses(List.of(articleRepository.save(article))).get(0);
    }

    @Transactional
    public void deleteArticle(Long id, AuthenticatedUser actor) {
        articleRepository.delete(requireManageable(id, actor));
    }

    private Article requireArticle(Long id) {
        return articleRepository.findById(id).orElseThrow(() -> notFound(id));
    }

    /** Bài nháp của người khác vẫn trả 404; bài đã xuất bản của người khác trả 403 */
    private Article requireManageable(Long id, AuthenticatedUser actor) {
        Article article = requireArticle(id);
        if (!canManage(article, actor)) {
            if (article.getStatus() != ArticleStatus.PUBLISHED) {
                throw notFound(id);
            }
            throw new AccessDeniedException("Bạn chỉ được chỉnh sửa bài viết của chính mình");
        }
        return article;
    }

    private static boolean canManage(Article article, AuthenticatedUser actor) {
        return actor != null && (actor.role() == Role.ADMIN || actor.id().equals(article.getAuthorId()));
    }

    private static ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException("Không tìm thấy bài viết với id: " + id);
    }

    private void mapRequestToEntity(ArticleRequest request, Article article) {
        article.setTitle(request.getTitle().trim());
        article.setSummary(trimToNull(request.getSummary()));
        article.setContent(request.getContent());
        article.setCoverImage(trimToNull(request.getCoverImage()));
        article.setCategory(trimToNull(request.getCategory()));
        article.setReadTime(trimToNull(request.getReadTime()));
        article.setTags(joinTags(request.getTags()));

        if (request.getContestId() != null) {
            Contest contest = contestRepository.findById(request.getContestId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cuộc thi với id: " + request.getContestId()));
            article.setContest(contest);
        } else {
            article.setContest(null);
        }
    }

    /** Bỏ dấu phẩy trong từng tag vì DB lưu các tag nối bằng dấu phẩy */
    private static String joinTags(List<String> tags) {
        if (tags == null) {
            return null;
        }
        Set<String> cleaned = new LinkedHashSet<>();
        for (String tag : tags) {
            if (tag != null) {
                String value = tag.replace(TAG_SEPARATOR, " ").replaceAll("\\s+", " ").trim();
                if (!value.isEmpty()) {
                    cleaned.add(value);
                }
            }
        }
        return cleaned.isEmpty() ? null : String.join(TAG_SEPARATOR, cleaned);
    }

    private static List<String> splitTags(String tags) {
        if (tags == null || tags.isBlank()) {
            return List.of();
        }
        return Arrays.stream(tags.split(TAG_SEPARATOR)).map(String::trim).filter(tag -> !tag.isEmpty()).toList();
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    /** Đọc tác giả và hồ sơ giám khảo theo lô để tránh truy vấn từng bài */
    private List<ArticleResponse> toResponses(List<Article> articles) {
        if (articles.isEmpty()) {
            return List.of();
        }
        Set<String> authorIds = articles.stream().map(Article::getAuthorId).collect(Collectors.toSet());
        Map<String, User> authors = userRepository.findAllById(authorIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        Map<String, JudgeProfile> profiles = loadProfiles(authorIds);
        return articles.stream()
                .map(article -> toResponse(article, authors.get(article.getAuthorId()), profiles.get(article.getAuthorId())))
                .toList();
    }

    private Map<String, JudgeProfile> loadProfiles(Collection<String> userIds) {
        return judgeProfileRepository.findByUserIdIn(userIds).stream()
                .collect(Collectors.toMap(JudgeProfile::getUserId, Function.identity()));
    }

    private static ArticleResponse toResponse(Article article, User author, JudgeProfile profile) {
        ArticleResponse response = new ArticleResponse();
        response.setId(article.getId());
        response.setTitle(article.getTitle());
        response.setSummary(article.getSummary());
        response.setContent(article.getContent());
        response.setCoverImage(article.getCoverImage());
        response.setAuthorId(article.getAuthorId());
        response.setAuthorName(author == null ? null : author.getName());
        response.setAuthorAvatar(profile == null || profile.getAvatarUrl() == null ? "" : profile.getAvatarUrl());
        response.setAuthorRole(author == null ? null : ROLE_LABELS.get(author.getRole()));
        response.setCategory(article.getCategory());
        response.setTags(splitTags(article.getTags()));
        response.setReadTime(article.getReadTime());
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
}
