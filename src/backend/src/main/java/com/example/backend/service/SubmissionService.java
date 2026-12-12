package com.example.backend.service;

import com.example.backend.dto.AiAnalysisResultResponse;
import com.example.backend.dto.*;
import com.example.backend.entity.*;
import com.example.backend.enums.AiAnalysisStatus;
import com.example.backend.enums.Role;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.exception.Tv3Exception;
import com.example.backend.integration.*;
import com.example.backend.repository.*;
import com.example.backend.storage.*;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

@Service
@Profile("tv3")
@Transactional
public class SubmissionService {
    private final SubmissionRepository submissions;
    private final FrameRepository frames;
    private final FilmRollService rolls;
    private final CurrentActor actors;
    private final IntegrationPorts ports;
    private final ImageValidator validator;
    private final TransactionalImages images;
    private final jakarta.persistence.EntityManager entityManager;
    private final PerceptualDuplicateService perceptualDuplicateService;
    private final AiModuleAnalysisService aiModuleAnalysisService;
    private final ManualVerification verification;
    private final MetadataValidation metadataValidation;
    private SubmissionAiVerificationService aiVerificationService;
    private AiAnalysisResultRepository aiAnalysisResultRepository;
    private ObjectMapper objectMapper;
    private PortalNotificationSyncService portalNotificationSyncService;

    @Autowired(required = false)
    public void setPortalNotificationSyncService(@Lazy PortalNotificationSyncService portalNotificationSyncService) {
        this.portalNotificationSyncService = portalNotificationSyncService;
    }

    @Autowired(required = false)
    public void setAiVerificationDependencies(
            SubmissionAiVerificationService aiVerificationService,
            AiAnalysisResultRepository aiAnalysisResultRepository,
            ObjectMapper objectMapper) {
        this.aiVerificationService = aiVerificationService;
        this.aiAnalysisResultRepository = aiAnalysisResultRepository;
        this.objectMapper = objectMapper;
    }

    public SubmissionService(
            SubmissionRepository s,
            FrameRepository f,
            FilmRollService r,
            CurrentActor a,
            IntegrationPorts p,
            ImageValidator v,
            TransactionalImages i,
            jakarta.persistence.EntityManager entityManager,
            PerceptualDuplicateService perceptualDuplicateService,
            AiModuleAnalysisService aiModuleAnalysisService,
            ManualVerification verification,
            MetadataValidation metadataValidation) {
        submissions = s;
        frames = f;
        rolls = r;
        actors = a;
        ports = p;
        validator = v;
        images = i;
        this.entityManager = entityManager;
        this.perceptualDuplicateService = perceptualDuplicateService;
        this.aiModuleAnalysisService = aiModuleAnalysisService;
        this.verification = verification;
        this.metadataValidation = metadataValidation;
    }

