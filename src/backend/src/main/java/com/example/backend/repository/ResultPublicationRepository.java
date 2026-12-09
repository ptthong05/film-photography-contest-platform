package com.example.backend.repository;

import com.example.backend.entity.ResultPublication;
import com.example.backend.enums.PublicationStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ResultPublicationRepository extends JpaRepository<ResultPublication, String> {

    Optional<ResultPublication> findFirstByContestIdAndStatus(Long contestId, PublicationStatus status);

    boolean existsByContestIdAndStatus(Long contestId, PublicationStatus status);

    List<ResultPublication> findByStatus(PublicationStatus status);

    List<ResultPublication> findByContestIdOrderByPublishedAtDesc(Long contestId);

    /** Lần công bố tạo trước khi có cột active_contest_id */
    List<ResultPublication> findByStatusAndActiveContestIdIsNull(PublicationStatus status);
}
