package com.example.backend.repository;

import com.example.backend.entity.EvaluationAudit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface EvaluationAuditRepository extends JpaRepository<EvaluationAudit, String> {

    List<EvaluationAudit> findByContestIdOrderByCreatedAtDesc(Long contestId);

    List<EvaluationAudit> findByEvaluationIdOrderByCreatedAtAsc(String evaluationId);
}
