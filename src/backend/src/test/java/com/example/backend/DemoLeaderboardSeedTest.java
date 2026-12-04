package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import com.example.backend.config.DemoContestSeeder;
import com.example.backend.dto.LeaderboardEntryResponse;
import com.example.backend.entity.ActivityLog;
import com.example.backend.entity.AiAnalysisResult;
import com.example.backend.entity.Category;
import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestResult;
import com.example.backend.entity.Submission;
import com.example.backend.entity.User;
import com.example.backend.enums.AiAnalysisStatus;
import com.example.backend.repository.ActivityLogRepository;
import com.example.backend.repository.AiAnalysisResultRepository;
import com.example.backend.repository.CategoryRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.ContestResultRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.service.LeaderboardService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Chứng minh dữ liệu mẫu của DemoContestSeeder làm Leaderboard có dữ liệu thật:
 * nếu bỏ phần seed kết quả trong seeder, cả hai test này đều fail (Leaderboard rỗng).
 * Repository được giả lập bằng map trong bộ nhớ, cùng phong cách DemoSeederIdempotencyTest.
 */
@ExtendWith(MockitoExtension.class)
class DemoLeaderboardSeedTest {

    @Mock CategoryRepository categories;
    @Mock ContestRepository contests;
    @Mock UserRepository users;
    @Mock SubmissionRepository submissions;
    @Mock ContestResultRepository contestResults;
    @Mock AiAnalysisResultRepository aiAnalysisResults;
    @Mock ActivityLogRepository activityLogs;

    final Map<String, Category> savedCategories = new HashMap<>();
    final Map<String, Contest> savedContests = new HashMap<>();
    final Map<String, User> usersByEmail = new HashMap<>();
    final Map<String, User> usersById = new HashMap<>();
    final Map<String, Submission> savedSubmissions = new HashMap<>();
    final Map<String, ContestResult> savedResults = new HashMap<>();
    final Map<String, AiAnalysisResult> savedAnalyses = new HashMap<>();
    final Map<String, ActivityLog> savedLogs = new HashMap<>();
    final AtomicLong nextContestId = new AtomicLong(1);

    @BeforeEach
    void configureRepositories() {
        addUser("u-publisher", "Phạm Thị Dung", "phamthidung@example.com");
        addUser("u-quan", "Trần Minh Quân", "quantran@gmail.com");
        addUser("u-ha", "Lê Thu Hà", "ha.le@gmail.com");
        addUser("u-nam", "Nguyễn Hoàng Nam", "nam.ng@gmail.com");
        addUser("u-duc", "Đỗ Minh Đức", "duc.dm@gmail.com");
        addUser("u-binh", "Hồ Thanh Bình", "thanhbinh.photo@filmcontest.vn");

        when(categories.existsByNameIgnoreCase(anyString())).thenAnswer(invocation ->
                savedCategories.containsKey(normalize(invocation.getArgument(0))));
        when(categories.findByNameIgnoreCase(anyString())).thenAnswer(invocation ->
                Optional.ofNullable(savedCategories.get(normalize(invocation.getArgument(0)))));
        when(categories.save(any(Category.class))).thenAnswer(invocation -> {
            Category category = invocation.getArgument(0);
            savedCategories.put(normalize(category.getName()), category);
            return category;
        });
        when(contests.findByTitleIgnoreCase(anyString())).thenAnswer(invocation ->
                Optional.ofNullable(savedContests.get(normalize(invocation.getArgument(0)))));
        when(contests.save(any(Contest.class))).thenAnswer(invocation -> {
            Contest contest = invocation.getArgument(0);
            if (contest.getId() == null) {
                contest.setId(nextContestId.getAndIncrement());
            }
            savedContests.put(normalize(contest.getTitle()), contest);
            return contest;
        });
        when(users.findByEmail(anyString())).thenAnswer(invocation ->
                Optional.ofNullable(usersByEmail.get(normalize(invocation.getArgument(0)))));
        when(users.findAllById(anyIterable())).thenAnswer(invocation -> {
            Set<String> ids = idSet(invocation.getArgument(0));
            return usersById.values().stream().filter(user -> ids.contains(user.getId())).toList();
        });
        when(submissions.save(any(Submission.class))).thenAnswer(invocation -> {
            Submission submission = invocation.getArgument(0);
            savedSubmissions.put(submission.getId(), submission);
            return submission;
        });
        when(submissions.findAllById(anyIterable())).thenAnswer(invocation -> {
            Set<String> ids = idSet(invocation.getArgument(0));
            return savedSubmissions.values().stream().filter(s -> ids.contains(s.getId())).toList();
        });
        when(contestResults.existsByContestId(anyLong())).thenAnswer(invocation -> {
            Long contestId = invocation.getArgument(0);
            return savedResults.values().stream().anyMatch(r -> contestId.equals(r.getContestId()));
        });
        when(contestResults.saveAll(anyIterable())).thenAnswer(invocation -> {
            Iterable<ContestResult> toSave = invocation.getArgument(0);
            toSave.forEach(result -> savedResults.put(result.getId(), result));
            return List.copyOf(savedResults.values());
        });
        when(contestResults.findByPrizeRankIsNotNull()).thenAnswer(invocation ->
                savedResults.values().stream().filter(r -> r.getPrizeRank() != null).toList());
        when(aiAnalysisResults.findTopBySubmissionIdOrderByCheckedAtDesc(anyString())).thenAnswer(invocation -> {
            String submissionId = invocation.getArgument(0);
            return savedAnalyses.values().stream()
                    .filter(a -> submissionId.equals(a.getSubmissionId()))
                    .findFirst();
        });
        when(aiAnalysisResults.save(any(AiAnalysisResult.class))).thenAnswer(invocation -> {
            AiAnalysisResult analysis = invocation.getArgument(0);
            savedAnalyses.put(analysis.getId(), analysis);
            return analysis;
        });
        when(activityLogs.save(any(ActivityLog.class))).thenAnswer(invocation -> {
            ActivityLog log = invocation.getArgument(0);
            savedLogs.put(log.getId(), log);
            return log;
        });
    }

