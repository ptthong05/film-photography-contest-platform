package com.example.backend.service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.dto.RegistrationRequest;
import com.example.backend.dto.RegistrationResponse;
import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestRegistration;
import com.example.backend.enums.ContestStatus;
import com.example.backend.enums.RegistrationStatus;
import com.example.backend.enums.Role;
import com.example.backend.exception.DuplicateResourceException;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.ContestRegistrationRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.security.AuthenticatedUser;

@Service
public class ContestRegistrationService {

    private final ContestRegistrationRepository registrationRepository;
    private final ContestRepository contestRepository;

    public ContestRegistrationService(
            ContestRegistrationRepository registrationRepository,
            ContestRepository contestRepository) {
        this.registrationRepository = registrationRepository;
        this.contestRepository = contestRepository;
    }

    @Transactional
    public RegistrationResponse registerForContest(RegistrationRequest request, AuthenticatedUser actor) {
        requireParticipant(actor);
        Contest contest = findContest(request.getContestId());

        LocalDateTime now = LocalDateTime.now();
        if (contest.getStatus() == ContestStatus.ENDED || now.isAfter(contest.getEndDate())) {
            throw new IllegalArgumentException("Cuộc thi đã kết thúc, không thể đăng ký tham gia");
        }
        if (contest.getRegistrationDeadline() != null && now.isAfter(contest.getRegistrationDeadline())) {
            throw new IllegalArgumentException("Đã quá hạn chót đăng ký tham gia cuộc thi này");
        }
        if (registrationRepository.existsByContestIdAndUserId(contest.getId(), actor.id())) {
            throw new DuplicateResourceException("Bạn đã đăng ký tham gia cuộc thi này trước đó rồi");
        }

        ContestRegistration registration = new ContestRegistration();
        registration.setContest(contest);
        registration.setUserId(actor.id());
        registration.setStatus(RegistrationStatus.PENDING);
        registration.setNote(request.getNote());
        return toResponse(registrationRepository.save(registration));
    }

    @Transactional
    public void cancelRegistration(Long contestId, AuthenticatedUser actor) {
        requireParticipant(actor);
        ContestRegistration registration = registrationRepository
                .findByContestIdAndUserId(contestId, actor.id())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đăng ký của bạn cho cuộc thi này"));
        registrationRepository.delete(registration);
    }

    @Transactional(readOnly = true)
    public List<RegistrationResponse> getRegistrationsByContest(
            Long contestId, RegistrationStatus status, AuthenticatedUser actor) {
        ensureCanManage(findContest(contestId), actor);
        List<ContestRegistration> registrations = status == null
                ? registrationRepository.findByContestId(contestId)
                : registrationRepository.findByContestIdAndStatus(contestId, status);
        return registrations.stream().map(this::toResponse).collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<RegistrationResponse> getRegistrationsByUser(String userId, AuthenticatedUser actor) {
        if (actor == null
                || (actor.role() != Role.ADMIN
                        && (actor.role() != Role.PARTICIPANT || !actor.id().equals(userId)))) {
            throw new AccessDeniedException("Bạn không có quyền xem danh sách đăng ký này");
        }
        return registrationRepository.findByUserId(userId).stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public RegistrationResponse reviewRegistration(
            Long id, RegistrationStatus newStatus, String note, AuthenticatedUser actor) {
        if (newStatus == null || newStatus == RegistrationStatus.PENDING) {
            throw new IllegalArgumentException("Trạng thái xét duyệt phải là APPROVED hoặc REJECTED");
        }

        ContestRegistration registration = registrationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn đăng ký với id: " + id));
        ensureCanManage(registration.getContest(), actor);
        registration.setStatus(newStatus);
        if (note != null) {
            registration.setNote(note);
        }
        registration.setReviewedAt(LocalDateTime.now());
        return toResponse(registrationRepository.save(registration));
    }

    private Contest findContest(Long contestId) {
        return contestRepository.findById(contestId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy cuộc thi với id: " + contestId));
    }

    private static void requireParticipant(AuthenticatedUser actor) {
        if (actor == null || actor.role() != Role.PARTICIPANT) {
            throw new AccessDeniedException("Chỉ thí sinh đã đăng nhập mới có thể quản lý đăng ký của mình");
        }
    }

    private static void ensureCanManage(Contest contest, AuthenticatedUser actor) {
        if (actor == null
                || (actor.role() != Role.ADMIN
                        && (actor.role() != Role.ORGANIZER
                                || contest.getCreatedById() == null
                                || !contest.getCreatedById().equals(actor.id())))) {
            throw new AccessDeniedException("Bạn không có quyền quản lý đăng ký của cuộc thi này");
        }
    }

    private RegistrationResponse toResponse(ContestRegistration registration) {
        RegistrationResponse response = new RegistrationResponse();
        response.setId(registration.getId());
        response.setContestId(registration.getContest().getId());
        response.setContestTitle(registration.getContest().getTitle());
        response.setUserId(registration.getUserId());
        response.setStatus(registration.getStatus());
        response.setNote(registration.getNote());
        response.setRegisteredAt(registration.getRegisteredAt());
        response.setReviewedAt(registration.getReviewedAt());
        return response;
    }
}
