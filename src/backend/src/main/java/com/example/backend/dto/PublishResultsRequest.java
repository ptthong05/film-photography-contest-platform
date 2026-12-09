package com.example.backend.dto;

import java.util.List;

import com.example.backend.enums.PrizeRank;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * Ban tổ chức công bố kết quả. Các bài đã có điểm đều được xếp hạng; giải thưởng:
 * - awards = null: hệ thống tự trao theo thứ hạng và cơ cấu giải của cuộc thi
 * - awards có phần tử: dùng đúng các giải được chọn, số bài mỗi hạng không vượt cơ cấu giải
 * - awards rỗng: công bố xếp hạng, không trao giải nào
 */
public record PublishResultsRequest(
        List<@Valid Award> awards
) {
    public record Award(
            @NotBlank(message = "Thiếu bài dự thi được trao giải")
            String submissionId,
            @NotNull(message = "Thiếu hạng giải")
            PrizeRank prizeRank
    ) {
    }
}

