package com.example.backend.controller;

import com.example.backend.entity.ActivityLog;
import com.example.backend.entity.SystemSetting;
import com.example.backend.repository.ActivityLogRepository;
import com.example.backend.repository.SystemSettingRepository;
import com.example.backend.security.AuthenticatedUser;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Lưu và đọc cấu hình hệ thống thật trong bảng system_settings (MySQL) để áp dụng đồng loạt
 * trên các giao diện Home, Admin, Ban tổ chức, Thí sinh và Giám khảo.
 */
@RestController
public class SystemConfigController {

    private static final String KEY_PLATFORM_NAME = "ui.platform-name";
    private static final String KEY_DESCRIPTION = "ui.description";
    private static final String KEY_SUPPORT_EMAIL = "ui.support-email";
    private static final String KEY_LOGO_DATA_URL = "ui.logo-data-url";
    private static final String KEY_LANGUAGE = "ui.language";
    private static final String KEY_TIMEZONE = "ui.timezone";
    private static final String KEY_DATE_FORMAT = "ui.date-format";
    private static final String KEY_PAGE_SIZE = "ui.page-size";
    private static final String KEY_REQUIRE_2FA = "security.require-two-factor";
    private static final String KEY_IDLE_MINUTES = "security.idle-minutes";
    private static final String KEY_MULTI_DEVICE = "security.allow-multiple-devices";
    private static final String KEY_NOTIFY_REG = "notify.user-registration";
    private static final String KEY_NOTIFY_PUBLISH = "notify.contest-published";
    private static final String KEY_NOTIFY_SECURITY = "notify.security-events";
    private static final String KEY_TERMS_JSON = "cms.terms-page";
    private static final String KEY_PRIVACY_JSON = "cms.privacy-page";
    private static final String KEY_CONTACT_JSON = "cms.contact-page";

    public record LegalSectionDto(
            String id,
            String title,
            String content
    ) {
    }

    public record TermsPageDto(
            String title,
            String lastUpdated,
            String version,
            String description,
            List<LegalSectionDto> sections
    ) {
    }

    public record PrivacyPageDto(
            String title,
            String lastUpdated,
            String version,
            String description,
            String dpoEmail,
            List<LegalSectionDto> sections
    ) {
    }

    public record ContactPageDto(
            String title,
            String subtitle,
            String hotlineTitle,
            String hotlineValue,
            String hotlineSubtext,
            String supportTitle,
            String supportEmail,
            String supportSubtext,
            String partnerTitle,
            String partnerEmail,
            String partnerSubtext,
            String officeTitle,
            String officeAddress,
            String officeSubtext,
            String workingHours,
            String hotlineNotice
    ) {
    }

    public record SystemConfigDto(
            @NotBlank(message = "Tên hệ thống không được để trống")
            @Size(max = 80)
            String platformName,
            @Size(max = 350)
            String description,
            @NotBlank(message = "Email liên hệ không được để trống")
            @Email(message = "Email liên hệ không hợp lệ")
            @Size(max = 150)
            String supportEmail,
            String logoDataUrl,
            @Size(max = 10)
            String language,
            @Size(max = 60)
            String timezone,
            @Size(max = 20)
            String dateFormat,
            @Min(5) @Max(100)
            int pageSize,
            boolean requireTwoFactor,
            @Min(5) @Max(240)
            int idleMinutes,
            boolean allowMultipleDevices,
            boolean notifyUserRegistration,
            boolean notifyContestPublished,
            boolean notifySecurityEvents,
            TermsPageDto termsPage,
            PrivacyPageDto privacyPage,
            ContactPageDto contactPage
    ) {
    }

    private final SystemSettingRepository settingRepository;
    private final ActivityLogRepository activityLogRepository;
    private ObjectMapper objectMapper = new ObjectMapper();
    private JdbcTemplate jdbcTemplate;

    public SystemConfigController(
            SystemSettingRepository settingRepository,
            ActivityLogRepository activityLogRepository) {
        this.settingRepository = settingRepository;
        this.activityLogRepository = activityLogRepository;
    }

