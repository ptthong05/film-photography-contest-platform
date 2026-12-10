package com.example.backend.service;

import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.ai.AiModuleClient;
import com.example.backend.ai.AiModuleResponse;
import com.example.backend.controller.SubmissionPrecheckController.CheckItem;
import com.example.backend.entity.Contest;
import com.example.backend.entity.Submission;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.service.AiConfigService.AiConfigDto;

/**
 * Dịch vụ tổng hợp 4 lớp kiểm tra AI thực tế dùng chung cho Precheck (trước khi nộp)
 * và Submit (từ chối nếu vi phạm quy tắc AI, hoặc tự động duyệt khi hợp lệ).
 */
@Service
public class SubmissionAiVerificationService {

    public record VerificationOutcome(
            boolean flagged,
            boolean autoApproveWhenClean,
            boolean duplicateDetected,
            Double similarityScore,
            String matchedSubmissionId,
            String matchedSubmissionTitle,
            String matchedContestTitle,
            boolean aiGeneratedFlagged,
            Double aiDetectionScore,
            String aiModelName,
            String aiModelVersion,
            String tagModelName,
            String tagModelVersion,
            List<String> suggestedTags,
            List<String> flagReasons,
            List<CheckItem> checkItems) {
    }

    private final AiConfigService aiConfigService;
    private final PerceptualDuplicateService perceptualDuplicateService;
    private final ImageForensicsService imageForensicsService;
    private final MetadataConsistencyService metadataConsistencyService;
    private final AiModuleClient aiModuleClient;
    private final SubmissionRepository submissions;
    private final ContestRepository contests;

    public SubmissionAiVerificationService(
            AiConfigService aiConfigService,
            PerceptualDuplicateService perceptualDuplicateService,
            ImageForensicsService imageForensicsService,
            MetadataConsistencyService metadataConsistencyService,
            AiModuleClient aiModuleClient,
            SubmissionRepository submissions,
            ContestRepository contests) {
        this.aiConfigService = aiConfigService;
        this.perceptualDuplicateService = perceptualDuplicateService;
        this.imageForensicsService = imageForensicsService;
        this.metadataConsistencyService = metadataConsistencyService;
        this.aiModuleClient = aiModuleClient;
        this.submissions = submissions;
        this.contests = contests;
    }

