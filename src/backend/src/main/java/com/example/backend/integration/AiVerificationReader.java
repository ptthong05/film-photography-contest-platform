package com.example.backend.integration;

/** TV5 cung cấp bean thật; thiếu bean hoặc lỗi provider được báo UNAVAILABLE, không bịa kết quả. */
public interface AiVerificationReader {
    enum State {
        NOT_REQUESTED,
        PENDING,
        SUCCEEDED,
        FAILED,
        TIMEOUT,
        UNAVAILABLE
    }

    record Snapshot(State state, Boolean duplicate, Boolean aiGenerated) {}

    /**
     * Đọc snapshot AI cho submissionId mà không sửa trạng thái bài; TV5 cung cấp implementation thật.
     * Thiếu provider hoặc lỗi được ManualVerification.ai biểu diễn UNAVAILABLE, không bịa kết quả.
     * Boolean null nghĩa là chưa có kết luận, khác false; quyết định duyệt vẫn thuộc người có quyền.
     */
    Snapshot read(String submissionId);
}
