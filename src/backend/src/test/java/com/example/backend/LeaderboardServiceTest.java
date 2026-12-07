package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.Mockito.*;

import com.example.backend.dto.LeaderboardEntryResponse;
import com.example.backend.entity.ContestResult;
import com.example.backend.entity.Submission;
import com.example.backend.entity.User;
import com.example.backend.enums.PrizeRank;
import com.example.backend.repository.ContestResultRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.service.LeaderboardService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

@ExtendWith(MockitoExtension.class)
class LeaderboardServiceTest {

    @Mock ContestResultRepository results;
    @Mock SubmissionRepository submissions;
    @Mock UserRepository users;
    LeaderboardService service;

    @BeforeEach
    void init() {
        service = new LeaderboardService(results, submissions, users);
    }

    @Test
    void calculatesPublishedAwardPointsAndReturnsParticipantNames() {
        List<ContestResult> awards = List.of(
                result("s-1", PrizeRank.FIRST),
                result("s-2", PrizeRank.HONORABLE),
                result("s-3", PrizeRank.SECOND));
        List<Submission> submissionRows = List.of(
                submission("s-1", "u-1"),
                submission("s-2", "u-1"),
                submission("s-3", "u-2"));
        List<User> userRows = List.of(
                user("u-1", "Lê Văn A"),
                user("u-2", "Trần Thị B"));
        when(results.findByPrizeRankIsNotNull()).thenReturn(awards);
        when(submissions.findAllById(anyIterable())).thenReturn(submissionRows);
        when(users.findAllById(anyIterable())).thenReturn(userRows);

        List<LeaderboardEntryResponse> leaderboard = service.getTopParticipants(10);

        assertThat(leaderboard).containsExactly(
                new LeaderboardEntryResponse(1, "u-1", "Lê Văn A", 13, 1, 0, 0, 1, 2),
                new LeaderboardEntryResponse(2, "u-2", "Trần Thị B", 7, 0, 1, 0, 0, 1));
    }

    @Test
    void returnsEmptyWithoutLoadingUsersWhenNoAwardsArePublished() {
        when(results.findByPrizeRankIsNotNull()).thenReturn(List.of());

        assertThat(service.getTopParticipants(10)).isEmpty();
        verifyNoInteractions(submissions, users);
    }

    private static ContestResult result(String submissionId, PrizeRank rank) {
        ContestResult result = mock(ContestResult.class);
        when(result.getSubmissionId()).thenReturn(submissionId);
        when(result.getPrizeRank()).thenReturn(rank);
        return result;
    }

    private static Submission submission(String id, String participantId) {
        Submission submission = mock(Submission.class);
        when(submission.getId()).thenReturn(id);
        when(submission.getParticipantId()).thenReturn(participantId);
        return submission;
    }

    private static User user(String id, String name) {
        User user = mock(User.class);
        when(user.getId()).thenReturn(id);
        when(user.getName()).thenReturn(name);
        return user;
    }
}
