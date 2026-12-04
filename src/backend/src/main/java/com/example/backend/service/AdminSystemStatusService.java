package com.example.backend.service;

import java.sql.Connection;
import java.time.Instant;

import javax.sql.DataSource;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.example.backend.dto.AdminAiStatusResponse;
import com.example.backend.dto.AdminSystemStatusResponse;
import com.example.backend.dto.AdminSystemStatusResponse.ServiceStatus;

/**
 * Tổng hợp trạng thái thật: database (kiểm tra kết nối nhẹ), AI module (tái dùng AdminAiStatusService),
 * Cloudinary (chỉ báo đã/chưa cấu hình, không gọi mạng ngoài). Không bao giờ ném lỗi ra ngoài.
 */
@Service
public class AdminSystemStatusService {

    private static final Logger log = LoggerFactory.getLogger(AdminSystemStatusService.class);

    private final DataSource dataSource;
    private final AdminAiStatusService aiStatusService;
    private final boolean cloudinaryConfigured;

    public AdminSystemStatusService(
            DataSource dataSource,
            AdminAiStatusService aiStatusService,
            @Value("${tv3.cloudinary.cloud-name:}") String cloudName,
            @Value("${tv3.cloudinary.api-key:}") String apiKey,
            @Value("${tv3.cloudinary.api-secret:}") String apiSecret) {
        this.dataSource = dataSource;
        this.aiStatusService = aiStatusService;
        this.cloudinaryConfigured = isPresent(cloudName) && isPresent(apiKey) && isPresent(apiSecret);
    }

    public AdminSystemStatusResponse getStatus() {
        return new AdminSystemStatusResponse(checkDatabase(), checkAi(), checkStorage(), Instant.now());
    }

    private ServiceStatus checkDatabase() {
        try (Connection connection = dataSource.getConnection()) {
            if (connection.isValid(2)) {
                return new ServiceStatus("UP", "Kết nối cơ sở dữ liệu MySQL hoạt động");
            }
            return new ServiceStatus("DOWN", "Kết nối cơ sở dữ liệu không hợp lệ");
        } catch (Exception ex) {
            log.warn("Kiểm tra database thất bại: {}", ex.getClass().getSimpleName());
            return new ServiceStatus("DOWN", "Không kết nối được cơ sở dữ liệu");
        }
    }

    private ServiceStatus checkAi() {
        AdminAiStatusResponse ai = aiStatusService.checkStatus();
        if ("UP".equals(ai.status())) {
            return new ServiceStatus("UP", "Model: " + (ai.model() == null ? "—" : ai.model()));
        }
        return new ServiceStatus("DOWN", ai.reason() == null ? "AI module không khả dụng" : ai.reason());
    }

    private ServiceStatus checkStorage() {
        if (cloudinaryConfigured) {
            return new ServiceStatus("CONFIGURED",
                    "Đã cấu hình Cloudinary từ biến môi trường (chưa kiểm tra kết nối mạng)");
        }
        return new ServiceStatus("NOT_CONFIGURED", "Chưa cấu hình TV3_CLOUDINARY_*");
    }

    private static boolean isPresent(String value) {
        return value != null && !value.isBlank();
    }
}
