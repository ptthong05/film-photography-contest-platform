package com.example.backend.repository;

import com.example.backend.entity.ContestResult;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface ContestResultRepository extends JpaRepository<ContestResult, String> {

    List<ContestResult> findByPublicationIdOrderByRankingAsc(String publicationId);

    List<ContestResult> findByPublicationIdIn(Collection<String> publicationIds);

    List<ContestResult> findByPublicationIdInAndPrizeRankIsNotNull(Collection<String> publicationIds);

    /** Dữ liệu cũ trước khi có bảng result_publications */
    List<ContestResult> findByPublicationIdIsNull();

    /** Cuộc thi đã có kết quả nào chưa (kể cả lần công bố đã thu hồi); DemoContestSeeder dùng để không seed lại */
    boolean existsByContestId(Long contestId);

    /**
     * Kết quả có giải còn hiệu lực cho Leaderboard: thuộc lần công bố đang PUBLISHED, hoặc là dữ liệu cũ chưa gắn
     * lần công bố. Kết quả của lần công bố đã thu hồi không được tính điểm.
     */
    @Query("""
            select r from ContestResult r
            where r.prizeRank is not null
              and (r.publicationId is null
                   or r.publicationId in (
                       select p.id from ResultPublication p
                       where p.status = com.example.backend.enums.PublicationStatus.PUBLISHED))
            """)
    List<ContestResult> findByPrizeRankIsNotNull();
}
