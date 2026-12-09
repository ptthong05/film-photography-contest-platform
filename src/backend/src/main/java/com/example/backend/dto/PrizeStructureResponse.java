package com.example.backend.dto;

import com.example.backend.entity.PrizeStructure;
import com.example.backend.enums.TieBreakRule;

/** configured = false khi cuộc thi đang dùng cơ cấu mặc định 1-1-1-3 */
public record PrizeStructureResponse(
        int first,
        int second,
        int third,
        int honorable,
        TieBreakRule tieBreak,
        boolean configured
) {
    public static PrizeStructureResponse from(PrizeStructure structure, boolean configured) {
        return new PrizeStructureResponse(
                structure.getFirstCount(),
                structure.getSecondCount(),
                structure.getThirdCount(),
                structure.getHonorableCount(),
                structure.getTieBreakRule(),
                configured);
    }
}
