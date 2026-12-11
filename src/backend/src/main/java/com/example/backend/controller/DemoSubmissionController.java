package com.example.backend.controller;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.example.backend.dto.AiAnalysisResultResponse;
import com.example.backend.dto.SubmissionRequest;
import com.example.backend.dto.SubmissionResponse;
import com.example.backend.dto.SubmissionStatusRequest;
import com.example.backend.dto.VerificationEventResponse;
import com.example.backend.entity.AiAnalysisResult;
import com.example.backend.entity.Contest;
import com.example.backend.entity.Frame;
import com.example.backend.entity.Submission;
import com.example.backend.entity.User;
import com.example.backend.enums.AiAnalysisStatus;
import com.example.backend.enums.Role;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.ConflictException;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.AiAnalysisResultRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.FrameRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.repository.VerificationEventRepository;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.AiModuleAnalysisService;
import com.example.backend.service.PerceptualDuplicateService;
import com.example.backend.service.PortalNotificationSyncService;
import com.example.backend.service.SubmissionAiVerificationService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.validation.Valid;

/**
 * Fallback submission API active when profile {@code tv3} is disabled (e.g. default {@code demo} profile),
 * persisting participant entries into MySQL and serving images from local disk so Participant and Organizer
 * accounts stay synchronized across different browsers and sessions.
 */
@RestController
@Profile("!tv3")
@RequestMapping("/api/submissions")
public class DemoSubmissionController {

    private static final Path ASSET_DIR = Path.of("uploads", "submissions");

    private final SubmissionRepository submissions;
    private final ContestRepository contests;
    private final UserRepository users;
    private final FrameRepository frames;
    private final PerceptualDuplicateService perceptualDuplicateService;
    private final AiModuleAnalysisService aiModuleAnalysisService;
    private final SubmissionAiVerificationService aiVerificationService;
    private final AiAnalysisResultRepository analysisRepository;
    private final VerificationEventRepository verificationEvents;
    private final ObjectMapper objectMapper;
    private PortalNotificationSyncService portalNotificationSyncService;

    @Autowired(required = false)
    public void setPortalNotificationSyncService(@Lazy PortalNotificationSyncService portalNotificationSyncService) {
        this.portalNotificationSyncService = portalNotificationSyncService;
    }

