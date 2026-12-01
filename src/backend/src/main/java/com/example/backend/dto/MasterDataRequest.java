package com.example.backend.dto;

import com.example.backend.enums.MasterDataType;

import jakarta.validation.constraints.*;

public record MasterDataRequest(
        @NotNull(message = "Không được thiếu giá trị") MasterDataType type,
        @NotBlank(message = "Không được bỏ trống")
                @Size(max = 120, message = "Độ dài tối đa {max} ký tự")
                String name,
        @Size(max = 36, message = "Độ dài tối đa {max} ký tự") String brandId,
        @NotNull(message = "Không được thiếu giá trị") Boolean active) {}
