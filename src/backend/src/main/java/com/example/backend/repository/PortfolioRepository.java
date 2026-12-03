package com.example.backend.repository;

import com.example.backend.entity.Portfolio;
import com.example.backend.enums.PortfolioVisibility;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

import java.util.*;

public interface PortfolioRepository extends JpaRepository<Portfolio, String> {
    boolean existsByFramesId(String frameId);

    List<Portfolio> findByParticipantId(String id);

    boolean existsByVisibilityAndFramesId(PortfolioVisibility visibility, String frameId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Portfolio p where p.id=:id")
    Optional<Portfolio> lockById(@Param("id") String id);
}
