package com.example.backend.repository;

import com.example.backend.entity.CriteriaTemplate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CriteriaTemplateRepository extends JpaRepository<CriteriaTemplate, String> {

    Optional<CriteriaTemplate> findFirstByDefaultTemplateTrue();

    boolean existsByNameIgnoreCase(String name);

    List<CriteriaTemplate> findAllByOrderByDefaultTemplateDescNameAsc();
}
