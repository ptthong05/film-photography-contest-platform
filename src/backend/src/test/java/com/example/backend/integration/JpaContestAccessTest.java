package com.example.backend.integration;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.example.backend.entity.Category;
import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestRegistration;
import com.example.backend.enums.RegistrationStatus;
import com.example.backend.enums.Role;
import com.example.backend.exception.Tv3Exception;
import com.example.backend.repository.ContestRepository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.TypedQuery;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

@ExtendWith(MockitoExtension.class)
class JpaContestAccessTest {
    @Mock ContestRepository contests;
    @Mock EntityManager entityManager;
    @Mock TypedQuery<ContestRegistration> registrationQuery;

    JpaContestAccess access;
    Contest contest;
    Instant now = Instant.now();

    @BeforeEach
    void init() {
        access = new JpaContestAccess(contests, entityManager);
        Category category = new Category();
        category.setName("Đường phố");
        contest = new Contest();
        contest.setId(1L);
        contest.setCreatedById("org-1");
        contest.setCategory(category);
        contest.setStartDate(LocalDateTime.now().minusDays(1));
        contest.setEndDate(LocalDateTime.now().plusDays(1));
        contest.setRegistrationDeadline(LocalDateTime.now().plusDays(1));
        contest.setMaxPhotosPerPerson(3);
        lenient()
                .when(entityManager.find(Contest.class, 1L, LockModeType.PESSIMISTIC_WRITE))
                .thenReturn(contest);
        lenient()
                .when(entityManager.createQuery(anyString(), eq(ContestRegistration.class)))
                .thenReturn(registrationQuery);
        lenient().when(registrationQuery.setParameter(anyString(), any())).thenReturn(registrationQuery);
        lenient().when(registrationQuery.setLockMode(any())).thenReturn(registrationQuery);
    }

    private void registrationReturns(RegistrationStatus status) {
        ContestRegistration registration = new ContestRegistration();
        registration.setContest(contest);
        registration.setUserId("participant-1");
        registration.setStatus(status);
        lenient().when(registrationQuery.getResultList()).thenReturn(List.of(registration));
    }

    @Test
    void lockParticipationReturnsLimitForApprovedRegistration() {
        registrationReturns(RegistrationStatus.APPROVED);
        assertThat(access.lockParticipation("1", "participant-1", "Đường phố", now)).isEqualTo(3);
    }

    @Test
    void lockParticipationRejectsPendingRegistration() {
        // Fail-able input: registration exists but is only PENDING — adapter must not
        // fabricate an approval; without the status check this returns the limit instead.
        registrationReturns(RegistrationStatus.PENDING);
        assertThatThrownBy(() -> access.lockParticipation("1", "participant-1", "Đường phố", now))
                .isInstanceOf(Tv3Exception.class)
                .hasMessageContaining("đăng ký");
    }

    @Test
    void lockParticipationRejectsMissingRegistration() {
        lenient().when(registrationQuery.getResultList()).thenReturn(List.of());
        assertThatThrownBy(() -> access.lockParticipation("1", "participant-1", "Đường phố", now))
                .isInstanceOf(Tv3Exception.class)
                .hasMessageContaining("đăng ký");
    }

    @Test
    void lockParticipationRejectsAfterEndDate() {
        registrationReturns(RegistrationStatus.APPROVED);
        contest.setEndDate(LocalDateTime.now().minusHours(1));
        assertThatThrownBy(() -> access.lockParticipation("1", "participant-1", "Đường phố", now))
                .isInstanceOf(Tv3Exception.class)
                .hasMessageContaining("Quá hạn");
    }

    @Test
    void lockParticipationRejectsCategoryOutsideContest() {
        registrationReturns(RegistrationStatus.APPROVED);
        assertThatThrownBy(() -> access.lockParticipation("1", "participant-1", "Chân dung", now))
                .isInstanceOf(Tv3Exception.class)
                .hasMessageContaining("Thể loại");
    }

    @Test
    void lockParticipationRejectsNonNumericContestId() {
        assertThatThrownBy(() -> access.lockParticipation("contest", "participant-1", "Đường phố", now))
                .isInstanceOf(Tv3Exception.class)
                .hasMessageContaining("Không tìm thấy cuộc thi");
    }

    @Test
    void lockManagementAllowsAdminForAnyContest() {
        assertThatCode(() -> access.lockManagement("1", new Actor("admin-1", Role.ADMIN)))
                .doesNotThrowAnyException();
    }

    @Test
    void lockManagementAllowsOwningOrganizer() {
        assertThatCode(() -> access.lockManagement("1", new Actor("org-1", Role.ORGANIZER)))
                .doesNotThrowAnyException();
    }

    @Test
    void lockManagementRejectsOrganizerWhoDoesNotOwnContest() {
        // Fail-able input: organizer of another contest — without the ownership check
        // this would silently pass and expose AI results of someone else's contest.
        assertThatThrownBy(() -> access.lockManagement("1", new Actor("org-2", Role.ORGANIZER)))
                .isInstanceOf(Tv3Exception.class)
                .hasMessageContaining("quyền quản lý");
    }

    @Test
    void managedContestIdsReturnsOnlyOwnContestsForOrganizer() {
        Contest other = new Contest();
        other.setId(2L);
        when(contests.findByCreatedById("org-1")).thenReturn(List.of(contest));
        assertThat(access.managedContestIds(new Actor("org-1", Role.ORGANIZER)))
                .containsExactly("1");
        assertThat(other.getId()).isEqualTo(2L);
    }

    @Test
    void managedContestIdsReturnsAllContestsForAdmin() {
        Contest other = new Contest();
        other.setId(2L);
        when(contests.findAll()).thenReturn(List.of(contest, other));
        assertThat(access.managedContestIds(new Actor("admin-1", Role.ADMIN)))
                .containsExactlyInAnyOrder("1", "2");
    }

    @Test
    void lockEditableContestRejectsEndedContest() {
        contest.setEndDate(LocalDateTime.now().minusHours(1));
        assertThatThrownBy(() -> access.lockEditableContest("1", "participant-1", now))
                .isInstanceOf(Tv3Exception.class)
                .hasMessageContaining("kết thúc");
    }
}
