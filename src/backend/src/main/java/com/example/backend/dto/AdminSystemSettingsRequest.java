package com.example.backend.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public record AdminSystemSettingsRequest(
        @Min(value = 1, message = "Dung lượng upload tối thiểu là 1 MB")
        @Max(value = 100, message = "Dung lượng upload tối đa là 100 MB")
        Integer maxUploadMegabytes,

        @Min(value = 1, message = "Giới hạn ảnh tối thiểu là 1 megapixel")
        @Max(value = 100, message = "Giới hạn ảnh tối đa là 100 megapixel")
        Integer maxImageMegapixels,

        @Min(value = 1, message = "Số bài tối đa phải ít nhất là 1")
        @Max(value = 50, message = "Số bài tối đa không được vượt quá 50")
        Integer maxSubmissionsPerParticipant) {
}