    @Autowired(required = false)
    public void setJdbcTemplate(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Autowired(required = false)
    public void setObjectMapper(ObjectMapper objectMapper) {
        if (objectMapper != null) {
            this.objectMapper = objectMapper;
        }
    }

    /** Bảo đảm cột setting_value trên MySQL đủ lớn để lưu logoDataUrl và mô tả dài. */
    @PostConstruct
    void ensureValueColumnCapacity() {
        if (jdbcTemplate == null) {
            return;
        }
        try {
            jdbcTemplate.execute("ALTER TABLE system_settings MODIFY COLUMN setting_value LONGTEXT NOT NULL");
        } catch (Exception ignored) {
            // Bỏ qua trên H2 hoặc khi bảng chưa hỗ trợ cú pháp ALTER của MySQL.
        }
    }

    @GetMapping("/api/system-config")
    @Transactional(readOnly = true)
    public ResponseEntity<SystemConfigDto> getPublicConfig() {
        return ResponseEntity.ok(readCurrent());
    }

    @PutMapping("/api/admin/system-config")
    @Transactional
    public ResponseEntity<SystemConfigDto> updateConfig(
            @AuthenticationPrincipal AuthenticatedUser admin,
            @Valid @RequestBody SystemConfigDto request) {
        saveKey(KEY_PLATFORM_NAME, request.platformName().trim());
        saveKey(KEY_DESCRIPTION, request.description() == null ? "" : request.description().trim());
        saveKey(KEY_SUPPORT_EMAIL, request.supportEmail().trim());
        saveKey(KEY_LOGO_DATA_URL, request.logoDataUrl() == null ? "" : request.logoDataUrl().trim());
        saveKey(KEY_LANGUAGE, normalizeOrDefault(request.language(), "vi"));
        saveKey(KEY_TIMEZONE, normalizeOrDefault(request.timezone(), "Asia/Ho_Chi_Minh"));
        saveKey(KEY_DATE_FORMAT, normalizeOrDefault(request.dateFormat(), "DD/MM/YYYY"));
        saveKey(KEY_PAGE_SIZE, String.valueOf(request.pageSize()));
        saveKey(KEY_REQUIRE_2FA, String.valueOf(request.requireTwoFactor()));
        saveKey(KEY_IDLE_MINUTES, String.valueOf(request.idleMinutes()));
        saveKey(KEY_MULTI_DEVICE, String.valueOf(request.allowMultipleDevices()));
        saveKey(KEY_NOTIFY_REG, String.valueOf(request.notifyUserRegistration()));
        saveKey(KEY_NOTIFY_PUBLISH, String.valueOf(request.notifyContestPublished()));
        saveKey(KEY_NOTIFY_SECURITY, String.valueOf(request.notifySecurityEvents()));
        if (request.termsPage() != null) {
            saveJson(KEY_TERMS_JSON, request.termsPage());
        }
        if (request.privacyPage() != null) {
            saveJson(KEY_PRIVACY_JSON, request.privacyPage());
        }
        if (request.contactPage() != null) {
            saveJson(KEY_CONTACT_JSON, request.contactPage());
        }

        ActivityLog log = new ActivityLog();
        log.setActorId(admin == null ? "ADMIN" : admin.id());
        log.setActorRole("ADMIN");
        log.setAction("SYSTEM_SETTINGS_UPDATED");
        log.setTargetType("SYSTEM_SETTINGS");
        log.setTargetId(request.platformName().trim());
        log.setDetails("Cập nhật cấu hình hệ thống: " + request.platformName().trim());
        activityLogRepository.save(log);

        return ResponseEntity.ok(readCurrent());
    }

    private SystemConfigDto readCurrent() {
        return new SystemConfigDto(
                readString(KEY_PLATFORM_NAME, "FilmContest"),
                readString(KEY_DESCRIPTION, "Nền tảng tổ chức và quản lý cuộc thi nhiếp ảnh phim tích hợp AI"),
                readString(KEY_SUPPORT_EMAIL, "admin@filmcontest.vn"),
                readNullableString(KEY_LOGO_DATA_URL),
                readString(KEY_LANGUAGE, "vi"),
                readString(KEY_TIMEZONE, "Asia/Ho_Chi_Minh"),
                readString(KEY_DATE_FORMAT, "DD/MM/YYYY"),
                readInt(KEY_PAGE_SIZE, 20),
                readBool(KEY_REQUIRE_2FA, true),
                readInt(KEY_IDLE_MINUTES, 30),
                readBool(KEY_MULTI_DEVICE, false),
                readBool(KEY_NOTIFY_REG, true),
                readBool(KEY_NOTIFY_PUBLISH, true),
                readBool(KEY_NOTIFY_SECURITY, true),
                readJson(KEY_TERMS_JSON, TermsPageDto.class),
                readJson(KEY_PRIVACY_JSON, PrivacyPageDto.class),
                readJson(KEY_CONTACT_JSON, ContactPageDto.class));
    }

    private String readString(String key, String fallback) {
        return settingRepository.findById(key)
                .map(SystemSetting::getValue)
                .filter(v -> v != null && !v.isBlank())
                .orElse(fallback);
    }

    private String readNullableString(String key) {
        return settingRepository.findById(key)
                .map(SystemSetting::getValue)
                .filter(v -> v != null && !v.isBlank())
                .orElse(null);
    }

    private int readInt(String key, int fallback) {
        return settingRepository.findById(key)
                .map(SystemSetting::getValue)
                .map(value -> {
                    try {
                        return Integer.parseInt(value);
                    } catch (NumberFormatException ex) {
                        return fallback;
                    }
                })
                .orElse(fallback);
    }

    private boolean readBool(String key, boolean fallback) {
        return settingRepository.findById(key)
                .map(SystemSetting::getValue)
                .filter(v -> v != null && !v.isBlank())
                .map(Boolean::parseBoolean)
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

    private static String normalizeOrDefault(String value, String fallback) {
        return (value == null || value.isBlank()) ? fallback : value.trim();
    }

    private <T> T readJson(String key, Class<T> type) {
        String raw = readNullableString(key);
        if (raw == null) {
            return null;
        }
        try {
            return objectMapper.readValue(raw, type);
        } catch (Exception ignored) {
            return null;
        }
    }

    private void saveJson(String key, Object value) {
        try {
            saveKey(key, objectMapper.writeValueAsString(value));
        } catch (Exception ignored) {
            // Bỏ qua nếu tuần tự hoá thất bại
        }
    }
}
