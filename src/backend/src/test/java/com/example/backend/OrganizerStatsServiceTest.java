package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

import com.example.backend.dto.OrganizerStatsResponse;
import com.example.backend.entity.Contest;
import com.example.backend.enums.ContestStatus;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.service.OrganizerStatsService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

@ExtendWith(MockitoExtension.class)
class OrganizerStatsServiceTest {

    @Mock ContestRepository contests;
    @Mock SubmissionRepository submissions;
    OrganizerStatsService service;

    @BeforeEach
    void init() {
        service = new OrganizerStatsService(contests, submissions);
    }

    @Test
    void countsOnlyContestsAndSubmissionsOwnedByTheOrganizer() {
        Contest first = new Contest();
        first.setId(11L);
        Contest second = new Contest();
        second.setId(12L);
        List<String> contestIds = List.of("11", "12");
        when(contests.findByCreatedById("organizer-1")).thenReturn(List.of(first, second));
        when(contests.countByCreatedByIdAndStatus("organizer-1", ContestStatus.UPCOMING)).thenReturn(1L);
        when(contests.countByCreatedByIdAndStatus("organizer-1", ContestStatus.ACTIVE)).thenReturn(1L);
        when(contests.countByCreatedByIdAndStatus("organizer-1", ContestStatus.ENDED)).thenReturn(0L);
        when(submissions.countByContestIdIn(contestIds)).thenReturn(7L);
        when(submissions.countByContestIdInAndStatus(contestIds, SubmissionStatus.PENDING)).thenReturn(2L);
        when(submissions.countByContestIdInAndStatus(contestIds, SubmissionStatus.VERIFIED)).thenReturn(4L);
        when(submissions.countByContestIdInAndStatus(contestIds, SubmissionStatus.REJECTED)).thenReturn(1L);

        assertThat(service.getStats("organizer-1"))
                .isEqualTo(new OrganizerStatsResponse(2, 1, 1, 0, 7, 2, 4, 1));
    }

    @Test
    void returnsZeroStatsWithoutQueryingSubmissionsWhenOrganizerHasNoContests() {
        when(contests.findByCreatedById("organizer-1")).thenReturn(List.of());

        assertThat(service.getStats("organizer-1"))
                .isEqualTo(new OrganizerStatsResponse(0, 0, 0, 0, 0, 0, 0, 0));
        verifyNoInteractions(submissions);
    }
}
