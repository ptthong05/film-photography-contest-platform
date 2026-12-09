package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.backend.dto.AssignmentRequest;
import com.example.backend.dto.ContestScoringResponse;
import com.example.backend.dto.EvaluationRequest;
import com.example.backend.dto.JudgingCriteriaRequest;
import com.example.backend.dto.JudgingCriterionRequest;
import com.example.backend.dto.JudgingCriterionResponse;
import com.example.backend.dto.PrizeStructureRequest;
import com.example.backend.dto.PublishResultsRequest;
import com.example.backend.dto.ScoringEntryResponse;
import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestResult;
import com.example.backend.entity.Evaluation;
import com.example.backend.entity.ResultPublication;
import com.example.backend.entity.Round;
import com.example.backend.entity.Submission;
import com.example.backend.entity.User;
import com.example.backend.entity.embedded.CriterionScore;
import com.example.backend.enums.PrizeRank;
import com.example.backend.enums.PublicationStatus;
import com.example.backend.enums.Role;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.enums.TieBreakRule;
import com.example.backend.exception.ConflictException;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.ContestResultRepository;
import com.example.backend.repository.EvaluationAuditRepository;
import com.example.backend.repository.EvaluationRepository;
import com.example.backend.repository.ResultPublicationRepository;
import com.example.backend.repository.RoundRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.AssignmentService;
import com.example.backend.service.JudgeService;
import com.example.backend.service.JudgingCriterionService;
import com.example.backend.service.ResultService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.test.context.TestPropertySource;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

/**
 * Kiểm thử chấm đồng thời trên MySQL thật (task Kiểm thử chấm đồng thời): nhiều giám khảo chấm cùng lúc, một giám khảo
 * bấm lưu hai lần, hai lần lưu đè cùng phiếu, hai lần công bố cùng lúc, tính điểm và đồng hạng.
 * <p>
 * Chạy trên database riêng (tạo rồi xóa, không đụng dữ liệu dev):
 * <pre>
 * JUDGING_TEST_MYSQL_URL="jdbc:mysql://localhost:3308/film_contest_judging_it?createDatabaseIfNotExist=true&amp;useSSL=false&amp;allowPublicKeyRetrieval=true&amp;serverTimezone=Asia/Ho_Chi_Minh" mvn test -Dtest=ConcurrentJudgingIT
 * </pre>
 */
@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=${JUDGING_TEST_MYSQL_URL:jdbc:mysql://localhost:3308/film_contest_judging_it}",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.show-sql=false"
})
@EnabledIfEnvironmentVariable(named = "JUDGING_TEST_MYSQL_URL", matches = ".+")
class ConcurrentJudgingIT {

    @Autowired JudgeService judgeService;
    @Autowired AssignmentService assignmentService;
    @Autowired JudgingCriterionService criterionService;
    @Autowired ResultService resultService;
    @Autowired UserRepository users;
    @Autowired ContestRepository contests;
    @Autowired RoundRepository rounds;
    @Autowired SubmissionRepository submissions;
    @Autowired EvaluationRepository evaluations;
    @Autowired EvaluationAuditRepository audits;
    @Autowired ResultPublicationRepository publications;
    @Autowired ContestResultRepository results;

    AuthenticatedUser organizer;
    List<User> judges;
    Contest contest;
    List<Submission> entries;
    List<JudgingCriterionResponse> criteria;

    @BeforeEach
    void setUp() {
        String run = UUID.randomUUID().toString().substring(0, 8);
        User organizerUser = users.save(user("Ban tổ chức " + run, "org-" + run + "@it.local", Role.ORGANIZER));
        organizer = new AuthenticatedUser(organizerUser.getId(), organizerUser.getEmail(), Role.ORGANIZER);
        judges = List.of(
                users.save(user("Giám khảo A " + run, "judge-a-" + run + "@it.local", Role.JUDGE)),
                users.save(user("Giám khảo B " + run, "judge-b-" + run + "@it.local", Role.JUDGE)),
                users.save(user("Giám khảo C " + run, "judge-c-" + run + "@it.local", Role.JUDGE)));
        User participant = users.save(user("Thí sinh " + run, "participant-" + run + "@it.local", Role.PARTICIPANT));

        Contest value = new Contest();
        value.setTitle("Cuộc thi kiểm thử " + run);
        value.setStartDate(LocalDateTime.now().minusDays(10));
        value.setEndDate(LocalDateTime.now().plusDays(10));
        contest = contests.save(value);
        Round round = new Round();
        round.setContest(contest);
        round.setName("Vòng chung khảo");
        round.setRoundOrder(1);
        round.setStartDate(LocalDateTime.now().minusDays(1));
        round.setEndDate(LocalDateTime.now().plusDays(5));
        rounds.save(round);

        criteria = criterionService.replace(contest.getId(), new JudgingCriteriaRequest(List.of(
                new JudgingCriterionRequest("Bố cục", null, 10, 60),
                new JudgingCriterionRequest("Kỹ thuật phim", null, 10, 40))));
        entries = new ArrayList<>();
        for (String title : List.of("Ngõ nhỏ", "Chợ sớm", "Hoàng hôn")) {
            Submission submission = new Submission();
            submission.setContestId(String.valueOf(contest.getId()));
            submission.setParticipantId(participant.getId());
            submission.setTitle(title);
            submission.setCategory("Đường phố");
            submission.setImageUrl("https://picsum.photos/seed/" + run + title.length() + "/800/600");
            submission.setImagePublicId("it/" + run + "/" + title.length());
            submission.setStatus(SubmissionStatus.VERIFIED);
            entries.add(submissions.save(submission));
        }
        List<String> ids = entries.stream().map(Submission::getId).toList();
        for (User judge : judges) {
            assignmentService.assign(new AssignmentRequest(String.valueOf(contest.getId()), null, judge.getId(), ids, null, null), organizer);
        }
    }

