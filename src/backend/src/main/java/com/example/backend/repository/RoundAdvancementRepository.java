package com.example.backend.repository;

import com.example.backend.entity.RoundAdvancement;
import com.example.backend.enums.AdvancementDecision;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface RoundAdvancementRepository extends JpaRepository<RoundAdvancement, String> {

    List<RoundAdvancement> findByContestIdOrderByDecidedAtDesc(Long contestId);

    /** Quyết định hiện hành của các bài ở một vòng */
    List<RoundAdvancement> findByFromRoundIdAndCurrentKeyIsNotNull(Long fromRoundId);

    /** Bài được đưa vào vòng này theo quyết định hiện hành */
    List<RoundAdvancement> findByToRoundIdAndDecisionAndCurrentKeyIsNotNull(Long toRoundId, AdvancementDecision decision);

    List<RoundAdvancement> findByCurrentKeyIn(Collection<String> currentKeys);
}
