package com.example.backend.service;

import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestRegistration;
import com.example.backend.entity.Evaluation;
import com.example.backend.entity.JudgeAssignment;
import com.example.backend.entity.Round;
import com.example.backend.entity.Submission;
import com.example.backend.entity.User;
import com.example.backend.enums.ContestStatus;
import com.example.backend.enums.EvaluationStatus;
import com.example.backend.enums.NotificationType;
import com.example.backend.enums.RegistrationStatus;
import com.example.backend.enums.Role;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.repository.ContestRegistrationRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.ContestResultRepository;
import com.example.backend.repository.EvaluationRepository;
import com.example.backend.repository.JudgeAssignmentRepository;
import com.example.backend.repository.RoundRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Tự động phát hiện và tạo thông báo nhắc hạn (sắp hết hạn / đã hết hạn nộp bài, chấm bài),
 * đơn đăng ký chờ duyệt, kết quả chờ công bố cho từng vai trò với cơ chế chống trùng lặp,
 * đồng thời phát thông báo thời gian thực khi có bài thi mới, đơn mới, cuộc thi mới, công bố kết quả.
 */
@Service
public class PortalNotificationSyncService {

    private static final DateTimeFormatter DT_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final NotificationService notificationService;
    private final UserRepository userRepository;
    private final ContestRepository contestRepository;
    private final ContestRegistrationRepository registrationRepository;
    private final SubmissionRepository submissionRepository;
    private final JudgeAssignmentRepository assignmentRepository;
    private final RoundRepository roundRepository;
    private final EvaluationRepository evaluationRepository;
    private final ContestResultRepository resultRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public PortalNotificationSyncService(
            NotificationService notificationService,
            UserRepository userRepository,
            ContestRepository contestRepository,
            ContestRegistrationRepository registrationRepository,
            SubmissionRepository submissionRepository,
            JudgeAssignmentRepository assignmentRepository,
            RoundRepository roundRepository,
            EvaluationRepository evaluationRepository,
            ContestResultRepository resultRepository) {
        this.notificationService = notificationService;
        this.userRepository = userRepository;
        this.contestRepository = contestRepository;
        this.registrationRepository = registrationRepository;
        this.submissionRepository = submissionRepository;
        this.assignmentRepository = assignmentRepository;
        this.roundRepository = roundRepository;
        this.evaluationRepository = evaluationRepository;
        this.resultRepository = resultRepository;
    }

