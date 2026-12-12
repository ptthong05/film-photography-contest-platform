package com.example.backend.repository;

import com.example.backend.entity.ContestEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ContestEventRepository extends JpaRepository<ContestEvent, Long> {
    List<ContestEvent> findAllByOrderByIdDesc();
}
