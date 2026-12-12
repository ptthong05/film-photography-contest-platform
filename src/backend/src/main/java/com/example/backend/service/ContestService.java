package com.example.backend.service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.dto.ContestRequest;
import com.example.backend.dto.ContestResponse;
import com.example.backend.entity.Category;
import com.example.backend.entity.Contest;
import com.example.backend.enums.ContestStatus;
import com.example.backend.enums.Role;
import com.example.backend.exception.Tv3Exception;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.CategoryRepository;
import com.example.backend.repository.ContestRegistrationRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.SubmissionRepository;

@Service
@Transactional
public class ContestService {

    private final ContestRepository contestRepository;
    private final CategoryRepository categoryRepository;
    private final ContestRegistrationRepository contestRegistrationRepository;
    private final SubmissionRepository submissionRepository;
    private PortalNotificationSyncService portalNotificationSyncService;

    @Autowired(required = false)
    public void setPortalNotificationSyncService(@Lazy PortalNotificationSyncService portalNotificationSyncService) {
        this.portalNotificationSyncService = portalNotificationSyncService;
    }

    public ContestService(
            ContestRepository contestRepository,
            CategoryRepository categoryRepository,
            ContestRegistrationRepository contestRegistrationRepository,
            SubmissionRepository submissionRepository) {
        this.contestRepository = contestRepository;
        this.categoryRepository = categoryRepository;
        this.contestRegistrationRepository = contestRegistrationRepository;
        this.submissionRepository = submissionRepository;
    }

    public List<ContestResponse> getAllContests(ContestStatus status, Long categoryId, String keyword) {
        List<Contest> contests;

        if (keyword != null && !keyword.trim().isEmpty()) {
            contests = contestRepository.findByTitleContainingIgnoreCaseOrderByIdDesc(keyword.trim());
        } else if (status != null) {
            contests = contestRepository.findByStatusOrderByIdDesc(status);
        } else if (categoryId != null) {
            contests = contestRepository.findByCategoryIdOrderByIdDesc(categoryId);
        } else {
            contests = contestRepository.findAllByOrderByIdDesc();
        }

        return contests.stream()
                .map(this::syncStatusAndToResponse)
                .collect(Collectors.toList());
    }

    public ContestResponse getContestById(Long id) {
        Contest contest = contestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cuộc thi với id: " + id));
        return syncStatusAndToResponse(contest);
    }

    public ContestResponse createContest(ContestRequest request, AuthenticatedUser actor) {
        requireOrganizer(actor);
        validateContestDates(request);

        Contest contest = new Contest();
        contest.setCreatedById(actor.id());
        mapRequestToEntity(request, contest);

        ContestStatus computedStatus = calculateRealtimeStatus(request.getStartDate(), request.getEndDate());
        contest.setStatus(request.getStatus() != null ? request.getStatus() : computedStatus);

        Contest saved = contestRepository.save(contest);
        if (portalNotificationSyncService != null) {
            try {
                portalNotificationSyncService.notifyContestCreated(saved);
            } catch (RuntimeException ignored) {
                // Không làm gián đoạn tạo cuộc thi nếu gửi thông báo lỗi
            }
        }
        return toResponse(saved);
    }

    public ContestResponse updateContest(Long id, ContestRequest request, AuthenticatedUser actor) {
        Contest contest = contestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cuộc thi với id: " + id));

        requireManager(contest, actor);
        validateContestDates(request);
        mapRequestToEntity(request, contest);

        if (request.getStatus() != null) {
            contest.setStatus(request.getStatus());
        } else {
            contest.setStatus(calculateRealtimeStatus(contest.getStartDate(), contest.getEndDate()));
        }

        Contest updated = contestRepository.save(contest);
        return toResponse(updated);
    }

    public void deleteContest(Long id, AuthenticatedUser actor) {
        Contest contest = contestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cuộc thi với id: " + id));
        requireManager(contest, actor);
        contestRepository.delete(contest);
    }

    static void requireManager(Contest contest, AuthenticatedUser actor) {
        requireOrganizer(actor);
        if (actor.role() != Role.ADMIN && !actor.id().equals(contest.getCreatedById())) {
            throw new Tv3Exception(403, "Bạn không có quyền quản lý cuộc thi này");
        }
    }

