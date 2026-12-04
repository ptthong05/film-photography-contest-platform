package com.example.backend.service;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.dto.ActivityLogResponse;
import com.example.backend.dto.AdminAccountProvisionRequest;
import com.example.backend.dto.AdminAiStatsResponse;
import com.example.backend.dto.AdminAiContestAnalyticsResponse;
import com.example.backend.dto.AdminStatsResponse;
import com.example.backend.dto.UserRequest;
import com.example.backend.dto.UserResponse;
import com.example.backend.entity.ActivityLog;
import com.example.backend.entity.User;
import com.example.backend.enums.ContestStatus;
import com.example.backend.enums.AiAnalysisStatus;
import com.example.backend.enums.Role;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.ActivityLogRepository;
import com.example.backend.repository.AiAnalysisResultRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;

import java.util.List;

@Service
public class AdminOperationsService {

    private final ActivityLogRepository activityLogRepository;
    private final ContestRepository contestRepository;
    private final SubmissionRepository submissionRepository;
    private final UserRepository userRepository;
    private final UserService userService;
    private final AiAnalysisResultRepository aiAnalysisResultRepository;

    public AdminOperationsService(
            ActivityLogRepository activityLogRepository,
            ContestRepository contestRepository,
            SubmissionRepository submissionRepository,
            UserRepository userRepository,
            UserService userService,
            AiAnalysisResultRepository aiAnalysisResultRepository) {
        this.activityLogRepository = activityLogRepository;
        this.contestRepository = contestRepository;
        this.submissionRepository = submissionRepository;
        this.userRepository = userRepository;
        this.userService = userService;
        this.aiAnalysisResultRepository = aiAnalysisResultRepository;
    }

    @Transactional(readOnly = true)
    public AdminStatsResponse getStats() {
        return new AdminStatsResponse(
                userRepository.count(),
                userRepository.countByRole(Role.ADMIN),
                userRepository.countByRole(Role.ORGANIZER),
                userRepository.countByRole(Role.JUDGE),
                userRepository.countByRole(Role.PARTICIPANT),
                userRepository.countByStatus("LOCKED"),
                contestRepository.count(),
                contestRepository.countByStatus(ContestStatus.ACTIVE),
                contestRepository.countByStatus(ContestStatus.ENDED),
                submissionRepository.count(),
                submissionRepository.countByStatus(SubmissionStatus.PENDING),
                submissionRepository.countByStatus(SubmissionStatus.VERIFIED),
                submissionRepository.countByStatus(SubmissionStatus.REJECTED));
    }

    @Transactional(readOnly = true)
    public AdminAiStatsResponse getAiStats() {
        return new AdminAiStatsResponse(
                aiAnalysisResultRepository.count(),
                aiAnalysisResultRepository.countByStatus(AiAnalysisStatus.QUEUED),
                aiAnalysisResultRepository.countByStatus(AiAnalysisStatus.PROCESSING),
                aiAnalysisResultRepository.countByStatus(AiAnalysisStatus.COMPLETED),
                aiAnalysisResultRepository.countByStatus(AiAnalysisStatus.ERROR),
                aiAnalysisResultRepository.countByDuplicateFlagTrue(),
                aiAnalysisResultRepository.countByAiGeneratedFlagTrue(),
                aiAnalysisResultRepository.countByAiDetectionScoreIsNull());
    }

    @Transactional(readOnly = true)
    public List<AdminAiContestAnalyticsResponse> getAiContestAnalytics(String contestId) {
        return aiAnalysisResultRepository.summarizeByContest(
                contestId, AiAnalysisStatus.COMPLETED, AiAnalysisStatus.ERROR);
    }

    @Transactional(readOnly = true)
    public List<ActivityLogResponse> getLogs(int page, int size) {
        return activityLogRepository.findAll(PageRequest.of(
                        page, size, Sort.by(Sort.Direction.DESC, "createdAt")))
                .map(ActivityLogResponse::fromEntity)
                .getContent();
    }

