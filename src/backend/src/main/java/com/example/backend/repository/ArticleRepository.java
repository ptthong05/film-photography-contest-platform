package com.example.backend.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.example.backend.entity.Article;
import com.example.backend.enums.ArticleStatus;

@Repository
public interface ArticleRepository extends JpaRepository<Article, Long> {
    @Override
    @EntityGraph(attributePaths = "contest")
    Optional<Article> findById(Long id);

    @EntityGraph(attributePaths = "contest")
    List<Article> findByStatusOrderByPublishedAtDescIdDesc(ArticleStatus status);

    @EntityGraph(attributePaths = "contest")
    List<Article> findByAuthorIdOrderByCreatedAtDescIdDesc(Long authorId);

    @EntityGraph(attributePaths = "contest")
    List<Article> findByAuthorUserIdOrderByPublishedAtDescCreatedAtDescIdDesc(String authorUserId);

    @EntityGraph(attributePaths = "contest")
    List<Article> findByContestIdAndStatusOrderByPublishedAtDescIdDesc(Long contestId, ArticleStatus status);
}