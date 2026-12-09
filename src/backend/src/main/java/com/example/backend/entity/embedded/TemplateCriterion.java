package com.example.backend.entity.embedded;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/** Một tiêu chí trong bộ tiêu chí mẫu */
@Embeddable
public record TemplateCriterion(
        @Column(nullable = false, length = 100)
        String name,
        @Column(length = 500)
        String description,
        @Column(nullable = false)
        double maxScore,
        @Column(nullable = false)
        double weight,
        @Column(nullable = false)
        int displayOrder
) {
}