    /**
     * q chứa metadata snapshot; file/negative là ảnh. Lấy Participant từ JWT, gọi TV2 kiểm tra và khóa điều
     * kiện nộp trước khi đếm quota.
     * Kiểm tra Frame và file trước upload; lưu PENDING. Cloud và DB được bù qua callback transaction khi
     * lỗi, không tạo bài nửa chừng.
     */
    public SubmissionResponse create(
            SubmissionRequest q, MultipartFile file, MultipartFile negative) {
        Actor a = actors.require(Role.PARTICIPANT);
        int limit =
                ports.contests()
                        .lockParticipation(q.contestId(), a.id(), q.category(), Instant.now());
        if (limit < 1
                || submissions.countByContestIdAndParticipantId(q.contestId(), a.id()) >= limit)
            throw new Tv3Exception(409, "Đã đạt giới hạn bài dự thi");
        metadataValidation.validate(q);
        Frame frame = linked(q);
        if (frame != null && submissions.existsByFrameId(frame.getId()))
            throw new Tv3Exception(409, "Frame đã được nộp");
        boolean reuseScan = file == null && frame != null && frame.getScanPublicId() != null;
        byte[] main = reuseScan ? null : validator.validate(file);
        byte[] neg = negative == null ? null : validator.validate(negative);
        Submission s = new Submission();
        s.setContestId(q.contestId());
        s.setParticipantId(a.id());
        var meta = q.metadata();
        SubmissionAiVerificationService.VerificationOutcome outcome = null;
        if (aiVerificationService != null && main != null) {
            outcome = aiVerificationService.evaluate(
                    "pending-create",
                    a.id(),
                    q.frameId(),
                    meta != null ? meta.getFilmBrand() : null,
                    meta != null ? meta.getFilmStock() : null,
                    meta != null ? meta.getIso() : null,
                    meta != null ? meta.getCamera() : null,
                    meta != null ? meta.getFilmFormat() : null,
                    meta != null ? meta.getFrameNumber() : null,
                    main,
                    file != null ? file.getOriginalFilename() : null);
            if (outcome.flagged()) {
                throw new Tv3Exception(
                        422,
                        "Tác phẩm chưa đạt kiểm tra quy tắc AI: " + String.join("; ", outcome.flagReasons()));
            }
            s.setStatus(SubmissionStatus.VERIFIED);
            s.setReviewedBy("AI_AUTO");
            s.setReviewedAt(Instant.now());
        } else {
            s.setStatus(SubmissionStatus.PENDING);
        }
        apply(s, q, frame);
        if (reuseScan) {
            s.setImagePublicId(frame.getScanPublicId());
            s.setImageUrl("/api/submissions/" + s.getId() + "/assets/image");
        } else {
            setMain(s, images.upload(main));
        }
        if (neg != null) setNegative(s, images.uploadPrivate(neg));
        Submission saved = submissions.saveAndFlush(s);
        if (portalNotificationSyncService != null) {
            try {
                portalNotificationSyncService.notifySubmissionCreated(saved);
            } catch (RuntimeException ignored) {
                // Thông báo không làm gián đoạn quá trình nộp bài
            }
        }
        if (main != null) {
            AiAnalysisResult analysis = perceptualDuplicateService.analyze(saved.getId(), saved.getContestId(), main);
            if (outcome != null && aiAnalysisResultRepository != null) {
                persistAiVerificationOutcome(analysis, outcome);
            } else {
                aiModuleAnalysisService.enqueue(analysis, saved);
            }
        }
        return enrich(SubmissionResponse.from(saved));
    }

    private void persistAiVerificationOutcome(
            AiAnalysisResult analysis,
            SubmissionAiVerificationService.VerificationOutcome outcome) {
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
        aiAnalysisResultRepository.save(analysis);
    }

    private String toJsonQuietly(List<String> values) {
        if (objectMapper == null) return "[]";
        try {
            return objectMapper.writeValueAsString(values == null ? List.of() : values);
        } catch (JsonProcessingException ex) {
            return "[]";
        }
    }

    public List<SubmissionResponse> mine() {
        return submissions.findByParticipantId(actors.require(Role.PARTICIPANT).id()).stream()
                .sorted(java.util.Comparator.comparing(Submission::getCreatedAt).reversed())
                .map(SubmissionResponse::from)
                .map(this::enrich)
                .toList();
    }

    public List<SubmissionResponse> managed(String contestId) {
        Actor a = actors.require(Role.ORGANIZER, Role.ADMIN);
        var ids = ports.contests().managedContestIds(a);
        if (contestId != null) {
            ports.contests().lockManagement(contestId, a);
            ids = java.util.Set.of(contestId);
        }
        if (ids.isEmpty()) {
            return List.of();
        }
        return submissions.findByContestIdIn(ids).stream()
                .sorted(java.util.Comparator.comparing(Submission::getCreatedAt).reversed())
                .map(SubmissionResponse::from)
                .map(this::enrich)
                .toList();
    }

