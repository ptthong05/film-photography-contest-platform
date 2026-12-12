package com.example.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public record ResetPasswordRequest(
        @NotBlank(message = "Vui lòng nhập địa chỉ email")
        @Email(message = "Địa chỉ email không hợp lệ")
        String email,

        @NotBlank(message = "Vui lòng nhập mã xác nhận từ email")
        String code,

        @NotBlank(message = "Vui lòng nhập mật khẩu mới")
        String newPassword,

        @NotBlank(message = "Vui lòng nhập lại mật khẩu mới")
        String confirmPassword
) {
}
