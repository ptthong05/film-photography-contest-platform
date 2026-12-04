package com.example.backend.service;

import java.util.ArrayList;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.dto.AdminSystemSettingsRequest;
import com.example.backend.dto.AdminSystemSettingsResponse;
import com.example.backend.entity.ActivityLog;
import com.example.backend.entity.SystemSetting;
import com.example.backend.entity.User;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.ActivityLogRepository;
import com.example.backend.repository.SystemSettingRepository;
import com.example.backend.repository.UserRepository;

@Service
public class AdminSystemSettingsService {

    private static final String MAX_UPLOAD_BYTES = "upload.max-bytes";
    private static final String MAX_IMAGE_PIXELS = "upload.max-pixels";
    private static final String MAX_SUBMISSIONS = "contest.max-submissions-per-participant";

    private final SystemSettingRepository settingRepository;
    private final ActivityLogRepository activityLogRepository;
    private final UserRepository userRepository;
    private final long defaultMaxUploadBytes;
    private final long defaultMaxImagePixels;

    public AdminSystemSettingsService(
            SystemSettingRepository settingRepository,
            ActivityLogRepository activityLogRepository,
            UserRepository userRepository,
            @Value("${tv3.upload.max-bytes:20971520}") long defaultMaxUploadBytes,
            @Value("${tv3.upload.max-pixels:60000000}") long defaultMaxImagePixels) {
        this.settingRepository = settingRepository;
        this.activityLogRepository = activityLogRepository;
        this.userRepository = userRepository;
        this.defaultMaxUploadBytes = defaultMaxUploadBytes;
        this.defaultMaxImagePixels = defaultMaxImagePixels;
    }

    @Transactional(readOnly = true)
    public AdminSystemSettingsResponse getSettings() {
        return new AdminSystemSettingsResponse(
                (int) Math.ceil(readLong(MAX_UPLOAD_BYTES, defaultMaxUploadBytes) / (1024.0 * 1024.0)),
                (int) Math.ceil(readLong(MAX_IMAGE_PIXELS, defaultMaxImagePixels) / 1_000_000.0),
                (int) readLong(MAX_SUBMISSIONS, 3));
    }

    @Transactional
    public AdminSystemSettingsResponse updateSettings(
            AdminSystemSettingsRequest request, String adminId) {
        User admin = userRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản quản trị"));
        List<String> changed = new ArrayList<>();

        if (request.maxUploadMegabytes() != null) {
            saveIfChanged(MAX_UPLOAD_BYTES,
                    Long.toString(request.maxUploadMegabytes() * 1024L * 1024L), changed);
        }
        if (request.maxImageMegapixels() != null) {
            saveIfChanged(MAX_IMAGE_PIXELS,
                    Long.toString(request.maxImageMegapixels() * 1_000_000L), changed);
        }
        if (request.maxSubmissionsPerParticipant() != null) {
            saveIfChanged(MAX_SUBMISSIONS,
                    request.maxSubmissionsPerParticipant().toString(), changed);
        }

        if (!changed.isEmpty()) {
            ActivityLog log = new ActivityLog();
            log.setActorId(admin.getId());
            log.setActorRole(admin.getRole().name());
            log.setAction("SYSTEM_SETTINGS_UPDATED");
            log.setTargetType("SYSTEM_SETTINGS");
            log.setDetails("Cập nhật các cấu hình: " + String.join(", ", changed));
            activityLogRepository.save(log);
        }
        return getSettings();
    }

    @Transactional(readOnly = true)
    public long getMaxUploadBytes() {
        return readLong(MAX_UPLOAD_BYTES, defaultMaxUploadBytes);
    }

    @Transactional(readOnly = true)
    public long getMaxImagePixels() {
        return readLong(MAX_IMAGE_PIXELS, defaultMaxImagePixels);
    }

    @Transactional(readOnly = true)
    public int getDefaultMaxSubmissions() {
        return (int) readLong(MAX_SUBMISSIONS, 3);
    }

    private long readLong(String key, long fallback) {
        return settingRepository.findById(key)
                .map(SystemSetting::getValue)
                .map(value -> {
                    try {
                        return Long.parseLong(value);
                    } catch (NumberFormatException ex) {
                        return fallback;
                    }
                })
                .orElse(fallback);
    }

    private void saveIfChanged(String key, String value, List<String> changed) {
        SystemSetting setting = settingRepository.findById(key).orElseGet(() -> {
            SystemSetting created = new SystemSetting();
            created.setKey(key);
            return created;
        });
        if (!value.equals(setting.getValue())) {
            setting.setValue(value);
            settingRepository.save(setting);
            changed.add(key);
        }
    }
}