    public SubmissionResponse get(String id) {
        Actor a = actors.require(Role.PARTICIPANT, Role.ORGANIZER, Role.ADMIN);
        Submission s = find(id);
        if (a.role() == Role.PARTICIPANT) owned(s, a);
        else ports.contests().lockManagement(s.getContestId(), a);
        return enrich(SubmissionResponse.from(s));
    }

    public Optional<AiAnalysisResultResponse> getAiAnalysis(String id) {
        Actor actor = actors.require(Role.ORGANIZER, Role.ADMIN);
        Submission submission = find(id);
        ports.contests().lockManagement(submission.getContestId(), actor);
        return perceptualDuplicateService.latest(id).map(analysis -> {
            String matchedSubmissionId = analysis.matchedSubmissionId();
            if (matchedSubmissionId == null) {
                return analysis;
            }
            return submissions.findById(matchedSubmissionId)
                    .filter(matched -> submission.getContestId().equals(matched.getContestId()))
                    .map(matched -> analysis.withComparisonSubmission(matched.getId(), matched.getImageUrl()))
                    .orElseGet(() -> analysis.withComparisonSubmission(null, null));
        });
    }

    public AiAnalysisResultResponse retryAiAnalysis(String id) {
        Actor actor = actors.require(Role.ORGANIZER, Role.ADMIN);
        Submission submission = find(id);
        ports.contests().lockManagement(submission.getContestId(), actor);
        return aiModuleAnalysisService.retry(id, submission);
    }

    /**
     * Chỉ chủ bài PENDING còn được TV2 cho phép mới sửa. Khóa theo thứ tự contest/cuộn/bài; không chuyển
     * contest hoặc Frame.
     * Tác phẩm đã bước vào xác minh bằng chứng bị khóa; ảnh cũ chỉ xóa sau khi commit ảnh mới.
     */
    public SubmissionResponse update(
            String id, SubmissionRequest q, MultipartFile file, MultipartFile negative) {
        Actor a = actors.require(Role.PARTICIPANT);
        Submission initial = find(id);
        owned(initial, a);
        if (!Objects.equals(initial.getContestId(), q.contestId()))
            throw new Tv3Exception(409, "Không được chuyển bài sang cuộc thi khác");
        metadataValidation.validateFields(q);
        ports.contests()
                .lockParticipation(initial.getContestId(), a.id(), q.category(), Instant.now());
        Frame frame = linked(q); // Khóa cuộn trước bài để giữ thứ tự khóa.
        Submission s = locked(id);
        owned(s, a);
        if (s.getStatus() != SubmissionStatus.PENDING && !"AI_AUTO".equals(s.getReviewedBy()))
            throw new Tv3Exception(409, "Chỉ sửa/xóa/duyệt bài PENDING");
        // Khóa tác phẩm sau khi đã yêu cầu bằng chứng để hồ sơ xác minh không bị thay nội dung.
        if (s.getEvidenceState() != com.example.backend.enums.EvidenceState.NONE)
            throw new Tv3Exception(409, "Không đổi tác phẩm khi đang xác minh bằng chứng");
        if (!Objects.equals(
                frame == null ? null : frame.getId(),
                s.getFrame() == null ? null : s.getFrame().getId()))
            throw new Tv3Exception(409, "Không đổi Frame của bài đã nộp");
        metadataValidation.validate(q);
        byte[] main = file == null ? null : validator.validate(file);
        byte[] neg = negative == null ? null : validator.validate(negative);
        SubmissionAiVerificationService.VerificationOutcome updateOutcome = null;
        if (aiVerificationService != null && main != null) {
            var meta = q.metadata();
            updateOutcome = aiVerificationService.evaluate(
                    s.getId(),
                    a.id(),
                    q.frameId(),
                    meta != null ? meta.getFilmBrand() : null,
                    meta != null ? meta.getFilmStock() : null,
                    meta != null ? meta.getIso() : null,
                    meta != null ? meta.getCamera() : null,
                    meta != null ? meta.getFilmFormat() : null,
                    meta != null ? meta.getFrameNumber() : null,
                    main,
                    file != null ? file.getOriginalFilename() : null);
            if (updateOutcome.flagged()) {
                throw new Tv3Exception(
                        422,
                        "Tác phẩm chưa đạt kiểm tra quy tắc AI: " + String.join("; ", updateOutcome.flagReasons()));
            }
            s.setStatus(SubmissionStatus.VERIFIED);
            s.setReviewedBy("AI_AUTO");
            s.setReviewedAt(Instant.now());
        }
        apply(s, q, frame);
        if (main != null) {
            deleteMainAfterCommit(s);
            setMain(s, images.upload(main));
        }
        if (neg != null) {
            images.deleteAfterCommit(s.getNegativePublicId());
            setNegative(s, images.uploadPrivate(neg));
        }
        Submission saved = submissions.saveAndFlush(s);
        if (portalNotificationSyncService != null) {
            try {
                portalNotificationSyncService.notifySubmissionCreated(saved);
            } catch (RuntimeException ignored) {
                // Thông báo không làm gián đoạn quá trình nộp bài
            }
        }
        if (main != null) {
            AiAnalysisResult analysis = perceptualDuplicateService.analyze(
                    saved.getId(), saved.getContestId(), main);
            if (updateOutcome != null && aiAnalysisResultRepository != null) {
                persistAiVerificationOutcome(analysis, updateOutcome);
            } else {
                aiModuleAnalysisService.enqueue(analysis, saved);
            }
        }
        return SubmissionResponse.from(saved);
    }

