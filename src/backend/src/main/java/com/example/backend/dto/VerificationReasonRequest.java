package com.example.backend.dto;

import jakarta.validation.constraints.*;

public record VerificationReasonRequest(
        @NotBlank(message = "Không được bỏ trống")
                @Size(max = 1000, message = "Độ dài tối đa {max} ký tự")
                String reason) {}