    @Transactional(readOnly = true)
    public VerificationOutcome evaluate(
            String submissionId,
            String participantId,
            String frameId,
            String filmBrand,
            String filmStock,
            Integer iso,
            String camera,
            String filmFormat,
            String frameNumber,
            byte[] imageBytes,
            String filename) {
        AiConfigDto cfg = aiConfigService.getCurrent();
        List<String> flagReasons = new ArrayList<>();
        List<CheckItem> checks = new ArrayList<>();

        // 1. Perceptual Hash trùng lặp ảnh (theo ngưỡng cấu hình ở Admin)
        boolean dupFlag = false;
        Double simScore = null;
        String matchedId = null;
        String matchedTitle = null;
        String matchedContestTitle = null;
        if (cfg.duplicateDetection()) {
            var dup = perceptualDuplicateService.precheckAcrossContests(
                    imageBytes, submissions, cfg.duplicateRatio());
            simScore = dup.similarityScore();
            double pct = Math.round(dup.similarityScore() * 1000.0) / 10.0;
            if (dup.duplicateDetected() && dup.matchedSubmissionId() != null) {
                dupFlag = true;
                matchedId = dup.matchedSubmissionId();
                Submission matched = submissions.findById(matchedId).orElse(null);
                matchedTitle = matched != null ? matched.getTitle() : matchedId;
                Contest matchedContest = dup.matchedContestId() == null ? null : resolveContest(dup.matchedContestId());
                matchedContestTitle = matchedContest != null
                        ? matchedContest.getTitle()
                        : (dup.matchedContestId() != null ? "Cuộc thi #" + dup.matchedContestId() : "hệ thống");
                String reason = String.format("Trùng ảnh %.1f%% với bài \"%s\"", pct, matchedTitle);
                flagReasons.add(reason);
                checks.add(new CheckItem(
                        "AI Kiểm tra trùng lặp ảnh (Perceptual Hash)",
                        String.format(
                                "Phát hiện trùng lặp ảnh: độ tương đồng %.1f%% (ngưỡng %d%%) với tác phẩm \"%s\" ở \"%s\". Vui lòng chọn ảnh mới hợp lệ để kiểm tra lại.",
                                pct, cfg.duplicateSimilarity(), matchedTitle, matchedContestTitle),
                        "FAIL"));
            } else {
                checks.add(new CheckItem(
                        "AI Kiểm tra trùng lặp ảnh (Perceptual Hash)",
                        dup.similarityScore() > 0
                                ? String.format("Ảnh hợp lệ (tương đồng cao nhất: %.1f%% < ngưỡng %d%%).", pct, cfg.duplicateSimilarity())
                                : String.format("Ảnh hợp lệ, chưa ghi nhận trùng lặp (ngưỡng %d%%).", cfg.duplicateSimilarity()),
                        "PASS"));
            }
        }

        // 2. Quét EXIF máy ảnh số & phần mềm AI/chỉnh sửa
        if (cfg.exifDigitalCheck()) {
            var forensics = imageForensicsService.inspect(imageBytes);
            if (forensics.flagged()) {
                flagReasons.addAll(forensics.reasons());
                checks.add(new CheckItem(
                        "Quét EXIF & Dấu hiệu ảnh kỹ thuật số",
                        "Vi phạm quy tắc ảnh phim: " + String.join("; ", forensics.reasons()) + ". Vui lòng chọn ảnh scan phim hợp lệ.",
                        "FAIL"));
            } else {
                checks.add(new CheckItem(
                        "Quét EXIF & Dấu hiệu ảnh kỹ thuật số",
                        "Không phát hiện EXIF máy ảnh số hay phần mềm tạo ảnh AI trong tệp ảnh.",
                        "PASS"));
            }
        }

        // 3. Đối chiếu chéo 10 trường Metadata phim & Cuộn phim
        if (cfg.metadataConsistencyCheck()) {
            var metaCheck = metadataConsistencyService.verify(
                    participantId, frameId, filmBrand, filmStock, iso, camera, filmFormat, frameNumber);
            if (metaCheck.flagged()) {
                flagReasons.addAll(metaCheck.reasons());
                checks.add(new CheckItem(
                        "Đối chiếu hợp lý Metadata & Cuộn phim",
                        "Thông tin metadata chưa nhất quán: " + String.join("; ", metaCheck.reasons()) + ". Vui lòng kiểm tra lại thông số.",
                        "FAIL"));
            } else {
                checks.add(new CheckItem(
                        "Đối chiếu hợp lý Metadata & Cuộn phim",
                        "Thông số hãng phim, loại phim, ISO và frame nhất quán.",
                        "PASS"));
            }
        }

        // 4. Gọi AI Module (Deepfake ViT & CLIP Zero-shot Tagging) nếu đang kết nối
        boolean aiGeneratedFlagged = false;
        Double aiDetectionScore = null;
        String aiModelName = null;
        String aiModelVersion = null;
        String tagModelName = null;
        String tagModelVersion = null;
        List<String> suggestedTags = List.of();

        if (aiConfigService.isModuleConnectionEnabled()
                && aiModuleClient.isConfigured()
                && (cfg.generatedDetection() || cfg.keywordSuggestion())) {
            try {
                AiModuleResponse moduleRes = aiModuleClient.analyzeBytes(submissionId, imageBytes, filename);
                aiModelName = moduleRes.modelName();
                aiModelVersion = moduleRes.modelVersion();
                tagModelName = moduleRes.tagModelName();
                tagModelVersion = moduleRes.tagModelVersion();
                aiDetectionScore = moduleRes.aiFlags() != null ? moduleRes.aiFlags().aiConfidenceScore() : null;

                if (cfg.keywordSuggestion() && moduleRes.autoTags() != null) {
                    suggestedTags = moduleRes.autoTags().stream()
                            .filter(tag -> tag != null && !tag.isBlank())
                            .map(String::trim)
                            .distinct()
                            .limit(cfg.maximumTags())
                            .toList();
                }

                if (cfg.generatedDetection() && aiDetectionScore != null && aiDetectionScore >= cfg.generatedRatio()) {
                    aiGeneratedFlagged = true;
                    double aiPct = Math.round(aiDetectionScore * 1000.0) / 10.0;
                    String reason = String.format("Nghi ngờ ảnh tạo bởi AI (%.1f%% >= %d%%)", aiPct, cfg.generatedConfidence());
                    flagReasons.add(reason);
                    checks.add(new CheckItem(
                            "AI Deepfake ViT & Gợi ý thể loại CLIP",
                            "Phát hiện dấu hiệu ảnh tạo bởi AI: " + reason + ". Vui lòng tải lên ảnh chụp phim thật.",
                            "FAIL"));
                } else {
                    String scoreNote = aiDetectionScore != null
                            ? String.format("Điểm nghi ngờ AI: %.1f%% (< ngưỡng %d%%)", aiDetectionScore * 100.0, cfg.generatedConfidence())
                            : "AI Module đã phân tích";
                    String tagNote = suggestedTags.isEmpty() ? "" : (" · Gợi ý: " + String.join(", ", suggestedTags));
                    checks.add(new CheckItem(
                            "AI Deepfake ViT & Gợi ý thể loại CLIP",
                            scoreNote + tagNote,
                            "PASS"));
                }
            } catch (RuntimeException ex) {
                checks.add(new CheckItem(
                        "AI Deepfake ViT & Gợi ý thể loại CLIP",
                        "AI Module chưa phản hồi — đã hoàn tất kiểm tra pHash, EXIF và Metadata nội bộ.",
                        "PASS"));
            }
        }

        return new VerificationOutcome(
                !flagReasons.isEmpty(),
                cfg.autoApproveWhenClean(),
                dupFlag,
                simScore,
                matchedId,
                matchedTitle,
                matchedContestTitle,
                aiGeneratedFlagged,
                aiDetectionScore,
                aiModelName,
                aiModelVersion,
                tagModelName,
                tagModelVersion,
                suggestedTags,
                List.copyOf(flagReasons),
                List.copyOf(checks));
    }

    private Contest resolveContest(String contestId) {
        try {
            return contests.findById(Long.valueOf(contestId)).orElse(null);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }
}
