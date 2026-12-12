package com.example.backend.controller;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.example.backend.entity.Contest;
import com.example.backend.enums.RegistrationStatus;
import com.example.backend.enums.Role;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.Tv3Exception;
import com.example.backend.repository.ContestRegistrationRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.SubmissionAiVerificationService;
import com.example.backend.storage.ImageValidator;

/**
 * Endpoint kiểm tra điều kiện và đối chiếu pHash / EXIF / Metadata / AI Module
 * trước khi thí sinh bấm xác nhận nộp bài dự thi chính thức.
 */
@RestController
@RequestMapping("/api/submissions")
public class SubmissionPrecheckController {

    public record CheckItem(String label, String detail, String status) {
    }

    public record PrecheckResponse(
            boolean passed,
            boolean flagged,
            boolean autoApproveWhenClean,
            boolean duplicateDetected,
            Double similarityScore,
            String matchedSubmissionId,
            String matchedSubmissionTitle,
            String matchedContestTitle,
            List<String> flagReasons,
            List<String> suggestedTags,
            List<CheckItem> checks) {
    }

    private final SubmissionAiVerificationService verificationService;
    private final SubmissionRepository submissions;
    private final ContestRepository contests;
    private ImageValidator imageValidator;
    private ContestRegistrationRepository registrationRepository;

    public SubmissionPrecheckController(
            SubmissionAiVerificationService verificationService,
            SubmissionRepository submissions,
            ContestRepository contests) {
        this.verificationService = verificationService;
        this.submissions = submissions;
        this.contests = contests;
    }

    @Autowired(required = false)
    public void setOptionalValidators(
            ImageValidator imageValidator,
            ContestRegistrationRepository registrationRepository) {
        this.imageValidator = imageValidator;
        this.registrationRepository = registrationRepository;
    }

    @PostMapping(value = "/precheck", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional(readOnly = true)
    public PrecheckResponse precheck(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @RequestParam("contestId") String contestId,
            @RequestParam("title") String title,
            @RequestParam(value = "category", required = false) String category,
            @RequestParam(value = "frameId", required = false) String frameId,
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

        // 1. Điều kiện cuộc thi, đăng ký được duyệt, thể loại & giới hạn 1 bài / thí sinh / cuộc thi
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
        } else if (registrationRepository != null && registrationRepository.findByContestIdAndUserId(contest.getId(), currentUser.id())
                .map(reg -> reg.getStatus() != RegistrationStatus.APPROVED)
                .orElse(true)) {
            checks.add(new CheckItem(
                    "Điều kiện cuộc thi & Đăng ký hợp lệ",
                    String.format("Đơn đăng ký cuộc thi \"%s\" chưa được Ban tổ chức duyệt.", contestName),
                    "FAIL"));
        } else if (contest.getCategory() != null
                && (isBlank(category) || !category.trim().equalsIgnoreCase(contest.getCategory().getName()))) {
            checks.add(new CheckItem(
                    "Điều kiện cuộc thi & Đăng ký hợp lệ",
                    String.format("Thể loại \"%s\" chưa khớp thể loại chính thức \"%s\" của cuộc thi.",
                            safe(category), contest.getCategory().getName()),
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

        // 1b. Kiểm tra định dạng, phần mở rộng, MIME và tính toàn vẹn tệp ảnh trước khi cho nộp
        if (imageValidator != null) {
            String fileValidationError = null;
            try {
                imageValidator.validate(file);
                if (negativeFile != null && !negativeFile.isEmpty()) {
                    imageValidator.validate(negativeFile);
                }
            } catch (Tv3Exception ex) {
                fileValidationError = ex.getMessage();
            }
            if (fileValidationError != null) {
                checks.add(new CheckItem(
                        "Kiểm tra tệp ảnh & Định dạng file",
                        fileValidationError,
                        "FAIL"));
            } else {
                checks.add(new CheckItem(
                        "Kiểm tra tệp ảnh & Định dạng file",
                        "Tệp ảnh đúng định dạng, phần mở rộng khớp nội dung ảnh.",
                        "PASS"));
            }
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
            if (title == null || title.isBlank()) {
                missingFields.add(0, "Tên tác phẩm");
            }
            checks.add(new CheckItem(
                    "Hồ sơ 10 trường Metadata ảnh phim",
                    "Còn thiếu thông tin bắt buộc: " + String.join(", ", missingFields),
                    "FAIL"));
        }

        // 3. Chạy tổng hợp 4 lớp kiểm tra AI (pHash, EXIF, Metadata Consistency, AI Module Deepfake + CLIP)
        Integer parsedIso = parseOptionalInt(iso);
        var outcome = verificationService.evaluate(
                "precheck",
                currentUser.id(),
                frameId,
                filmBrand,
                filmStock,
                parsedIso,
                camera,
                format,
                frameNumber,
                imageBytes,
                file.getOriginalFilename());
        checks.addAll(outcome.checkItems());

        String negativeDetail = (negativeFile != null && !negativeFile.isEmpty())
                ? String.format("Đã đính kèm file âm bản (%s).", negativeFile.getOriginalFilename())
                : "Khuyến khích đính kèm thêm ảnh dải âm bản để tăng độ tin cậy.";
        checks.add(new CheckItem(
                "Bằng chứng âm bản (Negative Scan)",
                negativeDetail,
                "PASS"));

        boolean passed = checks.stream().noneMatch(item -> "FAIL".equals(item.status()));
        return new PrecheckResponse(
                passed,
                outcome.flagged(),
                outcome.autoApproveWhenClean(),
                outcome.duplicateDetected(),
                outcome.similarityScore(),
                outcome.matchedSubmissionId(),
                outcome.matchedSubmissionTitle(),
                outcome.matchedContestTitle(),
                outcome.flagReasons(),
                outcome.suggestedTags(),
                checks);
    }

    private Contest resolveContest(String contestId) {
        try {
            return contests.findById(Long.valueOf(contestId)).orElse(null);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private static Integer parseOptionalInt(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return Integer.valueOf(raw.trim());
        } catch (NumberFormatException ex) {
            return null;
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
