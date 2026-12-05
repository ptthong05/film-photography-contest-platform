package com.example.backend.dto;

import com.example.backend.enums.PortfolioVisibility;

import jakarta.validation.constraints.*;

public record PortfolioRequest(
        @NotBlank(message = "Không được bỏ trống")
                @Size(max = 120, message = "Độ dài tối đa {max} ký tự")
                String title,
        @Size(max = 2000, message = "Độ dài tối đa {max} ký tự") String description,
        @NotNull(message = "Không được thiếu giá trị") PortfolioVisibility visibility) {}
