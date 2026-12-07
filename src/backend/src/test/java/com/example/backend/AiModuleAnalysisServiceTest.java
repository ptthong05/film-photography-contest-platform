package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.example.backend.ai.AiAnalysisRequestedEvent;
import com.example.backend.ai.AiModuleClient;
import com.example.backend.ai.AiModuleRequest;
import com.example.backend.ai.AiModuleResponse;
import com.example.backend.entity.AiAnalysisResult;
import com.example.backend.enums.AiAnalysisStatus;
import com.example.backend.repository.AiAnalysisResultRepository;
import com.example.backend.service.AiModuleAnalysisService;
import com.fasterxml.jackson.databind.ObjectMapper;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Arrays;
import java.util.Optional;

@ExtendWith(MockitoExtension.class)
class AiModuleAnalysisServiceTest {

    @Mock AiAnalysisResultRepository analyses;
    @Mock AiModuleClient aiModule;
    @Mock org.springframework.context.ApplicationEventPublisher events;
    AiModuleAnalysisService service;

    @BeforeEach
    void init() {
        service = new AiModuleAnalysisService(analyses, aiModule, events, new ObjectMapper());
        lenient().when(analyses.save(any(AiAnalysisResult.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void storesModelScoresAndCleanedTagsWhenAnalysisCompletes() {
        AiAnalysisResult result = queuedResult();
        AiModuleRequest request = request();
        when(analyses.findById(result.getId())).thenReturn(Optional.of(result));
        when(aiModule.analyze(request)).thenReturn(new AiModuleResponse(
                "submission-1",
                new AiModuleResponse.AiFlags(false, null, false, 0.2),
                Arrays.asList(" Street ", "", "Street", null),
                "detector",
                "v2",
                "clip",
                "v1"));

        service.process(new AiAnalysisRequestedEvent(result.getId(), request));

        assertThat(result.getStatus()).isEqualTo(AiAnalysisStatus.COMPLETED);
        assertThat(result.getAiModelName()).isEqualTo("detector");
        assertThat(result.getAiModelVersion()).isEqualTo("v2");
        assertThat(result.getTagModelName()).isEqualTo("clip");
        assertThat(result.getAiDetectionScore()).isEqualTo(0.2);
        assertThat(result.getSuggestedTagsJson()).isEqualTo("[\"Street\"]");
        assertThat(result.getCheckedAt()).isAfterOrEqualTo(Instant.EPOCH);
        verify(analyses, times(2)).save(result);
    }

    @Test
    void recordsErrorAfterTheBoundedRetryAttempts() {
        AiAnalysisResult result = queuedResult();
        AiModuleRequest request = request();
        when(analyses.findById(result.getId())).thenReturn(Optional.of(result));
        when(aiModule.analyze(request)).thenThrow(new IllegalStateException("AI module unavailable"));

        service.process(new AiAnalysisRequestedEvent(result.getId(), request));

        assertThat(result.getStatus()).isEqualTo(AiAnalysisStatus.ERROR);
        assertThat(result.getErrorMessage()).contains("Organizer cần xác minh thủ công");
        verify(aiModule, times(2)).analyze(request);
        verify(analyses, times(2)).save(result);
    }

    private static AiAnalysisResult queuedResult() {
        AiAnalysisResult result = new AiAnalysisResult();
        result.setSubmissionId("submission-1");
        result.setContestId("contest-1");
        result.setModelName("PERCEPTUAL_HASH_DCT");
        result.setModelVersion("1");
        result.setStatus(AiAnalysisStatus.QUEUED);
        result.setCheckedAt(Instant.now());
        return result;
    }

    private static AiModuleRequest request() {
        return new AiModuleRequest("submission-1", "https://example.test/image.jpg", null);
    }
}
