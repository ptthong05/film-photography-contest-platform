package com.example.backend.repository;

import com.example.backend.entity.PrizeStructure;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface PrizeStructureRepository extends JpaRepository<PrizeStructure, String> {

    Optional<PrizeStructure> findByContestId(Long contestId);
}