    /**
     * Kiểm tra chủ, thời gian TV2, PENDING và chưa có lịch sử xác minh. Xóa DB trước; file cloud chỉ thu
     * hồi sau commit để tránh mất ảnh khi rollback.
     */
    public void delete(String id) {
        Actor a = actors.require(Role.PARTICIPANT);
        Submission initial = find(id);
        owned(initial, a);
        ports.contests().lockEditableContest(initial.getContestId(), a.id(), Instant.now());
        Submission s = locked(id);
        owned(s, a);
        if (s.getStatus() != SubmissionStatus.PENDING && !"AI_AUTO".equals(s.getReviewedBy()))
            throw new Tv3Exception(409, "Chỉ sửa/xóa/duyệt bài PENDING");
        if (verification.hasHistory(id))
            throw new Tv3Exception(409, "Không xóa bài có lịch sử xác minh");
        deleteMainAfterCommit(s);
        images.deleteAfterCommit(s.getNegativePublicId());
        images.deleteAfterCommit(s.getContactSheetPublicId());
        perceptualDuplicateService.deleteBySubmission(s.getId());
        submissions.delete(s);
        submissions.flush();
    }

    /**
     * Dùng lại API /status. ORGANIZER hoặc ADMIN đều phải qua TV2 lockManagement, không có nhánh Admin bỏ
     * qua quyền contest.
     * Khóa bài PENDING; REJECTED cần lý do, VERIFIED không được khi còn yêu cầu bằng chứng. Ghi lịch sử và
     * trạng thái trong cùng transaction, AI không tự quyết định.
     */
    public SubmissionResponse review(String id, SubmissionStatusRequest q) {
        Actor a = actors.require(Role.ORGANIZER, Role.ADMIN);
        Submission initial = find(id);
        ports.contests().lockManagement(initial.getContestId(), a);
        Submission s = locked(id);
        pending(s);
        if (q.status() == null || q.status() == SubmissionStatus.PENDING)
            throw new Tv3Exception(409, "Chỉ duyệt hoặc từ chối bài đang chờ");
        if (q.status() == SubmissionStatus.REJECTED && (q.reason() == null || q.reason().isBlank()))
            throw new Tv3Exception(400, "Vui lòng nhập lý do từ chối");
        if (q.status() == SubmissionStatus.VERIFIED
                && s.getEvidenceState() == com.example.backend.enums.EvidenceState.REQUESTED)
            throw new Tv3Exception(409, "Chưa nhận đủ bằng chứng đã yêu cầu");
        verification.record(
                s, a, q.status().name(), q.reason(), q.status(), s.getEvidenceState(), null);
        s.setStatus(q.status());
        s.setRejectionReason(q.status() == SubmissionStatus.REJECTED ? q.reason().trim() : null);
        s.setReviewedBy(a.id());
        s.setReviewedAt(Instant.now());
        return enrich(SubmissionResponse.from(submissions.saveAndFlush(s)));
    }

