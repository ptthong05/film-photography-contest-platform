package com.example.backend.repository;

import com.example.backend.entity.VerificationEvent;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface VerificationEventRepository extends JpaRepository<VerificationEvent, String> {
    List<VerificationEvent> findBySubmissionIdOrderByCreatedAtAscIdAsc(String submissionId);

    boolean existsBySubmissionId(String submissionId);
}
