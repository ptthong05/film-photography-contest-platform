package com.example.backend.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

/** POST/PUT /api/criteria-templates — giới hạn từng tiêu chí giống bộ tiêu chí của cuộc thi */
public record CriteriaTemplateRequest(
        @NotBlank(message = "Vui lòng nhập tên bộ tiêu chí")
        @Size(max = 120, message = "Tên bộ tiêu chí tối đa 120 ký tự")
        String name,
        @Size(max = 500, message = "Mô tả tối đa 500 ký tự")
        String description,
        @NotEmpty(message = "Bộ tiêu chí cần ít nhất 1 tiêu chí")
        @Size(max = 10, message = "Bộ tiêu chí tối đa 10 tiêu chí")
        List<@Valid JudgingCriterionRequest> criteria
) {
}