    @Scheduled(fixedDelay = 300_000, initialDelay = 30_000)
    public void syncAllActiveUsers() {
        List<User> users = userRepository.findAll();
        for (User user : users) {
            if ("ACTIVE".equalsIgnoreCase(user.getStatus())) {
                try {
                    syncForUser(user.getId());
                } catch (RuntimeException ignored) {
                    // Bỏ qua lỗi từng tài khoản để tiếp tục tài khoản khác
                }
            }
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void syncForUser(String userId) {
        if (userId == null || userId.isBlank()) {
            return;
        }
        User user = userRepository.findById(userId).orElse(null);
        if (user == null || user.getRole() == null) {
            return;
        }
        LocalDateTime now = LocalDateTime.now();
        switch (user.getRole()) {
            case PARTICIPANT -> syncParticipantDeadlines(userId, now);
            case JUDGE -> syncJudgeDeadlines(userId, now);
            case ORGANIZER -> syncOrganizerAlerts(userId, now);
            case ADMIN -> syncAdminAlerts(userId, now);
        }
    }

    private void syncParticipantDeadlines(String participantId, LocalDateTime now) {
        List<ContestRegistration> regs = registrationRepository.findByUserId(participantId);
        for (ContestRegistration reg : regs) {
            if (reg.getStatus() != RegistrationStatus.APPROVED || reg.getContest() == null) {
                continue;
            }
            Contest contest = reg.getContest();
            String contestIdStr = String.valueOf(contest.getId());
            long submittedCount = submissionRepository.countByContestIdAndParticipantId(contestIdStr, participantId);
            if (submittedCount > 0) {
                continue;
            }
            LocalDateTime endDate = contest.getEndDate();
            if (endDate == null) {
                continue;
            }
            if (endDate.isAfter(now) && !endDate.isAfter(now.plusHours(72))) {
                String marker = "[HAN-NOP:" + contest.getId() + "]";
                notificationService.notifyIfAbsent(
                        participantId,
                        NotificationType.DEADLINE,
                        marker,
                        String.format(
                                "[Sắp hết hạn nộp bài] Cuộc thi \"%s\" sẽ hết hạn nhận bài lúc %s %s. Bạn hãy hoàn tất nộp tác phẩm ngay.",
                                contest.getTitle(), endDate.format(DT_FMT), marker));
            } else if (!endDate.isAfter(now) && endDate.isAfter(now.minusDays(7))) {
                String marker = "[HET-HAN-NOP:" + contest.getId() + "]";
                notificationService.notifyIfAbsent(
                        participantId,
                        NotificationType.DEADLINE,
                        marker,
                        String.format(
                                "[Hết hạn nộp bài] Cuộc thi \"%s\" đã đóng cổng nhận bài lúc %s %s.",
                                contest.getTitle(), endDate.format(DT_FMT), marker));
            }
        }
    }

    private void syncJudgeDeadlines(String judgeId, LocalDateTime now) {
        List<JudgeAssignment> assignments = assignmentRepository.findByJudgeId(judgeId);
        if (assignments.isEmpty()) {
            return;
        }
        Set<String> finalizedKeys = evaluationRepository.findByJudgeId(judgeId).stream()
                .filter(e -> e.getStatus() == EvaluationStatus.FINALIZED)
                .map(e -> e.getSubmissionId() + ":" + e.getRoundId())
                .collect(Collectors.toSet());

        Map<Long, Integer> pendingByContest = new HashMap<>();
        Map<Long, LocalDateTime> deadlineByContest = new HashMap<>();
        Map<Long, Contest> contestMap = new HashMap<>();

        for (JudgeAssignment assignment : assignments) {
            Long contestId = assignment.getContestId();
            Contest contest = contestMap.computeIfAbsent(
                    contestId,
                    id -> contestRepository.findById(id).orElse(null));
            if (contest == null) {
                continue;
            }
            List<String> assignedIds = assignment.getSubmissionIds();
            if (assignedIds.isEmpty()) {
                assignedIds = submissionRepository
                        .findByContestIdAndStatus(String.valueOf(contestId), SubmissionStatus.VERIFIED)
                        .stream()
                        .map(Submission::getId)
                        .toList();
            }
            int remaining = 0;
            for (String subId : assignedIds) {
                if (!finalizedKeys.contains(subId + ":" + assignment.getRoundId())) {
                    remaining++;
                }
            }
            if (remaining <= 0) {
                continue;
            }
            pendingByContest.merge(contestId, remaining, Integer::sum);

            LocalDateTime roundDeadline = roundRepository.findById(assignment.getRoundId())
                    .map(Round::getEndDate)
                    .orElse(contest.getJudgingEndDate());
            if (roundDeadline != null) {
                deadlineByContest.merge(contestId, roundDeadline, (a, b) -> a.isBefore(b) ? a : b);
            }
        }

        for (Map.Entry<Long, Integer> entry : pendingByContest.entrySet()) {
            Long contestId = entry.getKey();
            int remaining = entry.getValue();
            Contest contest = contestMap.get(contestId);
            LocalDateTime deadline = deadlineByContest.get(contestId);
            if (contest == null || deadline == null) {
                continue;
            }
            if (deadline.isAfter(now) && !deadline.isAfter(now.plusHours(72))) {
                String marker = "[SAP-HET-HAN-CHAM:" + contestId + "]";
                notificationService.notifyIfAbsent(
                        judgeId,
                        NotificationType.DEADLINE,
                        marker,
                        String.format(
                                "[Sắp hết hạn chấm bài] Cuộc thi \"%s\" sắp hết hạn chấm lúc %s %s. Hiện còn %d bài chưa hoàn tất.",
                                contest.getTitle(), deadline.format(DT_FMT), marker, remaining));
            } else if (!deadline.isAfter(now) && deadline.isAfter(now.minusDays(14))) {
                String marker = "[HET-HAN-CHAM:" + contestId + "]";
                notificationService.notifyIfAbsent(
                        judgeId,
                        NotificationType.DEADLINE,
                        marker,
                        String.format(
                                "[Hết hạn chấm bài] Cuộc thi \"%s\" đã qua hạn chấm (%s) %s, vẫn còn %d bài chưa hoàn tất chấm.",
                                contest.getTitle(), deadline.format(DT_FMT), marker, remaining));
            }
        }
    }

    private void syncOrganizerAlerts(String organizerId, LocalDateTime now) {
        List<Contest> managed = contestRepository.findByCreatedById(organizerId);
        if (managed.isEmpty()) {
            return;
        }
        for (Contest contest : managed) {
            List<ContestRegistration> pendingRegs = registrationRepository
                    .findByContestIdAndStatus(contest.getId(), RegistrationStatus.PENDING);
            if (!pendingRegs.isEmpty()) {
                String marker = "[DON-CHO-DUYET:" + contest.getId() + ":" + pendingRegs.size() + "]";
                notificationService.notifyIfAbsent(
                        organizerId,
                        NotificationType.SYSTEM_MESSAGE,
                        marker,
                        String.format(
                                "[Đơn đăng ký cần duyệt] Cuộc thi \"%s\" hiện có %d đơn đăng ký thí sinh chờ Ban tổ chức duyệt %s.",
                                contest.getTitle(), pendingRegs.size(), marker));
            }

            LocalDateTime endDate = contest.getEndDate();
            if (endDate != null && endDate.isAfter(now) && !endDate.isAfter(now.plusHours(72))
                    && contest.getStatus() != ContestStatus.ENDED) {
                String marker = "[BTC-SAP-HET-HAN-NOP:" + contest.getId() + "]";
                notificationService.notifyIfAbsent(
                        organizerId,
                        NotificationType.DEADLINE,
                        marker,
                        String.format(
                                "[Sắp hết hạn nhận bài] Cuộc thi \"%s\" sẽ đóng cổng nộp bài lúc %s %s.",
                                contest.getTitle(), endDate.format(DT_FMT), marker));
            }

            LocalDateTime judgingEnd = contest.getJudgingEndDate();
            if (judgingEnd != null && !judgingEnd.isAfter(now) && judgingEnd.isAfter(now.minusDays(14))
                    && !resultRepository.existsByContestId(contest.getId())) {
                String marker = "[BTC-CONG-BO:" + contest.getId() + "]";
                notificationService.notifyIfAbsent(
                        organizerId,
                        NotificationType.DEADLINE,
                        marker,
                        String.format(
                                "[Nhắc công bố kết quả] Cuộc thi \"%s\" đã hết hạn chấm (%s) nhưng chưa công bố kết quả %s.",
                                contest.getTitle(), judgingEnd.format(DT_FMT), marker));
            }
        }
    }

    private void syncAdminAlerts(String adminId, LocalDateTime now) {
        List<ContestRegistration> pendingAll = registrationRepository.findByStatus(RegistrationStatus.PENDING);
        if (!pendingAll.isEmpty()) {
            String marker = "[ADMIN-DON-CHO:" + pendingAll.size() + "]";
            notificationService.notifyIfAbsent(
                    adminId,
                    NotificationType.SYSTEM_MESSAGE,
                    marker,
                    String.format(
                            "[Giám sát đơn đăng ký] Hệ thống đang có %d đơn đăng ký cuộc thi chờ Ban tổ chức duyệt %s.",
                            pendingAll.size(), marker));
        }
        Set<Long> seenContestIds = new HashSet<>();
        for (Contest contest : contestRepository.findAll()) {
            if (!seenContestIds.add(contest.getId())) {
                continue;
            }
            LocalDateTime judgingEnd = contest.getJudgingEndDate();
            if (judgingEnd != null && !judgingEnd.isAfter(now) && judgingEnd.isAfter(now.minusDays(14))
                    && !resultRepository.existsByContestId(contest.getId())) {
                String marker = "[ADMIN-CHO-CONG-BO:" + contest.getId() + "]";
                notificationService.notifyIfAbsent(
                        adminId,
                        NotificationType.DEADLINE,
                        marker,
                        String.format(
                                "[Giám sát kết quả] Cuộc thi \"%s\" đã qua hạn chấm (%s) và chưa công bố kết quả %s.",
                                contest.getTitle(), judgingEnd.format(DT_FMT), marker));
            }
        }
    }

    @Transactional
    public void notifyRegistrationCreated(Contest contest, String participantId) {
        if (contest == null) {
            return;
        }
        String participantName = resolveUserDisplayName(participantId, "Thí sinh");
        String msg = String.format(
                "[Đơn đăng ký cần duyệt] Thí sinh %s vừa gửi đơn đăng ký tham gia cuộc thi \"%s\" cần Ban tổ chức xét duyệt.",
                participantName, contest.getTitle());
        for (String organizerId : resolveOrganizerRecipients(contest)) {
            notificationService.notify(organizerId, NotificationType.SYSTEM_MESSAGE, msg);
        }
    }

    @Transactional
    public void notifyRegistrationReviewed(ContestRegistration registration) {
        if (registration == null || registration.getContest() == null) {
            return;
        }
        String contestTitle = registration.getContest().getTitle();
        if (registration.getStatus() == RegistrationStatus.APPROVED) {
            notificationService.notify(
                    registration.getUserId(),
                    NotificationType.SYSTEM_MESSAGE,
                    String.format(
                            "[Duyệt đăng ký thành công] Đơn đăng ký tham gia cuộc thi \"%s\" của bạn đã được Ban tổ chức duyệt. Bạn có thể nộp tác phẩm ngay.",
                            contestTitle));
        } else if (registration.getStatus() == RegistrationStatus.REJECTED) {
            String note = registration.getNote();
            String reasonSuffix = (note != null && !note.isBlank()) ? (" Lý do: " + note.trim() + ".") : "";
            notificationService.notify(
                    registration.getUserId(),
                    NotificationType.SYSTEM_MESSAGE,
                    String.format(
                            "[Từ chối đơn đăng ký] Đơn đăng ký tham gia cuộc thi \"%s\" của bạn đã bị từ chối.%s",
                            contestTitle, reasonSuffix));
        }
    }

    @Transactional
    public void notifySubmissionCreated(Submission submission) {
        if (submission == null) {
            return;
        }
        Contest contest = resolveContestByRawId(submission.getContestId());
        String contestTitle = contest != null ? contest.getTitle() : ("Cuộc thi #" + submission.getContestId());
        String authorName = resolveUserDisplayName(submission.getParticipantId(), "Thí sinh");

        String organizerMsg = String.format(
                "[Bài dự thi mới] Thí sinh %s vừa nộp tác phẩm \"%s\" vào cuộc thi \"%s\".",
                authorName, submission.getTitle(), contestTitle);
        for (String organizerId : resolveOrganizerRecipients(contest)) {
            notificationService.notify(organizerId, NotificationType.NEW_SUBMISSION, organizerMsg);
        }
    }

    @Transactional
    public void notifyContestCreated(Contest contest) {
        if (contest == null) {
            return;
        }
        String adminMsg = String.format(
                "[Cuộc thi mới] Ban tổ chức vừa mở cuộc thi mới \"%s\".",
                contest.getTitle());
        for (String adminId : findActiveUserIdsByRole(Role.ADMIN)) {
            notificationService.notify(adminId, NotificationType.SYSTEM_MESSAGE, adminMsg);
        }

        String participantMsg = String.format(
                "[Cuộc thi mới] Cuộc thi \"%s\" vừa được mở trên hệ thống. Hãy khám phá và đăng ký tham gia!",
                contest.getTitle());
        for (String participantId : findActiveUserIdsByRole(Role.PARTICIPANT)) {
            notificationService.notify(participantId, NotificationType.SYSTEM_MESSAGE, participantMsg);
        }

        String judgeMsg = String.format(
                "[Phân công cuộc thi mới] Bạn đã được thêm vào hội đồng giám khảo cuộc thi \"%s\".",
                contest.getTitle());
        for (String judgeId : parseJudgeIdsJson(contest.getJudgeIdsJson())) {
            notificationService.notify(judgeId, NotificationType.ASSIGNMENT, judgeMsg);
        }
    }

    @Transactional
    public void notifyResultsPublished(Contest contest) {
        if (contest == null) {
            return;
        }
        String msg = String.format(
                "[Công bố kết quả] Ban tổ chức đã công bố kết quả chính thức của cuộc thi \"%s\". Hãy xem bảng xếp hạng và giải thưởng.",
                contest.getTitle());
        Set<String> participantIds = submissionRepository
                .findByContestIdIn(Set.of(String.valueOf(contest.getId()))).stream()
                .map(Submission::getParticipantId)
                .filter(id -> id != null && !id.isBlank())
                .collect(Collectors.toCollection(LinkedHashSet::new));
        for (String participantId : participantIds) {
            notificationService.notify(participantId, NotificationType.SYSTEM_MESSAGE, msg);
        }
        for (String judgeId : resolveContestJudges(contest)) {
            notificationService.notify(judgeId, NotificationType.SYSTEM_MESSAGE, msg);
        }
    }

    @Transactional
    public void notifyEvaluationFinalized(
            Contest contest,
            Submission submission,
            String judgeId,
            double totalScore,
            String comment) {
        if (contest == null || submission == null) {
            return;
        }
        String judgeName = resolveUserDisplayName(judgeId, "Giám khảo");
        String scoreText = String.format(java.util.Locale.US, "%.1f", totalScore);
        String trimmedComment = comment == null ? "" : comment.trim();
        String commentPreview = trimmedComment.isEmpty()
                ? ""
                : " · Nhận xét: \"" + (trimmedComment.length() > 120
                        ? trimmedComment.substring(0, 117) + "..."
                        : trimmedComment) + "\"";

        String organizerMsg = String.format(
                "[Giám khảo đã chấm xong] Giám khảo %s vừa hoàn tất chấm bài \"%s\" (Cuộc thi \"%s\" · Điểm: %s/10)%s.",
                judgeName, submission.getTitle(), contest.getTitle(), scoreText, commentPreview);
        for (String organizerId : resolveOrganizerRecipients(contest)) {
            notificationService.notify(organizerId, NotificationType.SYSTEM_MESSAGE, organizerMsg);
        }

        if (judgeId != null && !judgeId.isBlank()) {
            String judgeMsg = String.format(
                    "[Đã hoàn tất chấm bài] Bạn đã hoàn tất chấm bài \"%s\" (Cuộc thi \"%s\" · Điểm: %s/10). Điểm và nhận xét đã được ghi nhận tại mục Kết quả.",
                    submission.getTitle(), contest.getTitle(), scoreText);
            notificationService.notify(judgeId, NotificationType.SYSTEM_MESSAGE, judgeMsg);
        }
    }

    @Transactional
    public void notifyParticipantRegistered(User user) {
        if (user == null || user.getRole() != Role.PARTICIPANT) {
            return;
        }
        String msg = String.format(
                "[Thí sinh mới đăng ký] Tài khoản %s (%s) vừa đăng ký tham gia nền tảng.",
                user.getName(), user.getEmail());
        for (String adminId : findActiveUserIdsByRole(Role.ADMIN)) {
            notificationService.notify(adminId, NotificationType.SYSTEM_MESSAGE, msg);
        }
    }

    private Set<String> resolveOrganizerRecipients(Contest contest) {
        Set<String> ids = new LinkedHashSet<>();
        if (contest != null && contest.getCreatedById() != null && !contest.getCreatedById().isBlank()) {
            User owner = userRepository.findById(contest.getCreatedById()).orElse(null);
            if (owner != null && "ACTIVE".equalsIgnoreCase(owner.getStatus())) {
                ids.add(owner.getId());
            }
        }
        if (ids.isEmpty()) {
            ids.addAll(findActiveUserIdsByRole(Role.ORGANIZER));
        }
        return ids;
    }

    private Set<String> resolveContestJudges(Contest contest) {
        Set<String> ids = new LinkedHashSet<>();
        if (contest == null) {
            return ids;
        }
        for (JudgeAssignment assignment : assignmentRepository.findByContestId(contest.getId())) {
            if (assignment.getJudgeId() != null && !assignment.getJudgeId().isBlank()) {
                ids.add(assignment.getJudgeId());
            }
        }
        ids.addAll(parseJudgeIdsJson(contest.getJudgeIdsJson()));
        return ids;
    }

    private Set<String> findActiveUserIdsByRole(Role role) {
        return userRepository.findByRoleIn(List.of(role)).stream()
                .filter(u -> "ACTIVE".equalsIgnoreCase(u.getStatus()))
                .map(User::getId)
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private Collection<String> parseJudgeIdsJson(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            List<String> parsed = objectMapper.readValue(json, new TypeReference<List<String>>() {});
            return parsed.stream()
                    .filter(id -> id != null && !id.isBlank())
                    .map(String::trim)
                    .toList();
        } catch (Exception ignored) {
            return List.of();
        }
    }

    private String resolveUserDisplayName(String userId, String fallback) {
        if (userId == null || userId.isBlank()) {
            return fallback;
        }
        return userRepository.findById(userId)
                .map(u -> (u.getName() != null && !u.getName().isBlank()) ? u.getName() : u.getEmail())
                .orElse(fallback);
    }

    private Contest resolveContestByRawId(String rawId) {
        if (rawId == null || rawId.isBlank()) {
            return null;
        }
        try {
            return contestRepository.findById(Long.valueOf(rawId.trim())).orElse(null);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }
}