    /**
     * Bổ sung tên cuộc thi + tên/email tác giả cho response phía quản lý: entity Submission
     * chỉ giữ contestId/participantId nên SubmissionResponse.from() để trống các trường này.
     * Tra bằng EntityManager sẵn có của service; không tra thấy (id lạ, bản ghi đã xoá)
     * thì giữ nguyên giá trị null — không bịa dữ liệu.
     */
    private SubmissionResponse enrich(SubmissionResponse response) {
        String contestTitle = null;
        try {
            Contest contest = entityManager.find(Contest.class, Long.valueOf(response.contestId()));
            if (contest != null) contestTitle = contest.getTitle();
        } catch (RuntimeException ignored) {
            // contestId không phải số hoặc cuộc thi không còn — giữ contestTitle null.
        }
        User author = null;
        try {
            author = entityManager.find(User.class, response.participantId());
        } catch (RuntimeException ignored) {
            // Không tra được tác giả — giữ authorName/authorEmail null.
        }
        return response.withContext(
                contestTitle,
                author == null ? null : author.getName(),
                author == null ? null : author.getEmail());
    }

    /**
     * Organizer/Admin phải được adapter TV2 xác nhận quyền quản lý bài id. Khóa bài PENDING, chặn yêu cầu
     * trùng đang chờ.
     * Ghi lịch sử trước khi chuyển evidenceState sang REQUESTED; trạng thái bài vẫn PENDING để tương thích
     * TV4.
     */
    public void requestEvidence(String id, VerificationReasonRequest q) {
        Actor a = actors.require(Role.ORGANIZER, Role.ADMIN);
        Submission initial = find(id);
        ports.contests().lockManagement(initial.getContestId(), a);
        Submission s = locked(id);
        pending(s);
        if (s.getEvidenceState() == com.example.backend.enums.EvidenceState.REQUESTED)
            throw new Tv3Exception(409, "Đã có yêu cầu bằng chứng chưa hoàn tất");
        verification.record(
                s,
                a,
                "EVIDENCE_REQUESTED",
                q.reason(),
                s.getStatus(),
                com.example.backend.enums.EvidenceState.REQUESTED,
                null);
        s.setEvidenceState(com.example.backend.enums.EvidenceState.REQUESTED);
        submissions.saveAndFlush(s);
    }

    /**
     * Chỉ chủ bài id đang PENDING/REQUESTED được cung cấp file. Yêu cầu của Organizer cho phép bổ sung sau
     * hạn nộp nhưng không đổi tác phẩm.
     * Upload private, lưu ID bằng chứng trong sự kiện và chuyển PROVIDED trong cùng transaction; lỗi
     * upload/DB không được để workflow tiến một nửa.
     */
    public void provideEvidence(String id, EvidenceNoteRequest q, MultipartFile file) {
        Actor a = actors.require(Role.PARTICIPANT);
        Submission s = locked(id);
        owned(s, a);
        if (s.getStatus() != SubmissionStatus.PENDING && !"AI_AUTO".equals(s.getReviewedBy()))
            throw new Tv3Exception(409, "Chỉ sửa/xóa/duyệt bài PENDING");
        if (s.getEvidenceState() != com.example.backend.enums.EvidenceState.REQUESTED)
            throw new Tv3Exception(409, "Không có yêu cầu bổ sung bằng chứng");
        var asset = images.uploadPrivate(validator.validate(file));
        verification.record(
                s,
                a,
                "EVIDENCE_PROVIDED",
                q.note(),
                s.getStatus(),
                com.example.backend.enums.EvidenceState.PROVIDED,
                asset.publicId());
        s.setEvidenceState(com.example.backend.enums.EvidenceState.PROVIDED);
        submissions.saveAndFlush(s);
    }

