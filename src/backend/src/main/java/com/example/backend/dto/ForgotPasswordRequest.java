package com.example.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public record ForgotPasswordRequest(
        @NotBlank(message = "Vui lòng nhập địa chỉ email")
        @Email(message = "Địa chỉ email không hợp lệ")
        String email,
        String origin
) {
}
