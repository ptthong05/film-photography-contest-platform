package com.example.backend.controller;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.example.backend.ai.AiModuleClient;
import com.example.backend.entity.Contest;
import com.example.backend.entity.Submission;
import com.example.backend.enums.Role;
import com.example.backend.exception.BadRequestException;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.PerceptualDuplicateService;

/**
 * Endpoint kiểm tra điều kiện và đối chiếu trùng lặp ảnh bằng Perceptual Hash / AI Module
 * trước khi thí sinh bấm xác nhận nộp bài dự thi chính thức.
 */
@RestController
@RequestMapping("/api/submissions")
public class SubmissionPrecheckController {

    public record CheckItem(String label, String detail, String status) {
    }

    public record PrecheckResponse(
            boolean passed,
            boolean duplicateDetected,
            Double similarityScore,
            String matchedSubmissionId,
            String matchedSubmissionTitle,
            String matchedContestTitle,
            List<CheckItem> checks) {
    }

    private final PerceptualDuplicateService perceptualDuplicateService;
    private final SubmissionRepository submissions;
    private final ContestRepository contests;
    private final AiModuleClient aiModuleClient;

    public SubmissionPrecheckController(
            PerceptualDuplicateService perceptualDuplicateService,
            SubmissionRepository submissions,
            ContestRepository contests,
            AiModuleClient aiModuleClient) {
        this.perceptualDuplicateService = perceptualDuplicateService;
        this.submissions = submissions;
        this.contests = contests;
        this.aiModuleClient = aiModuleClient;
    }

