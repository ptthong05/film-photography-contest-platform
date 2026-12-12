package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import com.example.backend.dto.ArticleRequest;
import com.example.backend.dto.ArticleResponse;
import com.example.backend.entity.Article;
import com.example.backend.entity.JudgeProfile;
import com.example.backend.entity.User;
import com.example.backend.enums.ArticleStatus;
import com.example.backend.enums.Role;
import com.example.backend.repository.ArticleRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.JudgeProfileRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.ArticleService;

@ExtendWith(MockitoExtension.class)
class ArticleServiceTest {

    @Mock ArticleRepository articleRepository;
    @Mock ContestRepository contestRepository;
    @Mock UserRepository userRepository;
    @Mock JudgeProfileRepository judgeProfileRepository;

    ArticleService service;
    AuthenticatedUser judge1;
    AuthenticatedUser judge2;

    @BeforeEach
    void setUp() {
        service = new ArticleService(articleRepository, contestRepository, userRepository, judgeProfileRepository);
        judge1 = new AuthenticatedUser("u-judge-01", "judge@gmail.com", Role.JUDGE);
        judge2 = new AuthenticatedUser("u-judge-02", "tranthibinh@filmcontest.vn", Role.JUDGE);
    }

    @Test
    void createPublishedArticleSetsTimestampAuthorAndMetadata() {
        User user = new User();
        user.setId("u-judge-01");
        user.setName("Ban Giám Khảo");
        JudgeProfile profile = new JudgeProfile();
        profile.setUserId("u-judge-01");
        profile.setAvatarUrl("https://example.com/avatar.jpg");

        when(userRepository.findById("u-judge-01")).thenReturn(Optional.of(user));
        when(judgeProfileRepository.findByUserId("u-judge-01")).thenReturn(Optional.of(profile));
        when(articleRepository.save(any(Article.class))).thenAnswer(invocation -> {
            Article saved = invocation.getArgument(0);
            saved.setId(10L);
            return saved;
        });

        ArticleRequest request = new ArticleRequest();
        request.setTitle("Kinh nghiệm đo sáng phim màu");
        request.setSummary("Tóm tắt ngắn");
        request.setContent("Nội dung chi tiết");
        request.setCategory("Kỹ thuật");
        request.setReadTime("6 phút đọc");
        request.setTags("Đo sáng, Film màu");
        request.setCoverImage("/api/articles/cover/sample.jpg");
        request.setStatus(ArticleStatus.PUBLISHED);

        ArticleResponse response = service.createArticle(request, judge1);

        assertThat(response.getId()).isEqualTo(10L);
        assertThat(response.getStatus()).isEqualTo(ArticleStatus.PUBLISHED);
        assertThat(response.getPublishedAt()).isNotNull();
        assertThat(response.getAuthorUserId()).isEqualTo("u-judge-01");
        assertThat(response.getAuthorName()).isEqualTo("Ban Giám Khảo");
        assertThat(response.getAuthorAvatar()).isEqualTo("https://example.com/avatar.jpg");
        assertThat(response.getCategory()).isEqualTo("Kỹ thuật");
        assertThat(response.getReadTime()).isEqualTo("6 phút đọc");
        assertThat(response.getTags()).isEqualTo("Đo sáng, Film màu");
    }

    @Test
    void getPublishedArticlesUsesNewestPublishedFirstOrder() {
        Article newestByJudge2 = new Article();
        newestByJudge2.setId(12L);
        newestByJudge2.setTitle("Bài mới của Giám khảo 2");
        newestByJudge2.setContent("Nội dung 2");
        newestByJudge2.setAuthorId(2L);
        newestByJudge2.setAuthorUserId("u-judge-02");
        newestByJudge2.setAuthorName("Trần Thị Bình");
        newestByJudge2.setStatus(ArticleStatus.PUBLISHED);
        newestByJudge2.setPublishedAt(LocalDateTime.of(2026, 12, 12, 18, 30));

        Article olderByJudge1 = new Article();
        olderByJudge1.setId(11L);
        olderByJudge1.setTitle("Bài trước của Giám khảo 1");
        olderByJudge1.setContent("Nội dung 1");
        olderByJudge1.setAuthorId(1L);
        olderByJudge1.setAuthorUserId("u-judge-01");
        olderByJudge1.setAuthorName("Ban Giám Khảo");
        olderByJudge1.setStatus(ArticleStatus.PUBLISHED);
        olderByJudge1.setPublishedAt(LocalDateTime.of(2026, 12, 12, 18, 10));

        when(articleRepository.findByStatusOrderByPublishedAtDescIdDesc(ArticleStatus.PUBLISHED))
                .thenReturn(List.of(newestByJudge2, olderByJudge1));

        List<ArticleResponse> result = service.getPublishedArticles(null);

        assertThat(result).extracting(ArticleResponse::getTitle)
                .containsExactly("Bài mới của Giám khảo 2", "Bài trước của Giám khảo 1");
        verify(articleRepository).findByStatusOrderByPublishedAtDescIdDesc(ArticleStatus.PUBLISHED);
    }

    @Test
    void anotherJudgeCannotUpdateOrDeleteArticle() {
        Article article = new Article();
        article.setId(15L);
        article.setTitle("Bài của GK 1");
        article.setContent("Nội dung");
        article.setAuthorId(1L);
        article.setAuthorUserId("u-judge-01");
        article.setStatus(ArticleStatus.PUBLISHED);

        when(articleRepository.findById(15L)).thenReturn(Optional.of(article));

        ArticleRequest request = new ArticleRequest();
        request.setTitle("Sửa trái phép");
        request.setContent("Nội dung mới");

        assertThatThrownBy(() -> service.updateArticle(15L, request, judge2))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.deleteArticle(15L, judge2))
                .isInstanceOf(AccessDeniedException.class);
    }
}
