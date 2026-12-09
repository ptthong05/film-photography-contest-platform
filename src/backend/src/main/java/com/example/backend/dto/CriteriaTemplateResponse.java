package com.example.backend.dto;

import com.example.backend.entity.CriteriaTemplate;
import com.example.backend.entity.embedded.TemplateCriterion;

import java.time.Instant;
import java.util.List;

public record CriteriaTemplateResponse(
        String id,
        String name,
        String description,
        /** Bộ mặc định đặc thù ảnh phim: sửa được, không xóa được */
        boolean defaultTemplate,
        List<Item> criteria,
        Instant updatedAt
) {
    public record Item(String name, String description, double maxScore, double weight) {
    }

    public static CriteriaTemplateResponse from(CriteriaTemplate template) {
        return new CriteriaTemplateResponse(
                template.getId(),
                template.getName(),
                template.getDescription(),
                template.isDefaultTemplate(),
                template.getCriteria().stream()
                        .sorted(java.util.Comparator.comparingInt(TemplateCriterion::displayOrder))
                        .map(item -> new Item(item.name(), item.description(), item.maxScore(), item.weight()))
                        .toList(),
                template.getUpdatedAt());
    }
}
