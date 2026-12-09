package com.example.backend.dto;

import java.util.List;

/**
 * Dữ liệu để ban tổ chức phân công một cuộc thi: vòng chấm, tiêu chí và các bài đã duyệt.
 * categories và currentRoundSubmissionIds tính theo vòng hiện tại (vòng có thứ tự lớn nhất): từ vòng hai chỉ gồm
 * các bài đã được chuyển vào vòng đó.
 */
public record AssignmentSetupResponse(
        String contestId,
        String contestTitle,
        List<JudgingRoundResponse> rounds,
        List<JudgingCriterionResponse> criteria,
        List<SubmissionSummaryResponse> submissions,
        /** Hạng mục của các bài hợp lệ ở vòng hiện tại và số bài mỗi hạng mục, để phân công theo hạng mục */
        List<CategoryCount> categories,
        /** Bài phân công được ở vòng hiện tại */
        List<String> currentRoundSubmissionIds
) {
    public record CategoryCount(String name, int submissionCount) {
    }
}
