package com.example.backend.config;

import java.text.Normalizer;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.entity.ActivityLog;
import com.example.backend.entity.AiAnalysisResult;
import com.example.backend.entity.Category;
import com.example.backend.entity.Contest;
import com.example.backend.entity.ContestResult;
import com.example.backend.entity.FilmMetadata;
import com.example.backend.entity.MasterDataItem;
import com.example.backend.entity.Submission;
import com.example.backend.enums.AiAnalysisStatus;
import com.example.backend.enums.ContestStatus;
import com.example.backend.enums.MasterDataType;
import com.example.backend.enums.PrizeRank;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.repository.ActivityLogRepository;
import com.example.backend.repository.AiAnalysisResultRepository;
import com.example.backend.repository.CategoryRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.ContestResultRepository;
import com.example.backend.repository.MasterDataRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.entity.User;

/** Idempotent contest seed data for local development/demo only. */
@Component
@Profile({"dev", "demo"})
@Order(Ordered.LOWEST_PRECEDENCE)
public class DemoContestSeeder implements CommandLineRunner {

    private static final String MOUNTAIN_BANNER =
            "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b";
    private static final String CITY_BANNER =
            "https://images.unsplash.com/photo-1514565131-fce0801e5785";
    private static final String PORTRAIT_BANNER =
            "https://images.unsplash.com/photo-1519501025264-65ba15a82390";
    private static final String NATURE_BANNER =
            "https://images.unsplash.com/photo-1506744038136-46273834b3fb";
    private static final String BEACH_BANNER =
            "https://images.unsplash.com/photo-1507525428034-b723cf961d3e";
    private static final String FOREST_BANNER =
            "https://images.unsplash.com/photo-1448375240586-882707db888b";

    /** Cuộc thi đã kết thúc dùng để seed kết quả mẫu cho Leaderboard (xem seedDemoLeaderboardResults). */
    private static final String DEMO_RESULT_CONTEST_TITLE = "Stories in 35mm";

    private final CategoryRepository categoryRepository;
    private final ContestRepository contestRepository;
    private final UserRepository userRepository;
    private final SubmissionRepository submissionRepository;
    private final ContestResultRepository contestResultRepository;
    private final AiAnalysisResultRepository aiAnalysisResultRepository;
    private final ActivityLogRepository activityLogRepository;
    private MasterDataRepository masterDataRepository;

    @Autowired(required = false)
    public void setMasterDataRepository(MasterDataRepository masterDataRepository) {
        this.masterDataRepository = masterDataRepository;
    }

    public DemoContestSeeder(
            CategoryRepository categoryRepository,
            ContestRepository contestRepository,
            UserRepository userRepository,
            SubmissionRepository submissionRepository,
            ContestResultRepository contestResultRepository,
            AiAnalysisResultRepository aiAnalysisResultRepository,
            ActivityLogRepository activityLogRepository) {
        this.categoryRepository = categoryRepository;
        this.contestRepository = contestRepository;
        this.userRepository = userRepository;
        this.submissionRepository = submissionRepository;
        this.contestResultRepository = contestResultRepository;
        this.aiAnalysisResultRepository = aiAnalysisResultRepository;
        this.activityLogRepository = activityLogRepository;
    }

