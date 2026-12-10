package com.example.backend.service;

import com.example.backend.entity.ActivityLog;
import com.example.backend.entity.SystemSetting;
import com.example.backend.repository.ActivityLogRepository;
import com.example.backend.repository.SystemSettingRepository;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Lưu và đọc cấu hình ngưỡng AI trong bảng system_settings (MySQL) để Backend áp dụng trực tiếp
 * khi thí sinh kiểm tra điều kiện và nộp bài dự thi.
 */
@Service
public class AiConfigService {

    private static final String KEY_DUPLICATE_ENABLED = "ai.duplicate-detection-enabled";
    private static final String KEY_DUPLICATE_PCT = "ai.duplicate-threshold-pct";
    private static final String KEY_GENERATED_ENABLED = "ai.generated-detection-enabled";
    private static final String KEY_GENERATED_PCT = "ai.generated-threshold-pct";
    private static final String KEY_EXIF_ENABLED = "ai.exif-check-enabled";
    private static final String KEY_METADATA_ENABLED = "ai.metadata-check-enabled";
    private static final String KEY_CLASSIFY_ENABLED = "ai.auto-classification-enabled";
    private static final String KEY_KEYWORD_ENABLED = "ai.keyword-suggestion-enabled";
    private static final String KEY_MAX_TAGS = "ai.max-tags";
    private static final String KEY_AUTO_APPROVE = "ai.auto-approve-when-clean";
    private static final String KEY_ANALYTICS = "ai.analytics-enabled";
    private static final String KEY_AUTO_REPORTS = "ai.automatic-reports-enabled";
    private static final String KEY_MODULE_CONNECTION_ENABLED = "ai.module-connection-enabled";

    public record AiConfigDto(
            boolean duplicateDetection,
            @Min(50) @Max(100) int duplicateSimilarity,
            boolean generatedDetection,
            @Min(50) @Max(100) int generatedConfidence,
            boolean exifDigitalCheck,
            boolean metadataConsistencyCheck,
            boolean automaticClassification,
            boolean keywordSuggestion,
            @Min(1) @Max(20) int maximumTags,
            boolean autoApproveWhenClean,
            boolean analytics,
            boolean automaticReports
    ) {
        public double duplicateRatio() {
            return Math.max(0.50, Math.min(1.0, duplicateSimilarity / 100.0));
        }

        public double generatedRatio() {
            return Math.max(0.50, Math.min(1.0, generatedConfidence / 100.0));
        }
    }

    private final SystemSettingRepository settingRepository;
    private final ActivityLogRepository activityLogRepository;

    public AiConfigService(
            SystemSettingRepository settingRepository,
            ActivityLogRepository activityLogRepository) {
        this.settingRepository = settingRepository;
        this.activityLogRepository = activityLogRepository;
    }

    @Transactional(readOnly = true)
    public AiConfigDto getCurrent() {
        return new AiConfigDto(
                readBool(KEY_DUPLICATE_ENABLED, true),
                clamp(readInt(KEY_DUPLICATE_PCT, 90), 50, 100),
                readBool(KEY_GENERATED_ENABLED, true),
                clamp(readInt(KEY_GENERATED_PCT, 70), 50, 100),
                readBool(KEY_EXIF_ENABLED, true),
                readBool(KEY_METADATA_ENABLED, true),
                readBool(KEY_CLASSIFY_ENABLED, true),
                readBool(KEY_KEYWORD_ENABLED, true),
                clamp(readInt(KEY_MAX_TAGS, 5), 1, 20),
                readBool(KEY_AUTO_APPROVE, true),
                readBool(KEY_ANALYTICS, true),
                readBool(KEY_AUTO_REPORTS, true));
    }

    @Transactional
    public AiConfigDto update(AiConfigDto request, String adminId) {
        saveKey(KEY_DUPLICATE_ENABLED, String.valueOf(request.duplicateDetection()));
        saveKey(KEY_DUPLICATE_PCT, String.valueOf(clamp(request.duplicateSimilarity(), 50, 100)));
        saveKey(KEY_GENERATED_ENABLED, String.valueOf(request.generatedDetection()));
        saveKey(KEY_GENERATED_PCT, String.valueOf(clamp(request.generatedConfidence(), 50, 100)));
        saveKey(KEY_EXIF_ENABLED, String.valueOf(request.exifDigitalCheck()));
        saveKey(KEY_METADATA_ENABLED, String.valueOf(request.metadataConsistencyCheck()));
        saveKey(KEY_CLASSIFY_ENABLED, String.valueOf(request.automaticClassification()));
        saveKey(KEY_KEYWORD_ENABLED, String.valueOf(request.keywordSuggestion()));
        saveKey(KEY_MAX_TAGS, String.valueOf(clamp(request.maximumTags(), 1, 20)));
        saveKey(KEY_AUTO_APPROVE, String.valueOf(request.autoApproveWhenClean()));
        saveKey(KEY_ANALYTICS, String.valueOf(request.analytics()));
        saveKey(KEY_AUTO_REPORTS, String.valueOf(request.automaticReports()));

        ActivityLog log = new ActivityLog();
        log.setActorId(adminId == null ? "ADMIN" : adminId);
        log.setActorRole("ADMIN");
        log.setAction("AI_CONFIG_UPDATED");
        log.setTargetType("AI_SETTINGS");
        log.setTargetId("AI_CONFIG");
        log.setDetails(String.format(
                "Cập nhật cấu hình AI (trùng lặp %d%%, ảnh AI %d%%, tự duyệt=%s)",
                request.duplicateSimilarity(),
                request.generatedConfidence(),
                request.autoApproveWhenClean()));
        activityLogRepository.save(log);

        return getCurrent();
    }

    @Transactional(readOnly = true)
    public boolean isModuleConnectionEnabled() {
        return readBool(KEY_MODULE_CONNECTION_ENABLED, true);
    }

    @Transactional
    public void setModuleConnectionEnabled(boolean enabled, String adminId) {
        saveKey(KEY_MODULE_CONNECTION_ENABLED, String.valueOf(enabled));
        ActivityLog log = new ActivityLog();
        log.setActorId(adminId == null ? "ADMIN" : adminId);
        log.setActorRole("ADMIN");
        log.setAction(enabled ? "AI_MODULE_CONNECTED" : "AI_MODULE_DISCONNECTED");
        log.setTargetType("AI_SETTINGS");
        log.setTargetId("AI_MODULE");
        log.setDetails(enabled
                ? "Kết nối lại AI Module nâng cao (Deepfake ViT & CLIP)"
                : "Ngắt kết nối AI Module nâng cao (Deepfake ViT & CLIP)");
        activityLogRepository.save(log);
    }

    private boolean readBool(String key, boolean fallback) {
        return settingRepository.findById(key)
                .map(SystemSetting::getValue)
                .map(Boolean::parseBoolean)
                .orElse(fallback);
    }

    private int readInt(String key, int fallback) {
        return settingRepository.findById(key)
                .map(SystemSetting::getValue)
                .map(value -> {
                    try {
                        return Integer.parseInt(value.trim());
                    } catch (NumberFormatException ex) {
                        return fallback;
                    }
                })
                .orElse(fallback);
    }

    private void saveKey(String key, String value) {
        SystemSetting setting = settingRepository.findById(key).orElseGet(() -> {
            SystemSetting created = new SystemSetting();
            created.setKey(key);
            return created;
        });
        setting.setValue(value);
        settingRepository.save(setting);
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }
}
