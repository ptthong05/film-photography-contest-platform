package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.client.ResourceAccessException;

import com.example.backend.ai.AiModuleClient;
import com.example.backend.ai.AiModuleHealthResponse;
import com.example.backend.dto.AdminAiStatusResponse;
import com.example.backend.service.AdminAiStatusService;

@ExtendWith(MockitoExtension.class)
class AdminAiStatusServiceTest {

    @Mock AiModuleClient client;
    AdminAiStatusService service;

    @BeforeEach
    void init() {
        service = new AdminAiStatusService(client);
    }

    @Test
    void reportsUpWithModelNamesWhenHealthIsOk() {
        when(client.health()).thenReturn(new AiModuleHealthResponse("ok", "vit-deepfake", "clip-zero-shot"));

        AdminAiStatusResponse response = service.checkStatus();

        assertThat(response.status()).isEqualTo("UP");
        assertThat(response.model()).isEqualTo("vit-deepfake");
        assertThat(response.tagSuggestionModel()).isEqualTo("clip-zero-shot");
        assertThat(response.reason()).isNull();
        assertThat(response.checkedAt()).isNotNull();
    }

    @Test
    void reportsDownWhileModelIsStillLoading() {
        when(client.health()).thenReturn(new AiModuleHealthResponse("loading", "vit-deepfake", "unavailable"));

        AdminAiStatusResponse response = service.checkStatus();

        assertThat(response.status()).isEqualTo("DOWN");
        assertThat(response.reason()).contains("đang tải");
    }

    @Test
    void reportsDownInsteadOfThrowingWhenAiModuleIsUnreachable() {
        when(client.health()).thenThrow(new ResourceAccessException("Connection refused: ai-module:8000"));

        AdminAiStatusResponse response = service.checkStatus();

        assertThat(response.status()).isEqualTo("DOWN");
        assertThat(response.reason()).doesNotContain("ai-module:8000");
        assertThat(response.model()).isNull();
    }

    @Test
    void reportsDownWhenAiModuleIsNotConfigured() {
        when(client.health()).thenThrow(new IllegalStateException("AI module chưa được cấu hình"));

        AdminAiStatusResponse response = service.checkStatus();

        assertThat(response.status()).isEqualTo("DOWN");
        assertThat(response.reason()).isEqualTo("AI module chưa được cấu hình");
    }
}
