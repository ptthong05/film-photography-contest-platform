package com.example.backend.repository;

import com.example.backend.entity.Frame;

import org.springframework.data.jpa.repository.*;

import java.util.*;

public interface FrameRepository extends JpaRepository<Frame, String> {
    @Query("select (count(p)>0) from Portfolio p join p.frames f where f.id=:id")
    boolean isInPortfolio(@org.springframework.data.repository.query.Param("id") String id);

    List<Frame> findByFilmRollIdOrderByFrameNumberAsc(String rollId);

    boolean existsByFilmRollIdAndFrameNumber(String rollId, int number);

    boolean existsByFilmRollIdAndFrameNumberGreaterThan(String rollId, int number);

    boolean existsByFilmRollId(String rollId);
}