    /**
     * Tái sử dụng get để kiểm tra quyền bài id trước khi đọc lịch sử; không tạo một đường đọc bỏ qua
     * ownership/ContestAccess.
     */
    public java.util.List<VerificationEventResponse> verificationHistory(String id) {
        get(id);
        return verification.history(id);
    }

    /**
     * Kiểm tra quyền rồi trả evidenceState và dữ liệu AI; không gọi review hoặc thay đổi quyết định duyệt.
     */
    public VerificationContextResponse verificationContext(String id) {
        get(id);
        return new VerificationContextResponse(find(id).getEvidenceState(), verification.ai(id));
    }

    /**
     * eventId phải thuộc bài id đã được get kiểm tra quyền. storage là provider nội bộ được controller
     * inject, không do client lựa chọn.
     */
    public ImageStorage.StoredImage evidence(String id, String eventId, ImageStorage storage) {
        get(id);
        return storage.readPrivate(verification.evidence(id, eventId));
    }

    /**
     * frameId tùy chọn trong q phải thuộc cuộn của Participant. Khóa cuộn, refresh Frame rồi đối chiếu số
     * khung, hãng, ISO, format và camera.
     * UNIQUE submissions.frame_id vẫn là lớp chặn cuối nếu nhiều request cùng sử dụng Frame.
     */
    private Frame linked(SubmissionRequest q) {
        if (q.frameId() == null || q.frameId().isBlank()) return null;
        Frame f =
                frames.findById(q.frameId())
                        .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy Frame"));
        FilmRoll r = rolls.owned(f.getFilmRoll().getId());
        // Đọc lại sau khóa cuộn vì transaction khác có thể vừa sửa Frame.
        f =
                frames.findById(q.frameId())
                        .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy Frame"));
        entityManager.refresh(f);
        if (f.getFrameNumber() != Integer.parseInt(q.frameNumber())
                || !r.getBrand().equals(q.filmBrand().trim())
                || r.getIso() != q.iso()
                || !r.getFormat().equals(q.format().trim())
                || !r.getCameraBody().equals(q.camera().trim()))
            throw new Tv3Exception(400, "Metadata không khớp FilmRoll/Frame liên kết");
        return f;
    }

    private Submission find(String id) {
        return submissions
                .findById(id)
                .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy bài dự thi"));
    }

    /**
     * Khóa ghi bài id và refresh Entity để không quyết định dựa trên bản PENDING cũ trong persistence
     * context; xung đột version được trả 409.
     */
    private Submission locked(String id) {
        Submission submission =
                submissions
                        .lockById(id)
                        .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy bài dự thi"));
        entityManager.refresh(submission);
        return submission;
    }

    private void owned(Submission s, Actor a) {
        if (!s.getParticipantId().equals(a.id()))
            throw new Tv3Exception(404, "Không tìm thấy bài dự thi");
    }

    private void pending(Submission s) {
        if (s.getStatus() != SubmissionStatus.PENDING)
            throw new Tv3Exception(409, "Chỉ sửa/xóa/duyệt bài PENDING");
    }

    private void apply(Submission s, SubmissionRequest q, Frame frame) {
        s.setTitle(q.title().trim());
        s.setDescription(q.description());
        s.setCategory(q.category());
        s.setFrame(frame);
        s.setMetadata(q.metadata());
    }