    private static void requireOrganizer(AuthenticatedUser actor) {
        if (actor == null || (actor.role() != Role.ORGANIZER && actor.role() != Role.ADMIN)) {
            throw new Tv3Exception(403, "Bạn không có quyền quản lý cuộc thi");
        }
    }

    private void validateContestDates(ContestRequest request) {
        if (request.getEndDate().isBefore(request.getStartDate())
                || request.getEndDate().isEqual(request.getStartDate())) {
            throw new IllegalArgumentException("Thời gian kết thúc cuộc thi phải sau thời gian bắt đầu");
        }
        if (request.getRegistrationDeadline() != null
                && request.getRegistrationDeadline().isAfter(request.getEndDate())) {
            throw new IllegalArgumentException("Hạn chót đăng ký không được vượt quá thời gian kết thúc cuộc thi");
        }
    }

    private void mapRequestToEntity(ContestRequest request, Contest contest) {
        contest.setTitle(request.getTitle().trim());
        contest.setDescription(request.getDescription());
        contest.setBannerUrl(request.getBannerUrl());
        contest.setOrganizer(request.getOrganizer());
        contest.setStartDate(request.getStartDate());
        contest.setEndDate(request.getEndDate());
        contest.setRegistrationDeadline(request.getRegistrationDeadline());
        contest.setJudgingEndDate(request.getJudgingEndDate());
        contest.setResultsDate(request.getResultsDate());
        contest.setRules(request.getRules());
        contest.setTags(request.getTags());
        contest.setCriteriaJson(request.getCriteriaJson());
        contest.setMaxPhotosPerPerson(
                request.getMaxPhotosPerPerson() != null ? request.getMaxPhotosPerPerson() : 3);
        contest.setPrizesJson(request.getPrizesJson());
        contest.setJudgeIdsJson(request.getJudgeIdsJson());

        if (request.getCategoryId() != null) {
            Category category = categoryRepository.findById(request.getCategoryId())
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy thể loại với id: " + request.getCategoryId()));
            contest.setCategory(category);
        } else {
            contest.setCategory(null);
        }
    }

    private ContestStatus calculateRealtimeStatus(LocalDateTime startDate, LocalDateTime endDate) {
        if (startDate == null || endDate == null) {
            return ContestStatus.UPCOMING;
        }
        LocalDateTime now = LocalDateTime.now();
        if (now.isBefore(startDate)) {
            return ContestStatus.UPCOMING;
        }
        if (now.isAfter(endDate)) {
            return ContestStatus.ENDED;
        }
        return ContestStatus.ACTIVE;
    }

    private ContestResponse syncStatusAndToResponse(Contest contest) {
        ContestStatus realtimeStatus = calculateRealtimeStatus(contest.getStartDate(), contest.getEndDate());
        if (contest.getStatus() != realtimeStatus) {
            contest.setStatus(realtimeStatus);
            contest = contestRepository.save(contest);
        }
        return toResponse(contest);
    }

    private ContestResponse toResponse(Contest contest) {
        ContestResponse response = new ContestResponse();
        response.setId(contest.getId());
        response.setTitle(contest.getTitle());
        response.setDescription(contest.getDescription());
        response.setBannerUrl(contest.getBannerUrl());
        response.setOrganizer(contest.getOrganizer());
        if (contest.getCategory() != null) {
            response.setCategoryId(contest.getCategory().getId());
            response.setCategoryName(contest.getCategory().getName());
        }
        response.setStartDate(contest.getStartDate());
        response.setEndDate(contest.getEndDate());
        response.setRegistrationDeadline(contest.getRegistrationDeadline());
        response.setJudgingEndDate(contest.getJudgingEndDate());
        response.setResultsDate(contest.getResultsDate());
        response.setRules(contest.getRules());
        response.setTags(contest.getTags());
        response.setCriteriaJson(contest.getCriteriaJson());
        response.setMaxPhotosPerPerson(contest.getMaxPhotosPerPerson());
        response.setPrizesJson(contest.getPrizesJson());
        response.setJudgeIdsJson(contest.getJudgeIdsJson());
        response.setStatus(contest.getStatus());
        response.setCreatedById(contest.getCreatedById());
        response.setCreatedAt(contest.getCreatedAt());
        if (contest.getId() != null) {
            response.setParticipantCount((int) contestRegistrationRepository.countByContestId(contest.getId()));
            response.setSubmissionCount((int) submissionRepository.countByContestId(String.valueOf(contest.getId())));
        }
        return response;
    }
}