package com.example.backend.dto;

import com.example.backend.enums.TieBreakRule;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

/** PUT /api/contests/{id}/prize-structure — số suất từng hạng giải */
public record PrizeStructureRequest(
        @Min(value = 0, message = "Số suất Giải Nhất không được âm")
        @Max(value = 5, message = "Giải Nhất tối đa 5 suất")
        int first,
        @Min(value = 0, message = "Số suất Giải Nhì không được âm")
        @Max(value = 5, message = "Giải Nhì tối đa 5 suất")
        int second,
        @Min(value = 0, message = "Số suất Giải Ba không được âm")
        @Max(value = 5, message = "Giải Ba tối đa 5 suất")
        int third,
        @Min(value = 0, message = "Số suất Giải Khuyến khích không được âm")
        @Max(value = 20, message = "Giải Khuyến khích tối đa 20 suất")
        int honorable,
        /** null = giữ quy tắc hiện tại (mặc định bài nộp sớm hơn xếp trên) */
        TieBreakRule tieBreak
) {
    @AssertTrue(message = "Cơ cấu giải phải có ít nhất một suất")
    public boolean isNotEmpty() {
        return first + second + third + honorable > 0;
    }
}
