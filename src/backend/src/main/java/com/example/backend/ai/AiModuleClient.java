package com.example.backend.ai;

import java.time.Duration;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

@Component
public class AiModuleClient {

    private final RestClient restClient;
    private final RestClient healthRestClient;
    private final String serviceToken;

    public AiModuleClient(
            RestClient.Builder builder,
            @Value("${ai.module.base-url:}") String baseUrl,
            @Value("${ai.module.service-token:}") String serviceToken,
            @Value("${ai.module.connect-timeout-ms:2000}") int connectTimeoutMs,
            @Value("${ai.module.read-timeout-ms:10000}") int readTimeoutMs,
            @Value("${ai.module.health-connect-timeout-ms:1000}") int healthConnectTimeoutMs,
            @Value("${ai.module.health-read-timeout-ms:3000}") int healthReadTimeoutMs) {
        this.serviceToken = serviceToken == null ? "" : serviceToken.trim();
        if (baseUrl == null || baseUrl.isBlank()) {
            restClient = null;
            healthRestClient = null;
            return;
        }
        if (connectTimeoutMs < 1 || readTimeoutMs < 1
                || healthConnectTimeoutMs < 1 || healthReadTimeoutMs < 1) {
            throw new IllegalArgumentException("Timeout của AI module phải lớn hơn 0");
        }
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(connectTimeoutMs));
        requestFactory.setReadTimeout(Duration.ofMillis(readTimeoutMs));
        restClient = builder
                .baseUrl(baseUrl.trim())
                .requestFactory(requestFactory)
                .build();
        // Health check dùng client riêng với timeout ngắn: trạng thái AI phải
        // trả lời nhanh (UP/DOWN), không chờ read timeout dài của /analyze.
        SimpleClientHttpRequestFactory healthRequestFactory = new SimpleClientHttpRequestFactory();
        healthRequestFactory.setConnectTimeout(Duration.ofMillis(healthConnectTimeoutMs));
        healthRequestFactory.setReadTimeout(Duration.ofMillis(healthReadTimeoutMs));
        healthRestClient = builder.clone()
                .baseUrl(baseUrl.trim())
                .requestFactory(healthRequestFactory)
                .build();
    }

    public AiModuleHealthResponse health() {
        if (healthRestClient == null) {
            throw new IllegalStateException("AI module chưa được cấu hình");
        }
        AiModuleHealthResponse response = healthRestClient.get()
                .uri("/health")
                .retrieve()
                .body(AiModuleHealthResponse.class);
        if (response == null || response.status() == null) {
            throw new IllegalStateException("AI module trả về phản hồi /health không đầy đủ");
        }
        return response;
    }

    public boolean isConfigured() {
        return restClient != null && !serviceToken.isBlank();
    }

    public AiModuleResponse analyze(AiModuleRequest request) {
        if (!isConfigured()) {
            throw new IllegalStateException("AI module chưa được cấu hình");
        }
        AiModuleResponse response = restClient.post()
                .uri("/analyze")
                .contentType(MediaType.APPLICATION_JSON)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + serviceToken)
                .body(request)
                .retrieve()
                .body(AiModuleResponse.class);
        if (response == null || response.aiFlags() == null) {
            throw new IllegalStateException("AI module trả về kết quả không đầy đủ");
        }
        return response;
    }

    /** Gửi byte ảnh trực tiếp lên /analyze-file để kiểm tra Deepfake ViT & gợi ý tag CLIP khi chạy local. */
    public AiModuleResponse analyzeBytes(String submissionId, byte[] imageBytes, String filename) {
        if (!isConfigured()) {
            throw new IllegalStateException("AI module chưa được cấu hình");
        }
        String safeName = (filename == null || filename.isBlank()) ? "film-scan.jpg" : filename;
        ByteArrayResource fileResource = new ByteArrayResource(imageBytes) {
            @Override
            public String getFilename() {
                return safeName;
            }
        };
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("submissionId", submissionId == null ? "precheck" : submissionId);
        body.add("file", fileResource);
        AiModuleResponse response = restClient.post()
                .uri("/analyze-file")
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + serviceToken)
                .body(body)
                .retrieve()
                .body(AiModuleResponse.class);
        if (response == null || response.aiFlags() == null) {
            throw new IllegalStateException("AI module trả về kết quả không đầy đủ");
        }
        return response;
    }
}