    @Transactional
    public UserResponse provisionAccount(AdminAccountProvisionRequest request, String adminId) {
        User admin = userRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản quản trị"));
        UserResponse created = userService.createUser(new UserRequest(
                request.name(), request.email(), request.phone(), request.temporaryPassword().trim(),
                Role.valueOf(request.role())));
        writeAccountProvisionLog(admin, created);
        return created;
    }

    @Transactional
    public UserResponse createAccount(UserRequest request, String adminId) {
        User admin = userRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản quản trị"));
        UserResponse created = userService.createUser(request);
        writeAccountProvisionLog(admin, created);
        return created;
    }

    @Transactional
    public UserResponse updateAccount(String userId, UserRequest request, String adminId) {
        User admin = userRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản quản trị"));
        User existing = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng với ID: " + userId));
        Role previousRole = existing.getRole();
        UserResponse updated = userService.updateUser(userId, request);
        // Mọi thao tác admin sửa dữ liệu user đều phải có ActivityLog (yêu cầu kiểm toán
        // của khu Admin): đổi vai trò ghi USER_ROLE_CHANGED, sửa thông tin còn lại ghi
        // USER_UPDATED. Trước đây nhánh không đổi vai trò không ghi log nào.
        ActivityLog log = new ActivityLog();
        log.setActorId(admin.getId());
        log.setActorRole(admin.getRole().name());
        log.setTargetType("USER");
        log.setTargetId(updated.id());
        if (previousRole != updated.role()) {
            log.setAction("USER_ROLE_CHANGED");
            log.setDetails("Vai trò đổi từ " + previousRole.name() + " sang " + updated.role().name());
        } else {
            log.setAction("USER_UPDATED");
            log.setDetails("Cập nhật thông tin tài khoản (tên, email, số điện thoại hoặc mật khẩu)");
        }
        activityLogRepository.save(log);
        return updated;
    }

    @Transactional
    public void deleteAccount(String userId, String adminId) {
        User admin = userRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản quản trị"));
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng với ID: " + userId));
        if (userId.equals(adminId)) {
            throw new IllegalArgumentException("Không thể tự xóa tài khoản đang đăng nhập");
        }
        ActivityLog log = new ActivityLog();
        log.setActorId(admin.getId());
        log.setActorRole(admin.getRole().name());
        log.setAction("USER_DELETED");
        log.setTargetType("USER");
        log.setTargetId(target.getId());
        log.setDetails("Xóa tài khoản có vai trò " + target.getRole().name());
        activityLogRepository.save(log);
        userService.deleteUser(userId);
    }

    private void writeAccountProvisionLog(User admin, UserResponse created) {
        ActivityLog log = new ActivityLog();
        log.setActorId(admin.getId());
        log.setActorRole(admin.getRole().name());
        log.setAction("ACCOUNT_PROVISIONED");
        log.setTargetType("USER");
        log.setTargetId(created.id());
        log.setDetails("Cấp tài khoản vai trò " + created.role().name());
        activityLogRepository.save(log);
    }

    @Transactional
    public UserResponse updateUserStatus(String targetId, String status, String adminId) {
        User target = userRepository.findById(targetId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy người dùng với ID: " + targetId));
        User admin = userRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy tài khoản quản trị"));
        if ("LOCKED".equals(status) && targetId.equals(adminId)) {
            throw new IllegalArgumentException("Không thể tự khóa tài khoản đang đăng nhập");
        }

        String previousStatus = target.getStatus();
        if (!status.equals(previousStatus)) {
            target.setStatus(status);
            userRepository.save(target);

            ActivityLog log = new ActivityLog();
            log.setActorId(admin.getId());
            log.setActorRole(admin.getRole().name());
            log.setAction("LOCKED".equals(status) ? "USER_LOCKED" : "USER_UNLOCKED");
            log.setTargetType("USER");
            log.setTargetId(target.getId());
            log.setDetails("Trạng thái tài khoản đổi từ " + previousStatus + " sang " + status);
            activityLogRepository.save(log);
        }
        return UserResponse.fromEntity(target);
    }
}