    /** Scan nguồn vẫn thuộc Frame; xóa/thay bài chỉ thu hồi ảnh do Submission sở hữu. */
    private void deleteMainAfterCommit(Submission s) {
        if (s.getFrame() == null || !Objects.equals(s.getImagePublicId(), s.getFrame().getScanPublicId()))
            images.deleteAfterCommit(s.getImagePublicId());
    }

    /** Bằng chứng tùy chọn thuộc Submission; khóa theo contest/cuộn/bài và chỉ sửa khi chưa xác minh. */
    public void replaceAsset(String id, String kind, MultipartFile file) {
        Submission s = editableAsset(id);
        if (!kind.equals("negative") && !kind.equals("contact-sheet")) throw new Tv3Exception(400, "Loại bằng chứng không hợp lệ");
        var asset = images.uploadPrivate(validator.validate(file));
        if (kind.equals("negative")) {
            images.deleteAfterCommit(s.getNegativePublicId());
            setNegative(s, asset);
        } else {
            images.deleteAfterCommit(s.getContactSheetPublicId());
            s.setContactSheetPublicId(asset.publicId());
        }
        submissions.saveAndFlush(s);
    }

    /** Gỡ bằng chứng tùy chọn khi còn quyền sửa; chỉ commit DB mới thu hồi ảnh cloud. */
    public void deleteAsset(String id, String kind) {
        Submission s = editableAsset(id);
        if (kind.equals("negative")) {
            images.deleteAfterCommit(s.getNegativePublicId());
            s.setNegativePublicId(null); s.setNegativeUrl(null);
        } else if (kind.equals("contact-sheet")) {
            images.deleteAfterCommit(s.getContactSheetPublicId());
            s.setContactSheetPublicId(null);
        } else throw new Tv3Exception(400, "Loại bằng chứng không hợp lệ");
        submissions.saveAndFlush(s);
    }

    private Submission editableAsset(String id) {
        Actor a = actors.require(Role.PARTICIPANT);
        Submission initial = find(id); owned(initial, a);
        ports.contests().lockEditableContest(initial.getContestId(), a.id(), Instant.now());
        if (initial.getFrame() != null) rolls.owned(initial.getFrame().getFilmRoll().getId());
        Submission s = locked(id); owned(s, a); pending(s);
        if (s.getEvidenceState() != com.example.backend.enums.EvidenceState.NONE || verification.hasHistory(id))
            throw new Tv3Exception(409, "Không đổi bằng chứng sau khi bắt đầu xác minh");
        return s;
    }

    /** Bằng chứng chỉ chủ bài/Organizer có quyền đọc; ảnh scan tái sử dụng được công khai khi VERIFIED. */
    public ImageStorage.StoredImage readAsset(String id, String kind, ImageStorage storage) {
        Submission s = find(id);
        if (!(kind.equals("image") && s.getStatus() == SubmissionStatus.VERIFIED)) get(id);
        String asset = switch (kind) {
            case "image" -> s.getImagePublicId();
            case "negative" -> s.getNegativePublicId();
            case "contact-sheet" -> s.getContactSheetPublicId();
            default -> throw new Tv3Exception(400, "Loại ảnh không hợp lệ");
        };
        if (asset == null) throw new Tv3Exception(404, "Chưa có ảnh");
        if (!asset.startsWith("filmcontest-tv3/private/"))
            throw new Tv3Exception(503, "Ảnh cũ cần di trú riêng; API không chuyển tiếp URL công khai");
        return storage.readPrivate(asset);
    }

    private void setMain(Submission s, ImageStorage.Asset a) {
        s.setImageUrl(a.url());
        s.setImagePublicId(a.publicId());
    }

    private void setNegative(Submission s, ImageStorage.Asset a) {
        s.setNegativeUrl(null);
        s.setNegativePublicId(a.publicId());
    }
}