    public DemoSubmissionController(
            SubmissionRepository submissions,
            ContestRepository contests,
            UserRepository users,
            FrameRepository frames,
            PerceptualDuplicateService perceptualDuplicateService,
            AiModuleAnalysisService aiModuleAnalysisService,
            SubmissionAiVerificationService aiVerificationService,
            AiAnalysisResultRepository analysisRepository,
            VerificationEventRepository verificationEvents,
            ObjectMapper objectMapper) {
        this.submissions = submissions;
        this.contests = contests;
        this.users = users;
        this.frames = frames;
        this.perceptualDuplicateService = perceptualDuplicateService;
        this.aiModuleAnalysisService = aiModuleAnalysisService;
        this.aiVerificationService = aiVerificationService;
        this.analysisRepository = analysisRepository;
        this.verificationEvents = verificationEvents;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/mine")
    @Transactional(readOnly = true)
    public List<SubmissionResponse> mine(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        AuthenticatedUser actor = requireAuthenticated(currentUser);
        return submissions.findByParticipantId(actor.id()).stream()
                .sorted(Comparator.comparing(Submission::getCreatedAt).reversed())
                .map(this::enrich)
                .toList();
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<SubmissionResponse> managed(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @RequestParam(required = false) String contestId) {
        AuthenticatedUser actor = requireManager(currentUser);
        Set<String> ownedContestIds = contests.findByCreatedById(actor.id()).stream()
                .map(c -> String.valueOf(c.getId()))
                .collect(Collectors.toSet());

        List<Submission> all = submissions.findAll();
        return all.stream()
                .filter(s -> !isSeededDemoRow(s))
                .filter(s -> contestId == null || contestId.isBlank() || contestId.equals(s.getContestId()))
                .filter(s -> actor.role() == Role.ADMIN
                        || ownedContestIds.isEmpty()
                        || ownedContestIds.contains(s.getContestId()))
                .sorted(Comparator.comparing(Submission::getCreatedAt).reversed())
                .map(this::enrich)
                .toList();
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public SubmissionResponse get(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable String id) {
        AuthenticatedUser actor = requireAuthenticated(currentUser);
        Submission submission = findSubmission(id);
        if (actor.role() == Role.PARTICIPANT && !actor.id().equals(submission.getParticipantId())) {
            throw new ResourceNotFoundException("Không tìm thấy bài dự thi");
        }
        return enrich(submission);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<SubmissionResponse> create(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @Valid @ModelAttribute SubmissionRequest request,
            @RequestParam(value = "file", required = false) MultipartFile file,
            @RequestParam(value = "negativeFile", required = false) MultipartFile negativeFile) {
        AuthenticatedUser actor = requireParticipant(currentUser);
        String cleanContestId = request.contestId().trim();
        if (submissions.countByContestIdAndParticipantId(cleanContestId, actor.id()) > 0) {
            throw new ConflictException(
                    "Bạn đã nộp bài cho cuộc thi này rồi. Vui lòng xóa bài đã nộp nếu muốn nộp lại.");
        }
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Vui lòng đính kèm file ảnh scan");
        }

        byte[] mainBytes = readFileBytes(file);
        var meta = request.metadata();
        var outcome = aiVerificationService.evaluate(
                "pending-create",
                actor.id(),
                request.frameId(),
                meta != null ? meta.getFilmBrand() : null,
                meta != null ? meta.getFilmStock() : null,
                meta != null ? meta.getIso() : null,
                meta != null ? meta.getCamera() : null,
                meta != null ? meta.getFilmFormat() : null,
                meta != null ? meta.getFrameNumber() : null,
                mainBytes,
                file.getOriginalFilename());

        Submission submission = new Submission();
        submission.setContestId(cleanContestId);
        submission.setParticipantId(actor.id());
        if (outcome.flagged()) {
            throw new BadRequestException(
                    "Tác phẩm chưa đạt kiểm tra quy tắc AI: " + String.join("; ", outcome.flagReasons()));
        }
        // AI quét đạt toàn bộ tiêu chuẩn -> tự động duyệt, không còn chờ duyệt thủ công
        submission.setStatus(SubmissionStatus.VERIFIED);
        submission.setReviewedBy("AI_AUTO");
        submission.setReviewedAt(Instant.now());
        submission.setTitle(request.title().trim());
        submission.setDescription(request.description());
        submission.setCategory(request.category().trim());
        submission.setMetadata(request.metadata());
        submission.setFrame(resolveOptionalFrame(request.frameId()));

        String mainPath = saveLocalAsset(submission.getId(), "image", mainBytes);
        submission.setImagePublicId("local-demo/" + submission.getId() + "-image");
        submission.setImageUrl(mainPath);

        if (negativeFile != null && !negativeFile.isEmpty()) {
            byte[] negBytes = readFileBytes(negativeFile);
            String negPath = saveLocalAsset(submission.getId(), "negative", negBytes);
            submission.setNegativePublicId("local-demo/" + submission.getId() + "-negative");
            submission.setNegativeUrl(negPath);
        }

        Submission saved = submissions.saveAndFlush(submission);
        if (portalNotificationSyncService != null) {
            try {
                portalNotificationSyncService.notifySubmissionCreated(saved);
            } catch (RuntimeException ignored) {
                // Thông báo không làm gián đoạn quá trình nộp bài
            }
        }
        persistAiVerificationResult(saved, mainBytes, outcome);
        return ResponseEntity.status(HttpStatus.CREATED).body(enrich(saved));
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public SubmissionResponse update(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable String id,
            @Valid @ModelAttribute SubmissionRequest request,
            @RequestParam(value = "file", required = false) MultipartFile file,
            @RequestParam(value = "negativeFile", required = false) MultipartFile negativeFile) {
        AuthenticatedUser actor = requireParticipant(currentUser);
        Submission submission = findSubmission(id);
        if (!actor.id().equals(submission.getParticipantId())) {
            throw new ResourceNotFoundException("Không tìm thấy bài dự thi");
        }
        if (submission.getStatus() != SubmissionStatus.PENDING) {
            throw new ConflictException("Chỉ có thể chỉnh sửa bài dự thi đang chờ duyệt");
        }

        submission.setTitle(request.title().trim());
        submission.setDescription(request.description());
        submission.setCategory(request.category().trim());
        submission.setMetadata(request.metadata());

        byte[] newMainBytes = null;
        if (file != null && !file.isEmpty()) {
            newMainBytes = readFileBytes(file);
            String mainPath = saveLocalAsset(submission.getId(), "image", newMainBytes);
            submission.setImagePublicId("local-demo/" + submission.getId() + "-image");
            submission.setImageUrl(mainPath);
        }
        if (negativeFile != null && !negativeFile.isEmpty()) {
            byte[] negBytes = readFileBytes(negativeFile);
            String negPath = saveLocalAsset(submission.getId(), "negative", negBytes);
            submission.setNegativePublicId("local-demo/" + submission.getId() + "-negative");
            submission.setNegativeUrl(negPath);
        }

        Submission saved = submissions.saveAndFlush(submission);
        if (newMainBytes != null) {
            var meta = request.metadata();
            var outcome = aiVerificationService.evaluate(
                    saved.getId(),
                    actor.id(),
                    request.frameId(),
                    meta != null ? meta.getFilmBrand() : null,
                    meta != null ? meta.getFilmStock() : null,
                    meta != null ? meta.getIso() : null,
                    meta != null ? meta.getCamera() : null,
                    meta != null ? meta.getFilmFormat() : null,
                    meta != null ? meta.getFrameNumber() : null,
                    newMainBytes,
                    file != null ? file.getOriginalFilename() : null);
            persistAiVerificationResult(saved, newMainBytes, outcome);
        }
        return enrich(saved);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable String id) {
        AuthenticatedUser actor = requireParticipant(currentUser);
        Submission submission = findSubmission(id);
        if (!actor.id().equals(submission.getParticipantId())) {
            throw new ResourceNotFoundException("Không tìm thấy bài dự thi");
        }
        boolean deletable = submission.getStatus() == SubmissionStatus.PENDING
                || "AI_AUTO".equals(submission.getReviewedBy());
        if (!deletable) {
            throw new ConflictException("Chỉ có thể xóa bài dự thi đang chờ duyệt hoặc chưa được Ban tổ chức xử lý");
        }

        analysisRepository.deleteBySubmissionId(id);
        submissions.delete(submission);
        submissions.flush();
        deleteLocalAssetQuietly(id, "image");
        deleteLocalAssetQuietly(id, "negative");
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public SubmissionResponse review(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable String id,
            @Valid @RequestBody SubmissionStatusRequest request) {
        AuthenticatedUser actor = requireManager(currentUser);
        Submission submission = findSubmission(id);
        if (submission.getStatus() != SubmissionStatus.PENDING) {
            throw new ConflictException("Chỉ duyệt hoặc từ chối bài đang chờ duyệt");
        }
        if (request.status() == SubmissionStatus.PENDING) {
            throw new ConflictException("Vui lòng chọn trạng thái VERIFIED hoặc REJECTED");
        }
        if (request.status() == SubmissionStatus.REJECTED
                && (request.reason() == null || request.reason().isBlank())) {
            throw new BadRequestException("Vui lòng nhập lý do từ chối");
        }

        submission.setStatus(request.status());
        submission.setRejectionReason(
                request.status() == SubmissionStatus.REJECTED ? request.reason().trim() : null);
        submission.setReviewedBy(actor.id());
        submission.setReviewedAt(Instant.now());
        return enrich(submissions.saveAndFlush(submission));
    }

    @GetMapping("/{id}/assets/{kind}")
    public ResponseEntity<byte[]> readAsset(@PathVariable String id, @PathVariable String kind) {
        if (!"image".equals(kind) && !"negative".equals(kind) && !"contact-sheet".equals(kind)) {
            throw new BadRequestException("Loại ảnh không hợp lệ");
        }
        Path file = ASSET_DIR.resolve(id + "-" + kind);
        if (!Files.exists(file)) {
            throw new ResourceNotFoundException("Chưa có ảnh");
        }
        try {
            byte[] bytes = Files.readAllBytes(file);
            return ResponseEntity.ok()
                    .cacheControl(CacheControl.noStore())
                    .contentType(MediaType.IMAGE_JPEG)
                    .body(bytes);
        } catch (IOException ex) {
            throw new ResourceNotFoundException("Không đọc được file ảnh");
        }
    }

    @GetMapping("/{id}/ai-analysis")
    @Transactional(readOnly = true)
    public AiAnalysisResultResponse getAiAnalysis(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable String id) {
        requireAuthenticated(currentUser);
        Submission submission = findSubmission(id);
        return perceptualDuplicateService.latest(id)
                .map(analysis -> {
                    String matchedId = analysis.matchedSubmissionId();
                    if (matchedId == null) {
                        return analysis;
                    }
                    return submissions.findById(matchedId)
                            .filter(matched -> submission.getContestId().equals(matched.getContestId()))
                            .map(matched -> analysis.withComparisonSubmission(matched.getId(), matched.getImageUrl()))
                            .orElseGet(() -> analysis.withComparisonSubmission(null, null));
                })
                .orElseThrow(() -> new ResourceNotFoundException("Bài dự thi chưa có dữ liệu phân tích AI"));
    }

    @PostMapping("/{id}/ai-analysis")
    @Transactional
    public AiAnalysisResultResponse retryAiAnalysis(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable String id) {
        requireManager(currentUser);
        Submission submission = findSubmission(id);
        return aiModuleAnalysisService.retry(id, submission);
    }

    @GetMapping("/{id}/verification-history")
    @Transactional(readOnly = true)
    public List<VerificationEventResponse> history(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @PathVariable String id) {
        requireAuthenticated(currentUser);
        findSubmission(id);
        return verificationEvents.findBySubmissionIdOrderByCreatedAtAscIdAsc(id).stream()
                .map(VerificationEventResponse::from)
                .toList();
    }

    private Submission findSubmission(String id) {
        return submissions.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bài dự thi"));
    }

    private static AuthenticatedUser requireAuthenticated(AuthenticatedUser user) {
        if (user == null) {
            throw new AccessDeniedException("Vui lòng đăng nhập để thực hiện thao tác này");
        }
        return user;
    }

    private static AuthenticatedUser requireParticipant(AuthenticatedUser user) {
        AuthenticatedUser actor = requireAuthenticated(user);
        if (actor.role() != Role.PARTICIPANT) {
            throw new AccessDeniedException("Chỉ tài khoản thí sinh mới được thực hiện thao tác này");
        }
        return actor;
    }

    private static AuthenticatedUser requireManager(AuthenticatedUser user) {
        AuthenticatedUser actor = requireAuthenticated(user);
        if (actor.role() != Role.ORGANIZER && actor.role() != Role.ADMIN) {
            throw new AccessDeniedException("Bạn không có quyền quản lý bài dự thi");
        }
        return actor;
    }

    private static boolean isSeededDemoRow(Submission submission) {
        if (submission.getId().startsWith("sub-")) {
            return true;
        }
        String publicId = submission.getImagePublicId();
        return publicId != null && publicId.startsWith("demo/");
    }

    private Frame resolveOptionalFrame(String frameId) {
        if (frameId == null || frameId.isBlank()) {
            return null;
        }
        return frames.findById(frameId).orElse(null);
    }

    private static byte[] readFileBytes(MultipartFile file) {
        try {
            return file.getBytes();
        } catch (IOException ex) {
            throw new BadRequestException("Không đọc được file tải lên");
        }
    }

    private static String saveLocalAsset(String submissionId, String kind, byte[] bytes) {
        try {
            Files.createDirectories(ASSET_DIR);
            Path target = ASSET_DIR.resolve(submissionId + "-" + kind);
            Files.write(target, bytes);
            return "/api/submissions/" + submissionId + "/assets/" + kind;
        } catch (IOException ex) {
            throw new BadRequestException("Không lưu được file ảnh trên máy chủ");
        }
    }

    private static void deleteLocalAssetQuietly(String submissionId, String kind) {
        try {
            Files.deleteIfExists(ASSET_DIR.resolve(submissionId + "-" + kind));
        } catch (IOException ignored) {
            // Cleanup thất bại không chặn việc xóa bản ghi DB
        }
    }

    private void persistAiVerificationResult(
            Submission saved,
            byte[] imageBytes,
            SubmissionAiVerificationService.VerificationOutcome outcome) {
        try {
            AiAnalysisResult analysis =
                    perceptualDuplicateService.analyze(saved.getId(), saved.getContestId(), imageBytes);
            if (outcome != null) {
                analysis.setDuplicateFlag(outcome.duplicateDetected());
                if (outcome.similarityScore() != null) {
                    analysis.setSimilarityScore(outcome.similarityScore());
                }
                if (outcome.matchedSubmissionId() != null) {
                    analysis.setMatchedSubmissionId(outcome.matchedSubmissionId());
                }
                analysis.setAiGeneratedFlag(outcome.aiGeneratedFlagged());
                if (outcome.aiDetectionScore() != null) {
                    analysis.setAiDetectionScore(outcome.aiDetectionScore());
                }
                if (outcome.aiModelName() != null) {
                    analysis.setAiModelName(outcome.aiModelName());
                    analysis.setAiModelVersion(outcome.aiModelVersion());
                }
                if (outcome.tagModelName() != null) {
                    analysis.setTagModelName(outcome.tagModelName());
                    analysis.setTagModelVersion(outcome.tagModelVersion());
                }
                analysis.setSuggestedTagsJson(toJsonQuietly(outcome.suggestedTags()));
                analysis.setFlagReasonsJson(toJsonQuietly(outcome.flagReasons()));
                analysis.setStatus(AiAnalysisStatus.COMPLETED);
                analysis.setCheckedAt(Instant.now());
                analysisRepository.save(analysis);
            } else {
                aiModuleAnalysisService.enqueue(analysis, saved);
            }
        } catch (RuntimeException ignored) {
            // Phân tích AI không làm gián đoạn quá trình lưu bài dự thi
        }
    }

    private String toJsonQuietly(List<String> values) {
        try {
            return objectMapper.writeValueAsString(values == null ? List.of() : values);
        } catch (JsonProcessingException ex) {
            return "[]";
        }
    }

    private SubmissionResponse enrich(Submission submission) {
        SubmissionResponse base = SubmissionResponse.from(submission);
        String contestTitle = null;
        try {
            Long numericContestId = Long.valueOf(submission.getContestId());
            Contest contest = contests.findById(numericContestId).orElse(null);
            if (contest != null) {
                contestTitle = contest.getTitle();
            }
        } catch (NumberFormatException ignored) {
            // contestId không phải dạng số
        }
        User author = users.findById(submission.getParticipantId()).orElse(null);
        return base.withContext(
                contestTitle,
                author == null ? null : author.getName(),
                author == null ? null : author.getEmail());
    }
}