    @Test
    void threeJudgesFinalizeTheSameSubmissionAtOnce() throws Exception {
        Submission target = entries.get(0);
        List<Outcome> outcomes = runTogether(judges.stream()
                .map(judge -> (Callable<Object>) () -> judgeService.saveEvaluation(judge.getId(), target.getId(), finalScores(8, 7)))
                .toList());

        assertThat(outcomes).allMatch(Outcome::ok);
        List<Evaluation> stored = evaluations.findByContestId(contest.getId()).stream()
                .filter(item -> item.getSubmissionId().equals(target.getId()))
                .toList();
        assertThat(stored).hasSize(3).allMatch(item -> item.getTotalScore() == 7.6);
        ScoringEntryResponse entry = resultService.getScoring(contest.getId()).entries().stream()
                .filter(item -> item.submission().id().equals(target.getId())).findFirst().orElseThrow();
        assertThat(entry.averageScore()).isEqualTo(7.6);
        assertThat(entry.finalizedCount()).isEqualTo(3);
    }

    @Test
    void sameJudgeSavingTwiceAtOnceKeepsOneEvaluation() throws Exception {
        User judge = judges.get(0);
        Submission target = entries.get(1);
        List<Outcome> outcomes = runTogether(List.of(
                () -> judgeService.saveEvaluation(judge.getId(), target.getId(), draftScores(6)),
                () -> judgeService.saveEvaluation(judge.getId(), target.getId(), draftScores(7))));

        long rows = evaluations.findByContestId(contest.getId()).stream()
                .filter(item -> item.getSubmissionId().equals(target.getId()) && item.getJudgeId().equals(judge.getId()))
                .count();
        assertThat(rows).isEqualTo(1);
        // Lần lưu thua (nếu có) phải là lỗi xung đột được map sang 409, không phải lỗi khác
        assertThat(outcomes).allMatch(item -> item.ok() || item.isWriteConflict());
        long savedAudits = audits.findByContestIdOrderByCreatedAtDesc(contest.getId()).stream()
                .filter(item -> item.getSubmissionId().equals(target.getId())).count();
        assertThat(savedAudits).isEqualTo(outcomes.stream().filter(Outcome::ok).count());
    }

    @Test
    void concurrentEditsOfOneDraftNeverLoseTheVersionCheck() throws Exception {
        User judge = judges.get(1);
        Submission target = entries.get(2);
        Long roundId = rounds.findByContestIdOrderByRoundOrderAsc(contest.getId()).get(0).getId();
        judgeService.saveEvaluation(judge.getId(), target.getId(), draftScores(5));
        Evaluation initial = evaluations.findBySubmissionIdAndRoundIdAndJudgeId(target.getId(), roundId, judge.getId()).orElseThrow();
        long initialVersion = initial.getVersion();

        List<Double> attempted = List.of(6.0, 9.0, 8.0);
        List<Outcome> outcomes = runTogether(attempted.stream()
                .map(score -> (Callable<Object>) () -> judgeService.saveEvaluation(judge.getId(), target.getId(), draftScores(score)))
                .toList());

        assertThat(outcomes).anyMatch(Outcome::ok);
        assertThat(outcomes).allMatch(item -> item.ok() || item.isWriteConflict());
        long wins = outcomes.stream().filter(Outcome::ok).count();
        Evaluation stored = evaluations.findBySubmissionIdAndRoundIdAndJudgeId(target.getId(), roundId, judge.getId()).orElseThrow();
        // Mỗi lần lưu thắng tăng version đúng 1; lần thua bị khóa lạc quan chặn nên không ghi đè lặng lẽ
        assertThat(stored.getVersion()).isEqualTo(initialVersion + wins);
        List<Double> winningScores = new ArrayList<>();
        for (int i = 0; i < outcomes.size(); i++) {
            if (outcomes.get(i).ok()) {
                winningScores.add(attempted.get(i));
            }
        }
        assertThat(winningScores).contains(stored.getScores().get(0).score());
        long auditRows = audits.findByEvaluationIdOrderByCreatedAtAsc(stored.getId()).size();
        assertThat(auditRows).isEqualTo(1 + wins);
    }

