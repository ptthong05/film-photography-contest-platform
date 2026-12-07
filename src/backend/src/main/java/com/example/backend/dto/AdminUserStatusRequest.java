package com.example.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record AdminUserStatusRequest(
        @NotBlank
        @Pattern(regexp = "ACTIVE|LOCKED", message = "Trạng thái chỉ được là ACTIVE hoặc LOCKED")
        String status) {
}
