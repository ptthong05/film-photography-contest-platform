package com.example.backend.dto;

import java.time.Instant;

/** Trạng thái thật của các dịch vụ hệ thống, do backend tự kiểm tra. */
public record AdminSystemStatusResponse(
        ServiceStatus database,
        ServiceStatus ai,
        ServiceStatus storage,
        Instant checkedAt) {

    /** status: UP | DOWN | CONFIGURED | NOT_CONFIGURED. */
    public record ServiceStatus(String status, String detail) {
    }
}