    @Override
    @Transactional
    public void run(String... args) {
        List<SampleContest> samples = List.of(
                sample(
                        "Analog Moments 2026", "FilmContest Studio", "Đời sống",
                        "Lưu giữ những khoảnh khắc chân thật qua nhiếp ảnh phim.",
                        "2026-09-01", "2026-11-30", "Đời sống", "Chân dung", MOUNTAIN_BANNER),
                sample(
                        "Film & City 2026", "Urban Film Club", "Đường phố",
                        "Nhịp sống thành phố nhìn từ máy ảnh phim.",
                        "2026-08-15", "2026-10-31", "Đường phố", "Kiến trúc", CITY_BANNER),
                sample(
                        "The Vintage Look", "Retro Lab", "Chân dung",
                        "Tôn vinh phong cách ảnh cổ điển và sắc màu analog.",
                        "2026-10-01", "2026-12-15", "Chân dung", "Nghệ thuật", PORTRAIT_BANNER),
                sample(
                        "Nature on Film", "Green Frames", "Phong cảnh & Thiên nhiên",
                        "Ghi lại vẻ đẹp thiên nhiên trên chất liệu phim.",
                        "2026-11-01", "2026-12-31", "Thiên nhiên", "Phong cảnh", NATURE_BANNER),
                sample(
                        "Black & White Stories", "Analog Collective", "Đen trắng & Nghệ thuật",
                        "Những câu chuyện giàu cảm xúc qua phim đen trắng.",
                        "2026-04-01", "2026-06-30", "Đen trắng", "Đời sống", BEACH_BANNER),
                sample(
                        "Golden Hour Film", "Golden Photo Club", "Phong cảnh & Thiên nhiên",
                        "Khám phá ánh sáng vàng lúc bình minh và hoàng hôn.",
                        "2026-09-10", "2026-11-20", "Phong cảnh", "Thiên nhiên", BEACH_BANNER),
                sample(
                        "Frames of Everyday Life", "FilmContest Studio", "Đời sống",
                        "Những khoảnh khắc đời thường được kể bằng ảnh phim.",
                        "2026-10-05", "2026-12-05", "Đời sống", "", CITY_BANNER),
                sample(
                        "Portraits in Grain", "Retro Lab", "Chân dung",
                        "Cuộc thi ảnh chân dung nhấn mạnh ngôn ngữ hạt phim.",
                        "2026-11-15", "2027-01-15", "Chân dung", "", PORTRAIT_BANNER),
                sample(
                        "New Year on Film", "Urban Film Club", "Đời sống",
                        "Ghi lại những khoảnh khắc đầu năm bằng máy phim.",
                        "2027-01-01", "2027-03-31", "Đời sống", "Đường phố", MOUNTAIN_BANNER),
                sample(
                        "Spring Film Diary", "Green Frames", "Phong cảnh & Thiên nhiên",
                        "Nhật ký mùa xuân qua từng khung hình analog.",
                        "2026-02-01", "2026-04-30", "Thiên nhiên", "", FOREST_BANNER),
                sample(
                        "Classic Street Photography", "Urban Film Club", "Đường phố",
                        "Khám phá đường phố qua cảm quan nhiếp ảnh phim.",
                        "2025-08-01", "2025-10-31", "Đường phố", "", CITY_BANNER),
                sample(
                        "Stories in 35mm", "Analog Collective", "Đời sống",
                        "Tác phẩm kể chuyện qua định dạng phim 35mm.",
                        "2025-05-01", "2025-07-30", "Đời sống", "Nghệ thuật", BEACH_BANNER),
                sample(
                        "Khoảnh khắc Analog 2026", "FilmContest Studio", "Đường phố",
                        "Khám phá chiều sâu đường phố qua ảnh phim tài liệu.",
                        "2026-07-01", "2026-10-15", "Đường phố", "Tài liệu", PORTRAIT_BANNER));

        for (SampleContest sample : samples) {
            ensureCategory(sample.category());
        }
        categoryRepository.flush();
        String ownerId = userRepository.findByEmail("phamthidung@example.com")
                .map(User::getId)
                .orElse(null);

        Contest demoResultContest = null;
        for (SampleContest sample : samples) {
            var existingContest = contestRepository.findByTitleIgnoreCase(sample.title());
            if (existingContest.isPresent()) {
                Contest existing = existingContest.get();
                if (existing.getCreatedById() == null && ownerId != null) {
                    existing.setCreatedById(ownerId);
                    contestRepository.save(existing);
                }
                if (DEMO_RESULT_CONTEST_TITLE.equalsIgnoreCase(sample.title())) {
                    demoResultContest = existing;
                }
                continue;
            }
            Category category = categoryRepository.findByNameIgnoreCase(sample.category())
                    .orElseThrow(() -> new IllegalStateException("Không tạo được thể loại mẫu: " + sample.category()));
            LocalDate start = LocalDate.parse(sample.startDate());
            LocalDate end = LocalDate.parse(sample.endDate());

            Contest contest = new Contest();
            contest.setCreatedById(ownerId);
            contest.setTitle(sample.title());
            contest.setOrganizer(sample.organizer());
            contest.setCategory(category);
            contest.setDescription(sample.description());
            contest.setBannerUrl(sample.bannerUrl());
            contest.setStartDate(start.atStartOfDay());
            contest.setEndDate(end.atTime(23, 59, 59));
            contest.setRegistrationDeadline(end.minusDays(5).atTime(23, 59, 59));
            contest.setJudgingEndDate(end.plusDays(10).atTime(23, 59, 59));
            contest.setResultsDate(end.plusDays(15).atTime(23, 59, 59));
            contest.setMaxPhotosPerPerson(3);
            contest.setTags(toJsonTags(sample.tag1(), sample.tag2()));
            contest.setPrizesJson("[{\"name\":\"Giải Nhất\",\"reward\":\"15.000.000 VNĐ\"},"
                    + "{\"name\":\"Giải Nhì\",\"reward\":\"8.000.000 VNĐ\"},"
                    + "{\"name\":\"Giải Ba\",\"reward\":\"5.000.000 VNĐ\"}]");
            contest.setStatus(resolveStatus(start, end));
            contestRepository.save(contest);
            if (DEMO_RESULT_CONTEST_TITLE.equalsIgnoreCase(sample.title())) {
                demoResultContest = contest;
            }
        }

        seedDemoMasterData();
        seedDemoLeaderboardResults(demoResultContest, ownerId);
    }