    @Test
    void seedingTwiceStaysIdempotentAndLeaderboardShowsSeededAwardsInPointOrder() {
        DemoContestSeeder seeder = new DemoContestSeeder(categories, contests, users, submissions, contestResults, aiAnalysisResults, activityLogs);
        seeder.run();
        seeder.run();

        // 5 bài mẫu + 5 kết quả công bố cho "Stories in 35mm", chạy lặp không tạo trùng.
        assertThat(savedSubmissions).hasSize(5);
        assertThat(savedResults).hasSize(5);

        // Mỗi bài có 1 kết quả phân tích AI mẫu COMPLETED để panel ai-stats/ai-analytics có số liệu;
        // đúng 1 bài gắn cờ trùng lặp, aiGeneratedFlag luôn null (module chỉ trả điểm nghi ngờ).
        assertThat(savedAnalyses).hasSize(5);
        assertThat(savedAnalyses.values()).allSatisfy(analysis -> {
            assertThat(analysis.getStatus()).isEqualTo(AiAnalysisStatus.COMPLETED);
            assertThat(analysis.getAiGeneratedFlag()).isNull();
            assertThat(analysis.getAiDetectionScore()).isNotNull();
        });
        assertThat(savedAnalyses.values().stream().filter(a -> Boolean.TRUE.equals(a.getDuplicateFlag())).count())
                .isEqualTo(1);

        // Đúng 1 dòng log công bố kết quả như luồng publish thật, chạy lặp không nhân đôi.
        assertThat(savedLogs).hasSize(1);
        assertThat(savedLogs.values().iterator().next().getAction()).isEqualTo("RESULTS_PUBLISHED");

        List<LeaderboardEntryResponse> leaderboard =
                new LeaderboardService(contestResults, submissions, users).getTopParticipants(10);

        // Bài thứ 5 công bố nhưng không đạt giải nên không xuất hiện; điểm Nhất 10 / Nhì 7 / Ba 5 / KK 3.
        assertThat(leaderboard).containsExactly(
                new LeaderboardEntryResponse(1, userId("quantran@gmail.com"), "Trần Minh Quân", 10, 1, 0, 0, 0, 1),
                new LeaderboardEntryResponse(2, userId("ha.le@gmail.com"), "Lê Thu Hà", 7, 0, 1, 0, 0, 1),
                new LeaderboardEntryResponse(3, userId("nam.ng@gmail.com"), "Nguyễn Hoàng Nam", 5, 0, 0, 1, 0, 1),
                new LeaderboardEntryResponse(4, userId("duc.dm@gmail.com"), "Đỗ Minh Đức", 3, 0, 0, 0, 1, 1));
    }

    @Test
    void leaderboardIsEmptyBeforeSeedingAndPopulatedAfter() {
        LeaderboardService leaderboardService = new LeaderboardService(contestResults, submissions, users);
        assertThat(leaderboardService.getTopParticipants(10)).isEmpty();

        new DemoContestSeeder(categories, contests, users, submissions, contestResults, aiAnalysisResults, activityLogs).run();

        assertThat(leaderboardService.getTopParticipants(10))
                .hasSize(4)
                .first()
                .extracting(LeaderboardEntryResponse::participantName, LeaderboardEntryResponse::totalPoints)
                .containsExactly("Trần Minh Quân", 10);
    }

    private void addUser(String id, String name, String email) {
        User user = new User();
        user.setId(id);
        user.setName(name);
        user.setEmail(email);
        usersByEmail.put(normalize(email), user);
        usersById.put(user.getId(), user);
    }

    private String userId(String email) {
        return usersByEmail.get(normalize(email)).getId();
    }

    private static Set<String> idSet(Iterable<?> ids) {
        Set<String> result = new HashSet<>();
        ids.forEach(id -> result.add(String.valueOf(id)));
        return result;
    }

    private static String normalize(String value) {
        return value.toLowerCase(Locale.ROOT);
    }
}
