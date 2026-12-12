package com.example.backend.repository;

import com.example.backend.entity.EventRegistration;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface EventRegistrationRepository extends JpaRepository<EventRegistration, Long> {
    boolean existsByEventIdAndEmailIgnoreCase(Long eventId, String email);

    boolean existsByEventIdAndPhone(Long eventId, String phone);

    List<EventRegistration> findByEventIdOrderByRegisteredAtDesc(Long eventId);

    void deleteByEventId(Long eventId);
}
