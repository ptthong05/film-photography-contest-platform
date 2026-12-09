package com.example.backend.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

/**
 * roundId bỏ trống = vòng có roundOrder lớn nhất của cuộc thi.
 * deadline (tuỳ chọn) = hạn chấm: tạo vòng chấm đầu tiên nếu cuộc thi chưa có vòng, hoặc dời ngày kết thúc của vòng.
 * category (tuỳ chọn): phân công mọi bài hợp lệ của hạng mục đó ở vòng; đi kèm submissionIds thì các bài phải thuộc hạng mục.
 */
public record AssignmentRequest(
        @NotBlank(message = "Vui lòng chọn cuộc thi")
        String contestId,
        String roundId,
        @NotBlank(message = "Vui lòng chọn giám khảo")
        String judgeId,
        List<String> submissionIds,
        @Size(max = 100, message = "Tên hạng mục tối đa 100 ký tự")
        String category,
        LocalDate deadline
) {
    @AssertTrue(message = "Vui lòng chọn bài dự thi hoặc hạng mục cần phân công")
    public boolean isTargetChosen() {
        return (submissionIds != null && !submissionIds.isEmpty()) || (category != null && !category.isBlank());
    }

    public List<String> submissionIdsOrEmpty() {
        return submissionIds == null ? List.of() : submissionIds;
    }
}
