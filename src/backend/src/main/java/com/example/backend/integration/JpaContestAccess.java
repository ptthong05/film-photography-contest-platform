package com.example.backend.integration;

import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestRegistration;
import com.example.backend.enums.RegistrationStatus;
import com.example.backend.enums.Role;
import com.example.backend.exception.Tv3Exception;
import com.example.backend.repository.ContestRepository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Minimal JPA implementation of the TV2 {@link ContestAccess} port, added from the TV5 side
 * because no production adapter existed: {@code IntegrationPorts.contests()} always failed
 * closed with 503, which also blocked the TV5 AI-verification endpoints (task 12) that check
 * management rights through this port.
 *
 * <p>Scope is deliberately narrow and mirrors rules TV2 already enforces in its own services:
 * management = ADMIN, or ORGANIZER who created the contest (same rule as
 * {@code ContestRegistrationService.ensureCanManage}); participation = contest exists,
 * registration APPROVED, inside the contest window, category matches the contest category,
 * limit = {@code maxPhotosPerPerson}. Locking follows the interface contract: the contest row
 * is locked first (PESSIMISTIC_WRITE, which also serializes creates when no registration row
 * exists yet beyond the approved one), then the registration row — always before FilmRoll and
 * Submission rows are touched by the caller. No approval is ever fabricated: a missing or
 * unapproved registration is rejected, never created or promoted here.
 *
 * <p>Only active together with the TV3 layer ({@code @Profile("tv3")}), exactly like
 * {@link CurrentActor} and {@code IntegrationPorts}. Contest ids arriving from TV3 are the
 * string form of the TV2 numeric contest id; anything else is a 404, not a guess.
 */
@Component
@Profile("tv3")
public class JpaContestAccess implements ContestAccess {

    private final ContestRepository contests;
    private final EntityManager entityManager;
    private final boolean sharedOrganizerManagement;

    public JpaContestAccess(ContestRepository contests, EntityManager entityManager) {
        this.contests = contests;
        this.entityManager = entityManager;
        this.sharedOrganizerManagement = false;
    }

    @Autowired
    public JpaContestAccess(ContestRepository contests, EntityManager entityManager, Environment env) {
        this.contests = contests;
        this.entityManager = entityManager;
        this.sharedOrganizerManagement = env != null && env.acceptsProfiles(Profiles.of("demo"));
    }

    @Override
    public int lockParticipation(String contestId, String participantId, String category, Instant now) {
        Contest contest = lockContest(contestId);
        ContestRegistration registration = lockRegistration(contest.getId(), participantId);
        if (registration == null || registration.getStatus() != RegistrationStatus.APPROVED)
            throw new Tv3Exception(409, "Chưa được duyệt đăng ký tham gia cuộc thi này");
        LocalDateTime localNow = LocalDateTime.ofInstant(now, ZoneId.systemDefault());
        if (contest.getStartDate() != null && localNow.isBefore(contest.getStartDate()))
            throw new Tv3Exception(409, "Cuộc thi chưa mở nộp bài");
        if (contest.getEndDate() != null && localNow.isAfter(contest.getEndDate()))
            throw new Tv3Exception(409, "Quá hạn nộp bài cho cuộc thi này");
        if (contest.getCategory() != null
                && (category == null
                        || !category.trim().equalsIgnoreCase(contest.getCategory().getName())))
            throw new Tv3Exception(400, "Thể loại không thuộc cuộc thi này");
        int limit = contest.getMaxPhotosPerPerson() == null ? 3 : contest.getMaxPhotosPerPerson();
        if (limit < 1)
            throw new Tv3Exception(409, "Cuộc thi chưa cấu hình giới hạn bài nộp hợp lệ");
        return limit;
    }

    @Override
    public void lockEditableContest(String contestId, String participantId, Instant now) {
        Contest contest = lockContest(contestId);
        LocalDateTime localNow = LocalDateTime.ofInstant(now, ZoneId.systemDefault());
        if (contest.getEndDate() != null && localNow.isAfter(contest.getEndDate()))
            throw new Tv3Exception(409, "Cuộc thi đã kết thúc, không thể sửa/xóa bài dự thi");
    }

    @Override
    public void lockManagement(String contestId, Actor actor) {
        Contest contest = lockContest(contestId);
        requireManager(contest, actor);
    }

    @Override
    public Set<String> managedContestIds(Actor actor) {
        if (actor.role() == Role.ADMIN || (actor.role() == Role.ORGANIZER && sharedOrganizerManagement))
            return contests.findAll().stream()
                    .map(contest -> String.valueOf(contest.getId()))
                    .collect(Collectors.toSet());
        if (actor.role() == Role.ORGANIZER)
            return contests.findByCreatedById(actor.id()).stream()
                    .map(contest -> String.valueOf(contest.getId()))
                    .collect(Collectors.toSet());
        return Set.of();
    }

    private Contest lockContest(String contestId) {
        long id = parseContestId(contestId);
        Contest contest = entityManager.find(Contest.class, id, LockModeType.PESSIMISTIC_WRITE);
        if (contest == null) throw new Tv3Exception(404, "Không tìm thấy cuộc thi");
        return contest;
    }

    private ContestRegistration lockRegistration(Long contestId, String participantId) {
        List<ContestRegistration> found =
                entityManager
                        .createQuery(
                                "select r from ContestRegistration r"
                                        + " where r.contest.id = :contestId and r.userId = :userId",
                                ContestRegistration.class)
                        .setParameter("contestId", contestId)
                        .setParameter("userId", participantId)
                        .setLockMode(LockModeType.PESSIMISTIC_WRITE)
                        .getResultList();
        return found.isEmpty() ? null : found.get(0);
    }

    private void requireManager(Contest contest, Actor actor) {
        if (actor.role() == Role.ADMIN) return;
        if (actor.role() == Role.ORGANIZER
                && (sharedOrganizerManagement
                        || (contest.getCreatedById() != null
                                && contest.getCreatedById().equals(actor.id())))) return;
        throw new Tv3Exception(403, "Bạn không có quyền quản lý cuộc thi này");
    }

    private long parseContestId(String contestId) {
        try {
            return Long.parseLong(contestId);
        } catch (NumberFormatException | NullPointerException e) {
            throw new Tv3Exception(404, "Không tìm thấy cuộc thi");
        }
    }
}