    private void seedDemoMasterData() {
        if (masterDataRepository == null) {
            return;
        }
        MasterDataItem kodak = ensureMasterItem(MasterDataType.FILM_BRAND, "Kodak", "", null);
        MasterDataItem fuji = ensureMasterItem(MasterDataType.FILM_BRAND, "Fujifilm", "", null);
        MasterDataItem ilford = ensureMasterItem(MasterDataType.FILM_BRAND, "Ilford", "", null);
        MasterDataItem cinestill = ensureMasterItem(MasterDataType.FILM_BRAND, "Cinestill", "", null);
        MasterDataItem lomo = ensureMasterItem(MasterDataType.FILM_BRAND, "Lomography", "", null);

        for (String s : List.of("Kodak Gold 200", "Kodak Portra 400", "Kodak Portra 160", "Kodak Portra 800",
                "Kodak Ultramax 400", "Kodak ColorPlus 200", "Kodak Tri-X 400", "Kodak Ektar 100", "Gold 200", "Portra 400")) {
            ensureMasterItem(MasterDataType.FILM_STOCK, s, kodak.getId(), kodak);
        }
        for (String s : List.of("Fujicolor C200", "Fujifilm C200", "Fujifilm Superia 400", "Fujifilm Pro 400H",
                "Fujifilm Velvia 50", "Fujifilm Acros 100")) {
            ensureMasterItem(MasterDataType.FILM_STOCK, s, fuji.getId(), fuji);
        }
        for (String s : List.of("Ilford HP5 Plus", "Ilford FP4 Plus", "Ilford Delta 400", "HP5 Plus")) {
            ensureMasterItem(MasterDataType.FILM_STOCK, s, ilford.getId(), ilford);
        }
        for (String s : List.of("CineStill 800T", "CineStill 50D", "CineStill 400D")) {
            ensureMasterItem(MasterDataType.FILM_STOCK, s, cinestill.getId(), cinestill);
        }
        for (String s : List.of("Lomography Color Negative 400", "Lomography Color Negative 800")) {
            ensureMasterItem(MasterDataType.FILM_STOCK, s, lomo.getId(), lomo);
        }
        for (String f : List.of("35mm", "120", "120mm", "120mm (Medium Format)", "Medium Format", "Large Format")) {
            ensureMasterItem(MasterDataType.FILM_FORMAT, f, "", null);
        }
        for (String c : List.of("Minolta SRT 101", "Minolta X-700", "Nikon FM2", "Nikon F3", "Nikon FE2",
                "Canon AE-1", "Canon AE-1 Program", "Canon F-1", "Pentax K1000", "Olympus OM-1",
                "Leica M6", "Contax T2", "Yashica Mat 124G", "Hasselblad 500C/M")) {
            ensureMasterItem(MasterDataType.CAMERA, c, "", null);
        }
        for (String l : List.of("Rokkor 50mm f/1.7", "50mm f/1.8", "50mm f/1.4", "35mm f/2", "28mm f/2.8",
                "85mm f/1.8", "FD 50mm f/1.8", "Nikkor 50mm f/1.4", "Canon FD 50mm f/1.8", "Summicron 35mm f/2")) {
            ensureMasterItem(MasterDataType.LENS, l, "", null);
        }
        for (String lab : List.of("Lab 35", "Saigon Film Lab", "Lomo Lab", "Croplab", "X-Lab", "Nadar Lab", "Noir Lab")) {
            ensureMasterItem(MasterDataType.LAB, lab, "", null);
        }
    }

