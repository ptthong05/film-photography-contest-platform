package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import java.sql.Connection;
import java.sql.SQLException;
import java.time.Instant;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.example.backend.dto.AdminAiStatusResponse;
import com.example.backend.dto.AdminSystemStatusResponse;
import com.example.backend.service.AdminAiStatusService;
import com.example.backend.service.AdminSystemStatusService;

@ExtendWith(MockitoExtension.class)
class AdminSystemStatusServiceTest {

    @Mock DataSource dataSource;
    @Mock Connection connection;
    @Mock AdminAiStatusService aiStatusService;

    @Test
    void reportsRealStatusWhenEverythingIsHealthyAndCloudinaryConfigured() throws Exception {
        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.isValid(2)).thenReturn(true);
        when(aiStatusService.checkStatus()).thenReturn(
                new AdminAiStatusResponse("UP", "vit-deepfake", "clip", null, Instant.now()));
        AdminSystemStatusService service = new AdminSystemStatusService(
                dataSource, aiStatusService, "cloud", "key", "secret");

        AdminSystemStatusResponse response = service.getStatus();

        assertThat(response.database().status()).isEqualTo("UP");
        assertThat(response.ai().status()).isEqualTo("UP");
        assertThat(response.storage().status()).isEqualTo("CONFIGURED");
    }

    @Test
    void reportsDatabaseDownInsteadOfThrowingWhenConnectionFails() throws Exception {
        when(dataSource.getConnection()).thenThrow(new SQLException("jdbc:mysql://secret-host:3306 refused"));
        when(aiStatusService.checkStatus()).thenReturn(
                new AdminAiStatusResponse("DOWN", null, null, "AI module chưa được cấu hình", Instant.now()));
        AdminSystemStatusService service = new AdminSystemStatusService(
                dataSource, aiStatusService, "cloud", "key", "secret");

        AdminSystemStatusResponse response = service.getStatus();

        assertThat(response.database().status()).isEqualTo("DOWN");
        assertThat(response.database().detail()).doesNotContain("secret-host");
        assertThat(response.ai().status()).isEqualTo("DOWN");
        assertThat(response.ai().detail()).isEqualTo("AI module chưa được cấu hình");
    }

    @Test
    void reportsStorageNotConfiguredWhenAnyCloudinaryValueIsBlank() throws Exception {
        when(dataSource.getConnection()).thenReturn(connection);
        when(connection.isValid(2)).thenReturn(true);
        when(aiStatusService.checkStatus()).thenReturn(
                new AdminAiStatusResponse("UP", "m", "t", null, Instant.now()));
        AdminSystemStatusService service = new AdminSystemStatusService(
                dataSource, aiStatusService, "cloud", "key", "  ");

        assertThat(service.getStatus().storage().status()).isEqualTo("NOT_CONFIGURED");
    }
}
