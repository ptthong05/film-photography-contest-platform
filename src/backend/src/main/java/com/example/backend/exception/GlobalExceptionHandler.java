package com.example.backend.exception;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import com.example.backend.dto.ErrorResponse;

/** Xử lý lỗi tập trung. Thêm exception mới → thêm 1 handler tại đây. */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleNotFound(ResourceNotFoundException ex) {
        return build(HttpStatus.NOT_FOUND, ex.getMessage());
    }

    @ExceptionHandler(DuplicateResourceException.class)
    public ResponseEntity<ErrorResponse> handleDuplicate(DuplicateResourceException ex) {
        return build(HttpStatus.CONFLICT, ex.getMessage());
    }

    @ExceptionHandler(BadRequestException.class)
    public ResponseEntity<ErrorResponse> handleBadRequest(BadRequestException ex) {
        return build(HttpStatus.BAD_REQUEST, ex.getMessage());
    }

    @ExceptionHandler(ConflictException.class)
    public ResponseEntity<ErrorResponse> handleConflict(ConflictException ex) {
        return build(HttpStatus.CONFLICT, ex.getMessage());
    }

    /**
     * Ràng buộc duy nhất của phân hệ chấm thi -> thông báo cho đúng nghiệp vụ.
     * Thường xảy ra khi hai request cùng ghi một lúc (chấm đồng thời, bấm công bố hai lần).
     */
    private static final java.util.Map<String, String> JUDGING_CONSTRAINT_MESSAGES = java.util.Map.of(
            "uk_evaluation_submission_round_judge", "Phiếu chấm của bạn cho bài này vừa được lưu ở nơi khác. Vui lòng tải lại trang.",
            "uk_assignment_contest_round_judge", "Giám khảo đã được phân công ở vòng này. Vui lòng tải lại trang.",
            "uk_publication_active_contest", "Kết quả cuộc thi đã được công bố.",
            "uk_result_publication_submission", "Bài dự thi đã có trong lần công bố này.",
            "uk_criteria_contest_name", "Tên tiêu chí bị trùng trong cuộc thi.",
            "uk_advancement_decision", "Quyết định chuyển vòng vừa được ghi ở nơi khác. Vui lòng tải lại trang.",
            "uk_criteria_template_name", "Tên bộ tiêu chí mẫu đã tồn tại.");

    @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> handleDataIntegrityViolation(org.springframework.dao.DataIntegrityViolationException ex) {
        String msg = ex.getMessage();
        String lower = msg == null ? "" : msg.toLowerCase();
        for (java.util.Map.Entry<String, String> entry : JUDGING_CONSTRAINT_MESSAGES.entrySet()) {
            if (lower.contains(entry.getKey())) {
                return build(HttpStatus.CONFLICT, entry.getValue());
            }
        }
        if (msg != null && msg.toLowerCase().contains("phone")) {
            return build(HttpStatus.CONFLICT, "Số điện thoại này đã được sử dụng!");
        }
        if (msg != null && msg.toLowerCase().contains("email")) {
            return build(HttpStatus.CONFLICT, "Email này đã được sử dụng!");
        }
        return build(HttpStatus.CONFLICT, "Dữ liệu đã tồn tại trong hệ thống (trùng lặp email hoặc số điện thoại)!");
    }

    /** Khóa lạc quan (@Version): bản ghi đã bị người khác sửa giữa lúc đọc và ghi */
    @ExceptionHandler(org.springframework.dao.OptimisticLockingFailureException.class)
    public ResponseEntity<ErrorResponse> handleOptimisticLock(org.springframework.dao.OptimisticLockingFailureException ex) {
        return build(HttpStatus.CONFLICT, "Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại trang rồi thử lại.");
    }

    @ExceptionHandler(org.springframework.security.authentication.BadCredentialsException.class)
    public ResponseEntity<ErrorResponse> handleBadCredentials(org.springframework.security.authentication.BadCredentialsException ex) {
        return build(HttpStatus.UNAUTHORIZED, ex.getMessage());
    }

    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(org.springframework.security.access.AccessDeniedException ex) {
        return build(HttpStatus.FORBIDDEN, "Bạn không có quyền thực hiện thao tác này");
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException ex) {
        String message = ex.getBindingResult().getFieldErrors().stream()
                .findFirst()
                .map(FieldError::getDefaultMessage)
                .orElse("Dữ liệu không hợp lệ");
        return build(HttpStatus.BAD_REQUEST, message);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleUnreadable(HttpMessageNotReadableException ex) {
        return build(HttpStatus.BAD_REQUEST, "Dữ liệu gửi lên sai định dạng");
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ErrorResponse> handleIllegalArgument(IllegalArgumentException ex) {
        return build(HttpStatus.BAD_REQUEST, ex.getMessage());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleUnexpected(Exception ex) {
        // Không trả chi tiết lỗi ra client để tránh lộ thông tin nội bộ
        log.error("Unexpected error", ex);
        return build(HttpStatus.INTERNAL_SERVER_ERROR, "Đã xảy ra lỗi máy chủ, vui lòng thử lại sau");
    }

    private ResponseEntity<ErrorResponse> build(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(new ErrorResponse(message));
    }
}