    private MasterDataItem ensureMasterItem(
            MasterDataType type, String name, String scope, MasterDataItem brand) {
        String normalized = Normalizer.normalize(name, Normalizer.Form.NFKC)
                .strip().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
        return masterDataRepository.findByTypeAndScopeAndNormalizedName(type, scope, normalized)
                .orElseGet(() -> {
                    MasterDataItem item = new MasterDataItem();
                    item.setType(type);
                    item.setName(name);
                    item.setNormalizedName(normalized);
                    item.setScope(scope);
                    item.setBrand(brand);
                    item.setActive(true);
                    return masterDataRepository.save(item);
                });
    }

    /**
     * Dữ liệu mẫu phục vụ demo Leaderboard — thuộc phần DataSeeder của TV5, KHÔNG phải kết quả thi thật.
     *
     * Leaderboard chỉ tính từ ContestResult đã công bố có prizeRank, nên DB demo mới tinh (chưa có
     * cuộc thi nào công bố kết quả) sẽ luôn trả danh sách rỗng. Hàm này seed sẵn cho cuộc thi đã
     * kết thúc "Stories in 35mm": 5 Submission tối thiểu hợp lệ (không cần FilmRoll/Frame — hai
     * quan hệ này nullable) của 5 thí sinh mẫu và 5 ContestResult đúng shape mà ResultService.publish
     * tạo ra (ranking theo điểm giảm dần, prizeRank Nhất/Nhì/Ba/Khuyến khích cho 4 bài đầu, bài thứ 5
     * công bố nhưng không đạt giải). Điểm Leaderboard kỳ vọng: 10 / 7 / 5 / 3.
     *
     * Idempotent: nếu cuộc thi đã có ContestResult (đã công bố) thì bỏ qua toàn bộ, giống hệt
     * cách ResultService.publish từ chối công bố lần hai. Chỉ chạy ở profile dev/demo như class này.
     */
    private void seedDemoLeaderboardResults(Contest contest, String publisherId) {
        if (contest == null || contest.getId() == null || publisherId == null) {
            return;
        }
        if (contestResultRepository.existsByContestId(contest.getId())) {
            return;
        }
        String categoryName = contest.getCategory() != null ? contest.getCategory().getName() : "Đời sống";
        // Ngày công bố bám resultsDate của seeder: endDate 2025-07-30 + 15 ngày.
        Instant publishedAt = Instant.parse("2025-08-14T02:00:00Z");
        List<DemoAward> awards = List.of(
                new DemoAward("quantran@gmail.com", "Chợ sớm trên cao nguyên", 1, 9.2, PrizeRank.FIRST, MOUNTAIN_BANNER,
                        0.08, "[\"Đời sống\",\"Đường phố\"]", false, "9f3ac41bd207e8aa"),
                new DemoAward("ha.le@gmail.com", "Ga xe lửa cũ", 2, 8.7, PrizeRank.SECOND, CITY_BANNER,
                        0.12, "[\"Đường phố\",\"Kiến trúc\"]", false, "51b7e09a3cc48d12"),
                new DemoAward("nam.ng@gmail.com", "Phố mưa tháng bảy", 3, 8.1, PrizeRank.THIRD, BEACH_BANNER,
                        0.05, "[\"Đường phố\",\"Cảnh đêm\"]", false, "c208f5e91a6b347d"),
                new DemoAward("duc.dm@gmail.com", "Tiệm sửa xe góc phố", 4, 7.6, PrizeRank.HONORABLE, FOREST_BANNER,
                        0.21, "[\"Đời sống\"]", false, "77aa10d3b95e62c4"),
                new DemoAward("thanhbinh.photo@filmcontest.vn", "Chân dung người mẹ", 5, 6.9, null, PORTRAIT_BANNER,
                        0.87, "[\"Chân dung\",\"Đời sống\"]", true, "9f3ac41bd207e91b"));

        List<ContestResult> results = new ArrayList<>();
        String firstSubmissionId = null;
        for (DemoAward award : awards) {
            User participant = userRepository.findByEmail(award.participantEmail()).orElse(null);
            if (participant == null) {
                continue;
            }
            Submission submission = new Submission();
            submission.setContestId(String.valueOf(contest.getId()));
            submission.setParticipantId(participant.getId());
            submission.setTitle(award.submissionTitle());
            submission.setDescription("Ảnh mẫu trong dữ liệu demo (DataSeeder TV5) — không phải bài dự thi thật.");
            submission.setCategory(categoryName);
            submission.setImageUrl(award.imageUrl());
            submission.setImagePublicId("demo/leaderboard/stories-in-35mm/rank-" + award.ranking());
            submission.setMetadata(demoFilmMetadata());
            submission.setStatus(SubmissionStatus.VERIFIED);
            submissionRepository.save(submission);
            if (firstSubmissionId == null) {
                firstSubmissionId = submission.getId();
            }

            ContestResult result = new ContestResult();
            result.setContestId(contest.getId());
            result.setSubmissionId(submission.getId());
            result.setRanking(award.ranking());
            result.setAverageScore(award.averageScore());
            result.setPrizeRank(award.prizeRank());
            result.setPublishedBy(publisherId);
            result.setPublishedAt(publishedAt);
            results.add(result);

            seedDemoAiAnalysis(submission, award, firstSubmissionId);
        }
        if (!results.isEmpty()) {
            contestResultRepository.saveAll(results);
            // Ghi log công bố như luồng publish thật (ResultService.writePublicationLog),
            // để trang Nhật ký Admin có dữ liệu ngay từ seed; ghi rõ là dữ liệu mẫu trong details.
            ActivityLog log = new ActivityLog();
            log.setActorId(publisherId);
            log.setActorRole("ORGANIZER");
            log.setAction("RESULTS_PUBLISHED");
            log.setTargetType("CONTEST_RESULT");
            log.setTargetId(String.valueOf(contest.getId()));
            log.setDetails("Công bố kết quả cuộc thi: " + contest.getTitle() + " (dữ liệu mẫu demo)");
            activityLogRepository.save(log);
        }
    }

