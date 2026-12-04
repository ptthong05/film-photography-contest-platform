package com.example.backend.ai;

import java.util.List;

public record AiModuleResponse(
        String submissionId,
        AiFlags aiFlags,
        List<String> autoTags,
        String modelName,
        String modelVersion,
        String tagModelName,
        String tagModelVersion) {

    public record AiFlags(
            Boolean isDuplicate,
            String duplicateOf,
            Boolean isAiGenerated,
            Double aiConfidenceScore) {
    }
}
