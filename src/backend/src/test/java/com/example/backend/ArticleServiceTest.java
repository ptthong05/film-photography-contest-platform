package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.backend.dto.ArticleRequest;
import com.example.backend.dto.ArticleResponse;
import com.example.backend.entity.Article;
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
import com.example.backend.service.ArticleService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

@ExtendWith(MockitoExtension.class)
class ArticleServiceTest {

    static final AuthenticatedUser AUTHOR = new AuthenticatedUser("judge-1", "a@gmail.com", Role.JUDGE);
    static final AuthenticatedUser OTHER_JUDGE = new AuthenticatedUser("judge-2", "b@gmail.com", Role.JUDGE);
    static final AuthenticatedUser ADMIN = new AuthenticatedUser("admin-1", "admin@gmail.com", Role.ADMIN);

    @Mock ArticleRepository articles;
    @Mock ContestRepository contests;
    @Mock UserRepository users;
    @Mock JudgeProfileRepository profiles;
    ArticleService service;

    @BeforeEach
    void init() {
        service = new ArticleService(articles, contests, users, profiles);
        User judge = new User();
        judge.setId("judge-1");
        judge.setName("Trần Thị Bình");
        judge.setRole(Role.JUDGE);
        JudgeProfile profile = new JudgeProfile();
        profile.setUserId("judge-1");
        profile.setAvatarUrl("data:image/png;base64,AAAA");
        lenient().when(users.findAllById(anyIterable())).thenReturn(List.of(judge));
        lenient().when(profiles.findByUserIdIn(anyCollection())).thenReturn(List.of(profile));
        lenient().when(articles.save(any(Article.class))).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void createUsesLoggedInUserAsAuthorAndCleansTags() {
        ArgumentCaptor<Article> saved = ArgumentCaptor.forClass(Article.class);
        when(articles.save(saved.capture())).thenAnswer(call -> call.getArgument(0));

        ArticleResponse response = service.createArticle(
                request(ArticleStatus.PUBLISHED, " Phim, 35mm ", "", "Phim, 35mm", "Grain"), AUTHOR);

        assertThat(saved.getValue().getAuthorId()).isEqualTo("judge-1");
        assertThat(saved.getValue().getTags()).isEqualTo("Phim 35mm,Grain");
        assertThat(saved.getValue().getPublishedAt()).isNotNull();
        assertThat(response.getAuthorName()).isEqualTo("Trần Thị Bình");
        assertThat(response.getAuthorRole()).isEqualTo("Hội đồng Giám khảo");
        assertThat(response.getAuthorAvatar()).startsWith("data:image/png");
        assertThat(response.getTags()).containsExactly("Phim 35mm", "Grain");
    }

    @Test
    void otherJudgeCannotEditPublishedArticle() {
        when(articles.findById(1L)).thenReturn(Optional.of(article(ArticleStatus.PUBLISHED)));

        assertThatThrownBy(() -> service.updateArticle(1L, request(null), OTHER_JUDGE))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.deleteArticle(1L, OTHER_JUDGE))
                .isInstanceOf(AccessDeniedException.class);
        verify(articles, never()).delete(any(Article.class));
    }

    @Test
    void draftOfAnotherUserLooksLikeItDoesNotExist() {
        when(articles.findById(1L)).thenReturn(Optional.of(article(ArticleStatus.DRAFT)));

        assertThatThrownBy(() -> service.getArticleById(1L, null)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.getArticleById(1L, OTHER_JUDGE)).isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.publishArticle(1L, OTHER_JUDGE)).isInstanceOf(ResourceNotFoundException.class);
        assertThat(service.getArticleById(1L, AUTHOR).getStatus()).isEqualTo(ArticleStatus.DRAFT);
    }

    @Test
    void adminCanDeleteAnyArticle() {
        Article article = article(ArticleStatus.PUBLISHED);
        when(articles.findById(1L)).thenReturn(Optional.of(article));

        service.deleteArticle(1L, ADMIN);

        verify(articles).delete(article);
    }

    @Test
    void publicAuthorPageHidesDrafts() {
        when(articles.findByAuthorIdOrderByCreatedAtDesc("judge-1"))
                .thenReturn(List.of(article(ArticleStatus.DRAFT), article(ArticleStatus.PUBLISHED)));

        assertThat(service.getPublishedByAuthor("judge-1"))
                .extracting(ArticleResponse::getStatus)
                .containsExactly(ArticleStatus.PUBLISHED);
    }

    private static Article article(ArticleStatus status) {
        Article article = new Article();
        article.setId(1L);
        article.setTitle("Golden hour");
        article.setContent("Nội dung");
        article.setAuthorId("judge-1");
        article.setStatus(status);
        return article;
    }

    private static ArticleRequest request(ArticleStatus status, String... tags) {
        ArticleRequest request = new ArticleRequest();
        request.setTitle(" Golden hour ");
        request.setContent("Nội dung");
        request.setStatus(status);
        request.setTags(Arrays.asList(tags));
        return request;
    }
}