    /**
     * Kết quả phân tích AI mẫu đi kèm 5 bài ở seedDemoLeaderboardResults — cũng là dữ liệu demo
     * của DataSeeder TV5, không phải kết quả phân tích thật. Không có các dòng này thì panel
     * AiInsightsPanel (ai-stats/ai-analytics) trên Dashboard Admin luôn trống trên DB demo.
     * Shape bám đúng luồng thật (AiModuleAnalysisService): modelName PERCEPTUAL_HASH_DCT,
     * aiGeneratedFlag để null có chủ đích (module chỉ trả điểm nghi ngờ, không phán quyết nhị phân),
     * bài thứ 5 bị gắn cờ trùng lặp với bài thứ 1 (similarity 0,93 ≥ ngưỡng 0,90) và điểm AI cao 0,87
     * để demo được cả hai loại cờ. Idempotent theo từng submission.
     */
    private void seedDemoAiAnalysis(Submission submission, DemoAward award, String firstSubmissionId) {
        if (aiAnalysisResultRepository.findTopBySubmissionIdOrderByCheckedAtDesc(submission.getId()).isPresent()) {
            return;
        }
        AiAnalysisResult analysis = new AiAnalysisResult();
        analysis.setSubmissionId(submission.getId());
        analysis.setContestId(submission.getContestId());
        analysis.setModelName("PERCEPTUAL_HASH_DCT");
        analysis.setModelVersion("1");
        analysis.setAiModelName("buildborderless/CommunityForensics-DeepfakeDet-ViT");
        analysis.setAiModelVersion("int8");
        analysis.setTagModelName("openai/clip-vit-base-patch32");
        analysis.setPerceptualHash(award.perceptualHash());
        analysis.setDuplicateFlag(award.duplicateOfFirst());
        if (award.duplicateOfFirst() && firstSubmissionId != null && !firstSubmissionId.equals(submission.getId())) {
            analysis.setSimilarityScore(0.93);
            analysis.setMatchedSubmissionId(firstSubmissionId);
        }
        analysis.setAiDetectionScore(award.aiDetectionScore());
        analysis.setSuggestedTagsJson(award.suggestedTagsJson());
        analysis.setStatus(AiAnalysisStatus.COMPLETED);
        analysis.setCheckedAt(Instant.parse("2025-07-26T08:00:00Z").plusSeconds(award.ranking() * 3600L));
        aiAnalysisResultRepository.save(analysis);
    }

