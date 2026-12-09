package com.example.backend.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

/**
 * POST /api/contests/{id}/rounds/{roundId}/advancement — chọn bài qua vòng trong số bài đủ điều kiện.
 * MANUAL: đúng các bài trong submissionIds; TOP_N: N bài điểm cao nhất (bằng điểm ở ngưỡng thì cùng qua);
 * MIN_SCORE: bài có điểm trung bình từ minScore trở lên. Bài đủ điều kiện còn lại bị ghi nhận dừng ở vòng này.
 * Vòng đang xét là vòng cuối: gửi newRoundDeadline để tạo vòng chấm kế tiếp cùng lúc.
 */
public record AdvancementRequest(
        /** null = vòng kế tiếp theo thứ tự */
        String toRoundId,
        @NotNull(message = "Vui lòng chọn cách xét qua vòng")
        Mode mode,
        List<String> submissionIds,
        @Min(value = 1, message = "Số bài qua vòng phải từ 1 trở lên")
        Integer topN,
        @DecimalMin(value = "0", message = "Điểm tối thiểu không được âm")
        @DecimalMax(value = "10", message = "Điểm tối thiểu không quá 10")
        Double minScore,
        @Size(max = 500, message = "Lý do tối đa 500 ký tự")
        String reason,
        /** Chỉ dùng khi vòng đang xét là vòng cuối: tên vòng chấm mới (bỏ trống = "Vòng chấm N") */
        @Size(max = 150, message = "Tên vòng tối đa 150 ký tự")
        String newRoundName,
        /** Chỉ dùng khi vòng đang xét là vòng cuối: hạn chấm của vòng mới, có thì hệ thống tạo vòng kế tiếp */
        LocalDate newRoundDeadline
) {
    public enum Mode { MANUAL, TOP_N, MIN_SCORE }
}
