package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

import com.example.backend.dto.AdminSystemSettingsRequest;
import com.example.backend.dto.AdminSystemSettingsResponse;
import com.example.backend.entity.ActivityLog;
import com.example.backend.entity.SystemSetting;
import com.example.backend.entity.User;
import com.example.backend.enums.Role;
import com.example.backend.repository.ActivityLogRepository;
import com.example.backend.repository.SystemSettingRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.service.AdminSystemSettingsService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

@ExtendWith(MockitoExtension.class)
class AdminSystemSettingsServiceTest {

    @Mock SystemSettingRepository settings;
    @Mock ActivityLogRepository logs;
    @Mock UserRepository users;
    AdminSystemSettingsService service;
    final Map<String, SystemSetting> storedSettings = new HashMap<>();

    @BeforeEach
    void init() {
        service = new AdminSystemSettingsService(settings, logs, users, 20 * 1024 * 1024L, 60_000_000L);
        when(settings.findById(anyString())).thenAnswer(invocation ->
                Optional.ofNullable(storedSettings.get(invocation.getArgument(0))));
        when(settings.save(any(SystemSetting.class))).thenAnswer(invocation -> {
            SystemSetting setting = invocation.getArgument(0);
            storedSettings.put(setting.getKey(), setting);
            return setting;
        });
    }

    @Test
    void persistsUpdatedLimitsAndWritesAnAuditLog() {
        User admin = new User();
        admin.setId("admin-id");
        admin.setRole(Role.ADMIN);
        when(users.findById(admin.getId())).thenReturn(Optional.of(admin));

        AdminSystemSettingsResponse response = service.updateSettings(
                new AdminSystemSettingsRequest(40, 45, 5), admin.getId());

        assertThat(response).isEqualTo(new AdminSystemSettingsResponse(40, 45, 5));
        assertThat(service.getMaxUploadBytes()).isEqualTo(40L * 1024 * 1024);
        assertThat(service.getMaxImagePixels()).isEqualTo(45_000_000L);
        assertThat(service.getDefaultMaxSubmissions()).isEqualTo(5);
        ArgumentCaptor<ActivityLog> logCaptor = ArgumentCaptor.forClass(ActivityLog.class);
        verify(logs).save(logCaptor.capture());
        assertThat(logCaptor.getValue().getAction()).isEqualTo("SYSTEM_SETTINGS_UPDATED");
        assertThat(logCaptor.getValue().getActorId()).isEqualTo(admin.getId());
    }
}
