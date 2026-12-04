package com.example.backend.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.dto.LeaderboardEntryResponse;
import com.example.backend.entity.ContestResult;
import com.example.backend.entity.Submission;
import com.example.backend.entity.User;
import com.example.backend.enums.PrizeRank;
import com.example.backend.repository.ContestResultRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;

/** Public leaderboard based only on results formally published by organizers. */
@Service
public class LeaderboardService {

    /* Explicit event points: 1st=10, 2nd=7, 3rd=5, honorable mention=3. */
    private static final Map<PrizeRank, Integer> POINTS = Map.of(
            PrizeRank.FIRST, 10,
            PrizeRank.SECOND, 7,
            PrizeRank.THIRD, 5,
            PrizeRank.HONORABLE, 3);

    private final ContestResultRepository resultRepository;
    private final SubmissionRepository submissionRepository;
    private final UserRepository userRepository;

    public LeaderboardService(
            ContestResultRepository resultRepository,
            SubmissionRepository submissionRepository,
            UserRepository userRepository) {
        this.resultRepository = resultRepository;
        this.submissionRepository = submissionRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<LeaderboardEntryResponse> getTopParticipants(int limit) {
        List<ContestResult> awardedResults = resultRepository.findByPrizeRankIsNotNull();
        if (awardedResults.isEmpty()) {
            return List.of();
        }

        Set<String> submissionIds = awardedResults.stream()
                .map(ContestResult::getSubmissionId)
                .collect(Collectors.toSet());
        Map<String, Submission> submissionsById = submissionRepository.findAllById(submissionIds).stream()
                .collect(Collectors.toMap(Submission::getId, submission -> submission));

        Map<String, ParticipantPoints> pointsByParticipant = new HashMap<>();
        for (ContestResult result : awardedResults) {
            Submission submission = submissionsById.get(result.getSubmissionId());
            if (submission == null || result.getPrizeRank() == null) {
                continue;
            }
            ParticipantPoints points = pointsByParticipant.computeIfAbsent(
                    submission.getParticipantId(), ignored -> new ParticipantPoints());
            points.add(result.getPrizeRank());
        }

        Map<String, User> usersById = userRepository.findAllById(pointsByParticipant.keySet()).stream()
                .collect(Collectors.toMap(User::getId, user -> user));

        List<LeaderboardEntryResponse> ordered = new ArrayList<>();
        pointsByParticipant.forEach((participantId, points) -> {
            User user = usersById.get(participantId);
            if (user != null) {
                ordered.add(new LeaderboardEntryResponse(
                        0,
                        user.getId(),
                        user.getName(),
                        points.totalPoints,
                        points.first,
                        points.second,
                        points.third,
                        points.honorable,
                        points.totalAwards()));
            }
        });

        ordered.sort(Comparator.comparingInt(LeaderboardEntryResponse::totalPoints).reversed()
                .thenComparing(Comparator.comparingInt(LeaderboardEntryResponse::firstAwards).reversed())
                .thenComparing(Comparator.comparingInt(LeaderboardEntryResponse::secondAwards).reversed())
                .thenComparing(Comparator.comparingInt(LeaderboardEntryResponse::thirdAwards).reversed())
                .thenComparing(Comparator.comparingInt(LeaderboardEntryResponse::honorableAwards).reversed())
                .thenComparing(LeaderboardEntryResponse::participantName, String.CASE_INSENSITIVE_ORDER)
                .thenComparing(LeaderboardEntryResponse::participantId));

        List<LeaderboardEntryResponse> topParticipants = new ArrayList<>();
        for (int index = 0; index < Math.min(limit, ordered.size()); index++) {
            LeaderboardEntryResponse entry = ordered.get(index);
            topParticipants.add(new LeaderboardEntryResponse(
                    index + 1,
                    entry.participantId(),
                    entry.participantName(),
                    entry.totalPoints(),
                    entry.firstAwards(),
                    entry.secondAwards(),
                    entry.thirdAwards(),
                    entry.honorableAwards(),
                    entry.totalAwards()));
        }
        return List.copyOf(topParticipants);
    }

    private static final class ParticipantPoints {
        private int totalPoints;
        private int first;
        private int second;
        private int third;
        private int honorable;

        private void add(PrizeRank rank) {
            totalPoints += POINTS.getOrDefault(rank, 0);
            switch (rank) {
                case FIRST -> first++;
                case SECOND -> second++;
                case THIRD -> third++;
                case HONORABLE -> honorable++;
            }
        }

        private int totalAwards() {
            return first + second + third + honorable;
        }
    }
}
