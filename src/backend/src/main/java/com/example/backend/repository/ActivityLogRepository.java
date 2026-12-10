package com.example.backend.repository;

import java.util.List;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import com.example.backend.entity.ActivityLog;

public interface ActivityLogRepository extends JpaRepository<ActivityLog, String> {
    Page<ActivityLog> findAllByOrderByCreatedAtDesc(Pageable pageable);
    List<ActivityLog> findTop50ByActionOrderByCreatedAtDesc(String action);
}