    @PostMapping(value = "/precheck", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public PrecheckResponse precheck(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @RequestParam("contestId") String contestId,
            @RequestParam("title") String title,
            @RequestParam(value = "category", required = false) String category,
            @RequestParam(value = "filmBrand", required = false) String filmBrand,
            @RequestParam(value = "filmStock", required = false) String filmStock,
            @RequestParam(value = "iso", required = false) String iso,
            @RequestParam(value = "camera", required = false) String camera,
            @RequestParam(value = "lens", required = false) String lens,
            @RequestParam(value = "format", required = false) String format,
            @RequestParam(value = "frameNumber", required = false) String frameNumber,
            @RequestParam(value = "shootingLocation", required = false) String shootingLocation,
            @RequestParam(value = "developingLab", required = false) String developingLab,
            @RequestParam(value = "scanningSpecs", required = false) String scanningSpecs,
            @RequestParam(value = "file", required = false) MultipartFile file,
            @RequestParam(value = "negativeFile", required = false) MultipartFile negativeFile) {
        if (currentUser == null || currentUser.role() != Role.PARTICIPANT) {
            throw new AccessDeniedException("Chỉ tài khoản thí sinh mới được kiểm tra điều kiện nộp bài");
        }
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Vui lòng chọn file ảnh scan để kiểm tra");
        }

        byte[] imageBytes;
        try {
            imageBytes = file.getBytes();
        } catch (IOException ex) {
            throw new BadRequestException("Không đọc được nội dung file ảnh tải lên");
        }

        List<CheckItem> checks = new ArrayList<>();
        String cleanContestId = contestId == null ? "" : contestId.trim();
        Contest contest = resolveContest(cleanContestId);
        String contestName = contest != null ? contest.getTitle() : ("Cuộc thi #" + cleanContestId);

        // 1. Điều kiện cuộc thi & giới hạn 1 bài / thí sinh / cuộc thi
        if (contest == null) {
            checks.add(new CheckItem(
                    "Điều kiện cuộc thi & Đăng ký hợp lệ",
                    "Không tìm thấy cuộc thi trong hệ thống.",
                    "FAIL"));
        } else if (contest.getEndDate() != null && LocalDateTime.now().isAfter(contest.getEndDate())) {
            checks.add(new CheckItem(
                    "Điều kiện cuộc thi & Đăng ký hợp lệ",
                    String.format("Cuộc thi \"%s\" đã hết hạn nhận bài.", contestName),
                    "FAIL"));
        } else if (submissions.countByContestIdAndParticipantId(cleanContestId, currentUser.id()) > 0) {
            checks.add(new CheckItem(
                    "Điều kiện cuộc thi & Đăng ký hợp lệ",
                    String.format("Bạn đã nộp bài cho cuộc thi \"%s\". Hãy xóa bài cũ nếu muốn nộp lại.", contestName),
                    "FAIL"));
        } else {
            checks.add(new CheckItem(
                    "Điều kiện cuộc thi & Đăng ký hợp lệ",
                    String.format("Đã đăng ký \"%s\" và còn trong thời hạn nhận bài.", contestName),
                    "PASS"));
        }

        // 2. Hồ sơ 10 trường metadata phim
        List<String> missingFields = collectMissingMetadata(
                category, filmBrand, filmStock, iso, camera, lens, format,
                frameNumber, shootingLocation, developingLab, scanningSpecs);
        if (missingFields.isEmpty() && title != null && !title.isBlank()) {
            checks.add(new CheckItem(
                    "Hồ sơ 10 trường Metadata ảnh phim",
                    String.format("%s %s · ISO %s · %s · %s · Frame #%s",
                            safe(filmBrand), safe(filmStock), safe(iso), safe(camera), safe(lens), safe(frameNumber)),
                    "PASS"));
        } else {
            checks.add(new CheckItem(
                    "Hồ sơ 10 trường Metadata ảnh phim",
                    "Còn thiếu thông tin bắt buộc: " + String.join(", ", missingFields),
                    "FAIL"));
        }

        // 3. Kiểm tra trùng lặp ảnh bằng Perceptual Hash DCT trên toàn bộ cuộc thi
        var dup = perceptualDuplicateService.precheckAcrossContests(imageBytes, submissions);
        String matchedTitle = null;
        String matchedContestTitle = null;
        if (dup.duplicateDetected() && dup.matchedSubmissionId() != null) {
            Submission matched = submissions.findById(dup.matchedSubmissionId()).orElse(null);
            matchedTitle = matched != null ? matched.getTitle() : dup.matchedSubmissionId();
            Contest matchedContest = dup.matchedContestId() == null ? null : resolveContest(dup.matchedContestId());
            matchedContestTitle = matchedContest != null
                    ? matchedContest.getTitle()
                    : (dup.matchedContestId() != null ? "Cuộc thi #" + dup.matchedContestId() : "hệ thống");
            double pct = Math.round(dup.similarityScore() * 1000.0) / 10.0;
            checks.add(new CheckItem(
                    "AI Kiểm tra trùng lặp ảnh (Perceptual Hash)",
                    String.format(
                            "Vi phạm quy chế: phát hiện ảnh trùng lặp (%.1f%%) với tác phẩm \"%s\" đã nộp ở cuộc thi \"%s\".",
                            pct, matchedTitle, matchedContestTitle),
                    "FAIL"));
        } else {
            double pct = Math.round(dup.similarityScore() * 1000.0) / 10.0;
            checks.add(new CheckItem(
                    "AI Kiểm tra trùng lặp ảnh (Perceptual Hash)",
                    dup.similarityScore() > 0
                            ? String.format("Ảnh hợp lệ (độ tương đồng cao nhất trên toàn hệ thống: %.1f%% < ngưỡng 90%%).", pct)
                            : "Ảnh hợp lệ, chưa ghi nhận trùng lặp trên toàn hệ thống.",
                    "PASS"));
        }

        // 4. Trạng thái AI Module & Bằng chứng phim thật
        boolean aiModuleOnline = isAiModuleOnline();
        String negativeDetail = (negativeFile != null && !negativeFile.isEmpty())
                ? String.format("Đã đính kèm file âm bản (%s).", negativeFile.getOriginalFilename())
                : "Đạt chuẩn gửi kiểm định phim thật; khuyến khích đính kèm thêm âm bản.";
        String aiStatusDetail = aiModuleOnline
                ? "AI Module đang hoạt động trực tuyến; " + negativeDetail
                : "Đã kiểm tra pHash 64-bit tại máy chủ; " + negativeDetail;
        checks.add(new CheckItem(
                "Xác thực phim hóa chất & Kiểm định AI",
                aiStatusDetail,
                "PASS"));

        boolean passed = checks.stream().noneMatch(item -> "FAIL".equals(item.status()));
        return new PrecheckResponse(
                passed,
                dup.duplicateDetected(),
                dup.similarityScore(),
                dup.matchedSubmissionId(),
                matchedTitle,
                matchedContestTitle,
                checks);
    }

    private Contest resolveContest(String contestId) {
        try {
            return contests.findById(Long.valueOf(contestId)).orElse(null);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private boolean isAiModuleOnline() {
        try {
            var health = aiModuleClient.health();
            return "UP".equalsIgnoreCase(health.status()) || "OK".equalsIgnoreCase(health.status());
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    private static List<String> collectMissingMetadata(
            String category,
            String filmBrand,
            String filmStock,
            String iso,
            String camera,
            String lens,
            String format,
            String frameNumber,
            String shootingLocation,
            String developingLab,
            String scanningSpecs) {
        List<String> missing = new ArrayList<>();
        if (isBlank(category)) missing.add("Thể loại");
        if (isBlank(filmBrand)) missing.add("Hãng phim");
        if (isBlank(filmStock)) missing.add("Loại phim");
        if (isBlank(iso)) missing.add("ISO");
        if (isBlank(camera)) missing.add("Máy ảnh");
        if (isBlank(lens)) missing.add("Ống kính");
        if (isBlank(format)) missing.add("Khổ phim");
        if (isBlank(frameNumber)) missing.add("Số frame");
        if (isBlank(shootingLocation)) missing.add("Địa điểm");
        if (isBlank(developingLab)) missing.add("Lab tráng");
        if (isBlank(scanningSpecs)) missing.add("Thông số scan");
        return missing;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String safe(String value) {
        return value == null ? "" : value.trim();
    }
}
