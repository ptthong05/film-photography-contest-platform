package com.example.backend.dto;

import com.example.backend.enums.PublicationStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * PATCH /api/contests/{id}/results/status — hiện chỉ hỗ trợ chuyển sang REVOKED (thu hồi).
 * Công bố lại dùng POST /results để tính điểm và xếp hạng mới.
 */
public record ResultStatusRequest(
        @NotNull(message = "Thiếu trạng thái kết quả")
        PublicationStatus status,
        @NotBlank(message = "Vui lòng nhập lý do thu hồi")
        @Size(min = 5, max = 500, message = "Lý do thu hồi phải từ 5 đến 500 ký tự")
        String reason
) {
}