    private static FilmMetadata demoFilmMetadata() {
        FilmMetadata metadata = new FilmMetadata();
        metadata.setFilmBrand("Kodak");
        metadata.setFilmStock("Kodak Portra 400");
        metadata.setIso(400);
        metadata.setCamera("Canon AE-1");
        metadata.setLens("FD 50mm f/1.8");
        metadata.setFilmFormat("35mm");
        return metadata;
    }

    private record DemoAward(
            String participantEmail,
            String submissionTitle,
            int ranking,
            double averageScore,
            PrizeRank prizeRank,
            String imageUrl,
            double aiDetectionScore,
            String suggestedTagsJson,
            boolean duplicateOfFirst,
            String perceptualHash) {
    }

    private void ensureCategory(String name) {
        if (!categoryRepository.existsByNameIgnoreCase(name)) {
            Category category = new Category();
            category.setName(name);
            category.setDescription("Thể loại mẫu được tạo cho môi trường phát triển");
            categoryRepository.save(category);
        }
    }

    private static ContestStatus resolveStatus(LocalDate start, LocalDate end) {
        LocalDate today = LocalDate.now();
        if (today.isBefore(start)) return ContestStatus.UPCOMING;
        if (today.isAfter(end)) return ContestStatus.ENDED;
        return ContestStatus.ACTIVE;
    }

    private static String toJsonTags(String first, String second) {
        if (second == null || second.isBlank()) {
            return "[\"" + first + "\"]";
        }
        return "[\"" + first + "\",\"" + second + "\"]";
    }

    private static SampleContest sample(
            String title, String organizer, String category, String description,
            String startDate, String endDate, String tag1, String tag2, String bannerUrl) {
        return new SampleContest(title, organizer, category, description, startDate, endDate, tag1, tag2, bannerUrl);
    }

    private record SampleContest(
            String title,
            String organizer,
            String category,
            String description,
            String startDate,
            String endDate,
            String tag1,
            String tag2,
            String bannerUrl) {
    }
}
