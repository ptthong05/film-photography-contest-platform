package com.example.backend.enums;

/** Cách xếp các bài bằng điểm trung bình (task xếp hạng và đồng điểm) */
public enum TieBreakRule {
    /** Bài nộp sớm hơn xếp trên (mặc định) */
    SUBMITTED_EARLIER,
    /** So điểm trung bình ở tiêu chí có trọng số cao nhất, vẫn bằng thì bài nộp sớm hơn xếp trên */
    TOP_CRITERION,
    /** Đồng hạng: các bài bằng điểm cùng thứ hạng (1, 1, 3) và cùng nhận giải khi tự trao */
    SHARED_RANK
}
