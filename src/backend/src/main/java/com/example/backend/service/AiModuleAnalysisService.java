package com.example.backend.service;

import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Async;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.ai.AiAnalysisRequestedEvent;
import com.example.backend.ai.AiModuleClient;
import com.example.backend.ai.AiModuleRequest;
import com.example.backend.ai.AiModuleResponse;
import com.example.backend.dto.AiAnalysisResultResponse;
import com.example.backend.entity.AiAnalysisResult;
import com.example.backend.entity.FilmMetadata;
import com.example.backend.entity.Submission;
import com.example.backend.enums.AiAnalysisStatus;
import com.example.backend.exception.ConflictException;
import com.example.backend.repository.AiAnalysisResultRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

@Service
public class AiModuleAnalysisService {

    private static final Logger log = LoggerFactory.getLogger(AiModuleAnalysisService.class);
    private static final int MAX_ATTEMPTS = 2;
    private static final long RETRY_DELAY_MILLIS = 250;

    private final AiAnalysisResultRepository analysisRepository;
    private final AiModuleClient aiModuleClient;
    private final ApplicationEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;

    public AiModuleAnalysisService(
            AiAnalysisResultRepository analysisRepository,
            AiModuleClient aiModuleClient,
            ApplicationEventPublisher eventPublisher,
            ObjectMapper objectMapper) {
        this.analysisRepository = analysisRepository;
        this.aiModuleClient = aiModuleClient;
        this.eventPublisher = eventPublisher;
        this.objectMapper = objectMapper;
    }

    public void enqueue(AiAnalysisResult analysis, Submission submission) {
        try {
            eventPublisher.publishEvent(new AiAnalysisRequestedEvent(
                    analysis.getId(), toRequest(submission)));
        } catch (TaskRejectedException ex) {
            analysis.setStatus(AiAnalysisStatus.ERROR);
            analysis.setErrorMessage("Hàng đợi AI đang quá tải; Organizer cần xác minh thủ công.");
            analysis.setCheckedAt(Instant.now());
            analysisRepository.save(analysis);
        }
    }

    @Transactional
    public AiAnalysisResultResponse retry(String submissionId, Submission submission) {
        AiAnalysisResult result = analysisRepository.findTopBySubmissionIdOrderByCheckedAtDesc(submissionId)
                .orElseGet(() -> createQueuedResult(submission));
        if (analysisRepository.existsById(result.getId())
                && (result.getStatus() == AiAnalysisStatus.QUEUED
                || result.getStatus() == AiAnalysisStatus.PROCESSING)) {
            throw new ConflictException("Phân tích AI đang được xử lý");
        }
        result.setStatus(AiAnalysisStatus.QUEUED);
        result.setErrorMessage(null);
        result.setCheckedAt(Instant.now());
        AiAnalysisResult saved = analysisRepository.save(result);
        enqueue(saved, submission);
        return AiAnalysisResultResponse.fromEntity(saved);
    }

    private static AiAnalysisResult createQueuedResult(Submission submission) {
        AiAnalysisResult result = new AiAnalysisResult();
        result.setSubmissionId(submission.getId());
        result.setContestId(submission.getContestId());
        result.setModelName("PERCEPTUAL_HASH_DCT");
        result.setModelVersion("1");
        result.setSuggestedTagsJson("[]");
        result.setStatus(AiAnalysisStatus.QUEUED);
        result.setCheckedAt(Instant.now());
        return result;
    }

    @Async("aiAnalysisExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void process(AiAnalysisRequestedEvent event) {
        AiAnalysisResult result = analysisRepository.findById(event.analysisResultId()).orElse(null);
        if (result == null || result.getStatus() != AiAnalysisStatus.QUEUED) {
            return;
        }
        result.setStatus(AiAnalysisStatus.PROCESSING);
        analysisRepository.save(result);

        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                AiModuleResponse response = aiModuleClient.analyze(event.request());
                applyResponse(result, response, event.request().submissionId());
                result.setStatus(AiAnalysisStatus.COMPLETED);
                result.setErrorMessage(null);
                result.setCheckedAt(Instant.now());
                analysisRepository.save(result);
                return;
            } catch (RuntimeException ex) {
                log.warn("AI analysis attempt {} failed for submission {}", attempt,
                        event.request().submissionId());
                if (attempt < MAX_ATTEMPTS && !pauseBeforeRetry()) {
                    break;
                }
            }
        }

        result.setStatus(AiAnalysisStatus.ERROR);
        result.setErrorMessage("AI module không phản hồi sau số lần thử cho phép; Organizer cần xác minh thủ công.");
        result.setCheckedAt(Instant.now());
        analysisRepository.save(result);
    }

    private void applyResponse(AiAnalysisResult result, AiModuleResponse response, String expectedSubmissionId) {
        if (!expectedSubmissionId.equals(response.submissionId())) {
            throw new IllegalStateException("AI module trả về kết quả cho submission khác");
        }
        AiModuleResponse.AiFlags flags = response.aiFlags();
        Double confidence = flags.aiConfidenceScore();
        if (confidence != null && (confidence < 0 || confidence > 1)) {
            throw new IllegalStateException("AI module trả về confidence score ngoài khoảng 0..1");
        }
        result.setAiModelName(nonBlankOr(response.modelName(), "AI_MODULE"));
        result.setAiModelVersion(nonBlankOr(response.modelVersion(), "unspecified"));
        result.setTagModelName(response.tagModelName());
        result.setTagModelVersion(response.tagModelVersion());
        result.setDuplicateFlag(mergePositiveFlag(result.getDuplicateFlag(), flags.isDuplicate()));
        result.setAiGeneratedFlag(flags.isAiGenerated());
        result.setAiDetectionScore(confidence);
        if (Boolean.TRUE.equals(flags.isDuplicate()) && flags.duplicateOf() != null
                && !flags.duplicateOf().isBlank()) {
            result.setMatchedSubmissionId(flags.duplicateOf());
        }
        List<String> tags = response.autoTags() == null ? List.of()
                : response.autoTags().stream()
                        .filter(tag -> tag != null && !tag.isBlank())
                        .map(String::trim)
                        .distinct()
                        .limit(20)
                        .toList();
        try {
            result.setSuggestedTagsJson(objectMapper.writeValueAsString(tags));
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Không lưu được tag do AI gợi ý", ex);
        }
    }

    private static boolean pauseBeforeRetry() {
        try {
            Thread.sleep(RETRY_DELAY_MILLIS);
            return true;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    private static String nonBlankOr(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value.trim();
    }

    private static Boolean mergePositiveFlag(Boolean localFlag, Boolean moduleFlag) {
        if (Boolean.TRUE.equals(localFlag) || Boolean.TRUE.equals(moduleFlag)) {
            return true;
        }
        if (localFlag == null && moduleFlag == null) {
            return null;
        }
        return false;
    }

    private static AiModuleRequest toRequest(Submission submission) {
        FilmMetadata metadata = submission.getMetadata();
        return new AiModuleRequest(
                submission.getId(),
                submission.getImageUrl(),
                metadata == null ? null : new AiModuleRequest.Metadata(metadata.getFilmStock(), metadata.getCamera()));
    }
}