    @Test
    void twoPublishRequestsAtOnceCreateExactlyOnePublicationWithSharedRanks() throws Exception {
        resultService.updatePrizeStructure(contest.getId(), new PrizeStructureRequest(1, 1, 1, 0, TieBreakRule.SHARED_RANK));
        // Ngõ nhỏ 9.0; Chợ sớm và Hoàng hôn cùng 8.0 -> đồng hạng 2
        Map<String, double[]> scores = Map.of(
                entries.get(0).getId(), new double[] {9, 9},
                entries.get(1).getId(), new double[] {8, 8},
                entries.get(2).getId(), new double[] {8, 8});
        List<Callable<Object>> scoring = new ArrayList<>();
        for (User judge : judges) {
            for (Submission entry : entries) {
                double[] value = scores.get(entry.getId());
                scoring.add(() -> judgeService.saveEvaluation(judge.getId(), entry.getId(), finalScores(value[0], value[1])));
            }
        }
        assertThat(runTogether(scoring)).allMatch(Outcome::ok);
        assertThat(resultService.getReadiness(contest.getId()).ready()).isTrue();

        List<Outcome> publishes = runTogether(List.of(
                () -> resultService.publish(contest.getId(), new PublishResultsRequest(null), organizer),
                () -> resultService.publish(contest.getId(), new PublishResultsRequest(null), organizer)));

        assertThat(publishes.stream().filter(Outcome::ok).count()).isEqualTo(1);
        assertThat(publishes).filteredOn(item -> !item.ok())
                .allMatch(item -> item.error() instanceof ConflictException);
        List<ResultPublication> active = publications.findByContestIdOrderByPublishedAtDesc(contest.getId()).stream()
                .filter(item -> item.getStatus() == PublicationStatus.PUBLISHED)
                .toList();
        assertThat(active).hasSize(1);
        Map<String, ContestResult> published = results.findByPublicationIdOrderByRankingAsc(active.get(0).getId()).stream()
                .collect(Collectors.toMap(ContestResult::getSubmissionId, item -> item));
        assertThat(published).hasSize(3);
        assertThat(published.get(entries.get(0).getId()).getPrizeRank()).isEqualTo(PrizeRank.FIRST);
        assertThat(published.get(entries.get(1).getId()).getRanking()).isEqualTo(2);
        assertThat(published.get(entries.get(2).getId()).getRanking()).isEqualTo(2);
        assertThat(published.get(entries.get(1).getId()).getPrizeRank()).isEqualTo(PrizeRank.SECOND);
        assertThat(published.get(entries.get(2).getId()).getPrizeRank()).isEqualTo(PrizeRank.SECOND);
        ContestScoringResponse scoring2 = resultService.getScoring(contest.getId());
        assertThat(scoring2.published()).isTrue();
    }

    // ------------------------------------------------------------------ helpers

    record Outcome(Object value, Throwable error) {
        boolean ok() {
            return error == null;
        }

        /** Xung đột ghi đồng thời: GlobalExceptionHandler trả 409 cho cả ba loại này */
        boolean isWriteConflict() {
            return error instanceof DataIntegrityViolationException
                    || error instanceof OptimisticLockingFailureException
                    || error instanceof ConflictException;
        }
    }

    /** Chạy các thao tác cùng lúc: mọi luồng chờ ở vạch xuất phát rồi bắt đầu cùng nhau */
    private static List<Outcome> runTogether(List<Callable<Object>> tasks) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(tasks.size());
        CountDownLatch ready = new CountDownLatch(tasks.size());
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<Outcome>> futures = new ArrayList<>();
            for (Callable<Object> task : tasks) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    start.await();
                    try {
                        return new Outcome(task.call(), null);
                    } catch (Throwable error) {
                        return new Outcome(null, error);
                    }
                }));
            }
            ready.await(10, TimeUnit.SECONDS);
            start.countDown();
            List<Outcome> outcomes = new ArrayList<>();
            for (Future<Outcome> future : futures) {
                outcomes.add(future.get(60, TimeUnit.SECONDS));
            }
            return Collections.unmodifiableList(outcomes);
        } finally {
            pool.shutdownNow();
        }
    }

    private EvaluationRequest finalScores(double composition, double technique) {
        return new EvaluationRequest(List.of(
                new CriterionScore(criteria.get(0).id(), composition),
                new CriterionScore(criteria.get(1).id(), technique)), "Nhận xét kiểm thử", null, false, true);
    }

    private EvaluationRequest draftScores(double composition) {
        return new EvaluationRequest(List.of(new CriterionScore(criteria.get(0).id(), composition)), "", null, false, false);
    }

    private static User user(String name, String email, Role role) {
        User value = new User();
        value.setName(name);
        value.setEmail(email);
        value.setPassword("{noop}it-password");
        value.setRole(role);
        value.setStatus("ACTIVE");
        return value;
    }
}
