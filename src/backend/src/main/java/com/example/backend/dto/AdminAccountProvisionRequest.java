package com.example.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record AdminAccountProvisionRequest(
        @NotBlank(message = "Tên không được để trống")
        @Size(max = 100, message = "Tên tối đa 100 ký tự")
        String name,

        @NotBlank(message = "Email không được để trống")
        @Email(message = "Email không đúng định dạng")
        @Size(max = 254, message = "Email tối đa 254 ký tự")
        String email,

        @Size(max = 20, message = "Số điện thoại tối đa 20 ký tự")
        String phone,

        @NotBlank(message = "Vai trò không được để trống")
        @Pattern(regexp = "ORGANIZER|JUDGE", message = "Chỉ được cấp tài khoản ORGANIZER hoặc JUDGE")
        String role,

        @NotBlank(message = "Mật khẩu tạm không được để trống")
        @Size(min = 8, max = 72, message = "Mật khẩu tạm phải từ 8 đến 72 ký tự")
        String temporaryPassword) {
}
