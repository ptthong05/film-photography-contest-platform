package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.example.backend.dto.*;
import com.example.backend.entity.*;
import com.example.backend.enums.*;
import com.example.backend.exception.Tv3Exception;
import com.example.backend.integration.*;
import com.example.backend.repository.*;
import com.example.backend.security.*;
import com.example.backend.service.*;
import com.example.backend.storage.*;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.*;

import javax.imageio.ImageIO;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("tv3")
@Transactional
@EnabledIfEnvironmentVariable(named = "TV3_TEST_MYSQL_URL", matches = ".+")
class P01IntegrationTest {
    @Test void reviewAliasAndLegacyEndpointUseSameDecisionAndAudit() throws Exception {
        var a = submission(); var b = submission();
        for (var entry : Map.of(a.getId(), "review", b.getId(), "status").entrySet()) {
            mvc.perform(patch("/api/submissions/" + entry.getKey() + "/" + entry.getValue())
                    .header("Authorization", token(Role.ORGANIZER)).contentType("application/json")
                    .content("{\"status\":\"VERIFIED\"}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("VERIFIED"));
            var saved = submissions.findById(entry.getKey()).orElseThrow();
            assertThat(saved.getReviewedBy()).isEqualTo(owner);
            assertThat(saved.getReviewedAt()).isNotNull();
            assertThat(events.findBySubmissionIdOrderByCreatedAtAscIdAsc(entry.getKey())).hasSize(1);
        }
        mvc.perform(patch("/api/submissions/" + a.getId() + "/status")
                .header("Authorization", token(Role.ORGANIZER)).contentType("application/json")
                .content("{\"status\":\"REJECTED\",\"reason\":\"again\"}"))
                .andExpect(status().isConflict());
        assertThat(events.findBySubmissionIdOrderByCreatedAtAscIdAsc(a.getId())).hasSize(1);
    }
    @Test void aliasChecksOrganizerAndRejectionReason() throws Exception {
        var s = submission();
        mvc.perform(patch("/api/submissions/" + s.getId() + "/review")
                .header("Authorization", token(Role.PARTICIPANT)).contentType("application/json")
                .content("{\"status\":\"VERIFIED\"}")).andExpect(status().isForbidden());
        mvc.perform(patch("/api/submissions/" + s.getId() + "/review")
                .header("Authorization", token(Role.ORGANIZER)).contentType("application/json")
                .content("{\"status\":\"REJECTED\",\"reason\":\" \"}"))
                .andExpect(status().isBadRequest());
        assertThat(events.findBySubmissionIdOrderByCreatedAtAscIdAsc(s.getId())).isEmpty();
    }
    @Test void adminStillCannotBypassContestManagement() throws Exception {
        var s = submission();
        doThrow(new Tv3Exception(403, "ownership required")).when(contests).lockManagement(eq("1"), any());
        mvc.perform(patch("/api/submissions/" + s.getId() + "/review")
                .header("Authorization", token(Role.ADMIN)).contentType("application/json")
                .content("{\"status\":\"VERIFIED\"}")).andExpect(status().isForbidden());
        assertThat(events.findBySubmissionIdOrderByCreatedAtAscIdAsc(s.getId())).isEmpty();
    }
    @Test void historicalAiFlagsAreSnapshotNotLiveResult() {
        var s = submission(); organizer();
        when(ai.read(s.getId())).thenReturn(new AiVerificationReader.Snapshot(AiVerificationReader.State.SUCCEEDED, true, false));
        submissionService.review(s.getId(), new SubmissionStatusRequest(SubmissionStatus.VERIFIED, null));
        when(ai.read(s.getId())).thenReturn(new AiVerificationReader.Snapshot(AiVerificationReader.State.FAILED, null, null));
        var history = submissionService.verificationHistory(s.getId()).get(0);
        assertThat(history.aiState()).isEqualTo("SUCCEEDED");
        assertThat(history.aiDuplicate()).isTrue(); assertThat(history.aiGenerated()).isFalse();
        assertThat(s.getStatus()).isEqualTo(SubmissionStatus.VERIFIED);
    }
    @Test void unavailableAiKeepsUnknownFlagsInHistory() {
        var s = submission(); organizer(); when(ai.read(s.getId())).thenThrow(new IllegalStateException("timeout"));
        submissionService.review(s.getId(), new SubmissionStatusRequest(SubmissionStatus.REJECTED, "manual decision"));
        var history = submissionService.verificationHistory(s.getId()).get(0);
        assertThat(history.aiState()).isEqualTo("UNAVAILABLE");
        assertThat(history.aiDuplicate()).isNull(); assertThat(history.aiGenerated()).isNull();
    }
    @Test
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    void reviewRollbackRestoresDecisionAndRemovesAudit() {
        var s = submission(); organizer();
        var tx = new org.springframework.transaction.support.TransactionTemplate(txManager);
        assertThatThrownBy(() -> tx.execute(status -> {
            submissionService.review(s.getId(), new SubmissionStatusRequest(SubmissionStatus.VERIFIED, null));
            throw new IllegalStateException("force rollback");
        })).hasMessageContaining("force rollback");
        var saved = submissions.findById(s.getId()).orElseThrow();
        assertThat(saved.getStatus()).isEqualTo(SubmissionStatus.PENDING);
        assertThat(saved.getReviewedAt()).isNull(); assertThat(saved.getReviewedBy()).isNull();
        assertThat(events.findBySubmissionIdOrderByCreatedAtAscIdAsc(s.getId())).isEmpty();
    }
    @Test
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    void evidenceRollbackRemovesNewCloudAssetAndAudit() throws Exception {
        var s = submission(); organizer();
        submissionService.requestEvidence(s.getId(), new VerificationReasonRequest("proof"));
        auth(owner, Role.PARTICIPANT);
        String asset = "filmcontest-tv3/private/" + UUID.randomUUID();
        when(storage.uploadPrivate(any())).thenReturn(new ImageStorage.Asset("https://example.invalid/private", asset));
        var tx = new org.springframework.transaction.support.TransactionTemplate(txManager);
        byte[] bytes = image().getBytes();
        assertThatThrownBy(() -> tx.execute(status -> {
            submissionService.provideEvidence(s.getId(), new EvidenceNoteRequest("original"),
                    new MockMultipartFile("file", "x.png", "image/png", bytes));
            throw new IllegalStateException("force rollback");
        })).hasMessageContaining("force rollback");
        assertThat(submissions.findById(s.getId()).orElseThrow().getEvidenceState()).isEqualTo(EvidenceState.REQUESTED);
        assertThat(events.findBySubmissionIdOrderByCreatedAtAscIdAsc(s.getId())).hasSize(1);
        verify(storage).delete(asset);
    }
    @Test void historyHasNoUpdateOrDeleteBusinessApi() throws Exception {
        var s = submission(); organizer();
        submissionService.review(s.getId(), new SubmissionStatusRequest(SubmissionStatus.VERIFIED, null));
        String path = "/api/submissions/" + s.getId() + "/verification-history";
        mvc.perform(delete(path).header("Authorization", token(Role.ORGANIZER))).andExpect(status().isMethodNotAllowed());
        mvc.perform(put(path).header("Authorization", token(Role.ORGANIZER))
                .contentType("application/json").content("{}")).andExpect(status().isMethodNotAllowed());
        assertThat(events.findBySubmissionIdOrderByCreatedAtAscIdAsc(s.getId())).hasSize(1);
    }
    @Test void mineAndDetailDoNotExposeAnotherParticipant() throws Exception {
        var mine = submission(); String original = owner;
        auth("other", Role.PARTICIPANT);
        var foreign = new Submission(); foreign.setParticipantId("other"); foreign.setContestId("1");
        foreign.setTitle("Other"); foreign.setCategory("Street"); foreign.setStatus(SubmissionStatus.PENDING);
        foreign.setImageUrl("https://example.invalid/other"); foreign.setImagePublicId(UUID.randomUUID().toString());
        submissions.saveAndFlush(foreign);
        auth(original, Role.PARTICIPANT);
        mvc.perform(get("/api/submissions/mine").header("Authorization", token(Role.PARTICIPANT)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(mine.getId()));
        mvc.perform(get("/api/submissions/" + foreign.getId()).header("Authorization", token(Role.PARTICIPANT)))
                .andExpect(status().isNotFound());
    }
    @Test void pendingDeletionUsesExistingDeadlineAndNoNewWithdrawalState() {
        var s = submission();
        doThrow(new Tv3Exception(409, "deadline")).when(contests).lockEditableContest(eq("1"), eq(owner), any());
        assertThatThrownBy(() -> submissionService.delete(s.getId())).hasMessageContaining("deadline");
        assertThat(submissions.findById(s.getId())).isPresent();
        doNothing().when(contests).lockEditableContest(eq("1"), eq(owner), any());
        submissionService.delete(s.getId());
        assertThat(submissions.findById(s.getId())).isEmpty();
    }
    @Test void createCanReuseScanWithoutCloudUploadAndKeepsUniqueFrame() throws Exception {
        MasterDataItem brand = null;
        for (var entry : List.of(
                Map.entry(MasterDataType.FILM_BRAND, "Kodak"),
                Map.entry(MasterDataType.FILM_STOCK, "Gold"),
                Map.entry(MasterDataType.FILM_FORMAT, "35mm"),
                Map.entry(MasterDataType.CAMERA, "Canon"),
                Map.entry(MasterDataType.LENS, "50mm"),
                Map.entry(MasterDataType.LAB, "Lab"))) {
            var item = new MasterDataItem(); item.setType(entry.getKey()); item.setName(entry.getValue());
            item.setNormalizedName(entry.getValue().toLowerCase(Locale.ROOT)); item.setActive(true);
            item.setScope(entry.getKey() == MasterDataType.FILM_STOCK ? brand.getId() : "");
            if (entry.getKey() == MasterDataType.FILM_STOCK) item.setBrand(brand);
            item = catalogRepo.saveAndFlush(item);
            if (entry.getKey() == MasterDataType.FILM_BRAND) brand = item;
        }
        var f = frame(true);
        when(contests.lockParticipation(anyString(), anyString(), anyString(), any())).thenReturn(10);
        var q = new SubmissionRequest("contest", "Photo", null, "Street", f.getId(), "Kodak", "Gold", 200,
                "Canon", "50mm", "35mm", "1", null, "HN", "Lab", "4000dpi");
        var created = submissionService.create(q, null, null);
        assertThat(created.imageUrls()).containsExactly("/api/submissions/" + created.id() + "/assets/image");
        assertThat(submissions.findById(created.id()).orElseThrow().getImagePublicId()).isEqualTo(f.getScanPublicId());
        verify(storage, never()).upload(any()); verify(storage, never()).uploadPrivate(any());
        assertThatThrownBy(() -> submissionService.create(q, null, null)).hasMessageContaining("Frame đã được nộp");
        when(storage.upload(any())).thenReturn(new ImageStorage.Asset("https://example.invalid/new", "new"));
        submissionService.update(created.id(), q, image(), null);
        assertThat(f.getScanPublicId()).isNotNull();
        // Kiểm tra hành vi cleanup sau rollback, độc lập với listener của module khác.
        org.springframework.test.context.transaction.TestTransaction.flagForRollback();
        org.springframework.test.context.transaction.TestTransaction.end();
        verify(storage).delete("new");
        verify(storage, never()).delete(f.getScanPublicId());
    }
    @Test void evidenceHttpUploadAndDeleteUseRealJwt() throws Exception {
        var s = submission();
        mvc.perform(multipart("/api/submissions/" + s.getId() + "/assets/contact-sheet")
                .file(image()).header("Authorization", token(Role.PARTICIPANT))).andExpect(status().isNoContent());
        assertThat(s.getContactSheetPublicId()).isNotNull();
        mvc.perform(delete("/api/submissions/" + s.getId() + "/assets/contact-sheet")
                .header("Authorization", token(Role.PARTICIPANT))).andExpect(status().isNoContent());
        assertThat(s.getContactSheetPublicId()).isNull();
    }
    @Test
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    void assetEditAndReviewAreSerialized() throws Exception {
        var s = submission(); String id = s.getId();
        byte[] bytes = image().getBytes();
        String participantToken = token(Role.PARTICIPANT), organizerToken = token(Role.ORGANIZER);
        var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        var gate = new java.util.concurrent.CountDownLatch(1);
        try {
            var edit = pool.submit(() -> {
                gate.await();
                return mvc.perform(multipart("/api/submissions/" + id + "/assets/contact-sheet")
                        .file(new MockMultipartFile("file", "x.png", "image/png", bytes))
                        .header("Authorization", participantToken)).andReturn().getResponse().getStatus();
            });
            var review = pool.submit(() -> {
                gate.await();
                return mvc.perform(patch("/api/submissions/" + id + "/status")
                        .header("Authorization", organizerToken).contentType("application/json")
                        .content("{\"status\":\"VERIFIED\"}")).andReturn().getResponse().getStatus();
            });
            gate.countDown();
            int reviewStatus = review.get(20, java.util.concurrent.TimeUnit.SECONDS);
            int editStatus = edit.get(20, java.util.concurrent.TimeUnit.SECONDS);
            // Xung đột optimistic/pessimistic phải được HTTP handler đổi thành 409, không thành 500.
            assertThat(reviewStatus).isIn(200, 409); assertThat(editStatus).isIn(204, 409);
            assertThat(reviewStatus == 200 || editStatus == 204).isTrue();
            var saved = submissions.findById(id).orElseThrow();
            assertThat(saved.getStatus()).isEqualTo(reviewStatus == 200 ? SubmissionStatus.VERIFIED : SubmissionStatus.PENDING);
            assertThat(saved.getContactSheetPublicId() != null).isEqualTo(editStatus == 204);
            assertThat(events.findBySubmissionIdOrderByCreatedAtAscIdAsc(id)).hasSize(reviewStatus == 200 ? 1 : 0);
        } finally { pool.shutdownNow(); }
    }
    @Test void contactSheetRoundTripIsPrivateAndOwned() throws Exception {
        var s = submission();
        submissionService.replaceAsset(s.getId(), "contact-sheet", image());
        assertThat(s.getContactSheetPublicId()).startsWith("filmcontest-tv3/private/");
        var response = submissionService.get(s.getId());
        assertThat(response.contactSheetUrl()).isEqualTo("/api/submissions/" + s.getId() + "/assets/contact-sheet");
        mvc.perform(get(response.contactSheetUrl()).header("Authorization", token(Role.PARTICIPANT)))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"));
        auth("other", Role.PARTICIPANT);
        assertThatThrownBy(() -> submissionService.readAsset(s.getId(), "contact-sheet", storage)).hasMessageContaining("Không tìm");
    }
    @Test void negativeUploadDoesNotExposeProviderUrl() throws Exception {
        var s = submission();
        submissionService.replaceAsset(s.getId(), "negative", image());
        assertThat(s.getNegativeUrl()).isNull();
        assertThat(submissionService.get(s.getId()).negativeUrls()).containsExactly("/api/submissions/" + s.getId() + "/assets/negative");
        assertThat(submissionService.readAsset(s.getId(), "negative", storage)).isNotNull();
    }
    @Test void evidenceMutationRequiresOwnerAndPending() throws Exception {
        var s = submission();
        auth("other", Role.PARTICIPANT);
        assertThatThrownBy(() -> submissionService.replaceAsset(s.getId(), "negative", image())).hasMessageContaining("Không tìm");
        auth(owner, Role.PARTICIPANT);
        s.setStatus(SubmissionStatus.VERIFIED); submissions.flush();
        assertThatThrownBy(() -> submissionService.deleteAsset(s.getId(), "negative")).hasMessageContaining("PENDING");
    }
    @Test void requestedEvidenceCannotBeOverwrittenThroughAssetApi() throws Exception {
        var s = submission(); organizer();
        submissionService.requestEvidence(s.getId(), new VerificationReasonRequest("proof"));
        auth(owner, Role.PARTICIPANT);
        assertThatThrownBy(() -> submissionService.replaceAsset(s.getId(), "contact-sheet", image())).hasMessageContaining("xác minh");
        assertThatThrownBy(() -> submissionService.deleteAsset(s.getId(), "negative")).hasMessageContaining("xác minh");
    }
    @Test void evidenceReplacementAndRemovalKeepOldUntilCommit() throws Exception {
        var s = submission();
        submissionService.replaceAsset(s.getId(), "contact-sheet", image());
        String old = s.getContactSheetPublicId();
        submissionService.replaceAsset(s.getId(), "contact-sheet", image());
        assertThat(s.getContactSheetPublicId()).isNotEqualTo(old);
        submissionService.deleteAsset(s.getId(), "contact-sheet");
        assertThat(s.getContactSheetPublicId()).isNull();
        verify(storage, never()).delete(any());
    }
    @Test void evidenceCloudFailurePreservesExistingAsset() throws Exception {
        var s = submission(); s.setContactSheetPublicId("old"); submissions.flush();
        when(storage.uploadPrivate(any())).thenThrow(new Tv3Exception(502, "cloud"));
        assertThatThrownBy(() -> submissionService.replaceAsset(s.getId(), "contact-sheet", image())).hasMessageContaining("cloud");
        assertThat(s.getContactSheetPublicId()).isEqualTo("old");
        verify(storage, never()).delete(any());
    }
    @Test void invalidEvidenceNeverReachesCloud() {
        var s = submission();
        assertThatThrownBy(() -> submissionService.replaceAsset(s.getId(), "negative",
                new MockMultipartFile("file", "x.png", "image/png", new byte[] {1,2})))
                .isInstanceOf(Tv3Exception.class);
        verify(storage, never()).uploadPrivate(any());
    }
    @Test void anonymousCannotReadEvidenceEvenWhenVerified() throws Exception {
        var s = submission(); s.setStatus(SubmissionStatus.VERIFIED);
        s.setNegativePublicId("filmcontest-tv3/private/" + UUID.randomUUID()); submissions.flush();
        SecurityContextHolder.clearContext();
        mvc.perform(get("/api/submissions/" + s.getId() + "/assets/negative")).andExpect(status().isUnauthorized());
    }
    @Test void organizerMustManageContestToReadEvidence() throws Exception {
        var s = submission(); s.setContactSheetPublicId("filmcontest-tv3/private/" + UUID.randomUUID()); submissions.flush();
        organizer(); doThrow(new Tv3Exception(403, "denied")).when(contests).lockManagement(eq("1"), any());
        assertThatThrownBy(() -> submissionService.readAsset(s.getId(), "contact-sheet", storage)).hasMessageContaining("denied");
        verify(storage, never()).readPrivate(any());
    }
    @Test void oldPublicNegativeRequiresExplicitMigration() {
        var s = submission(); s.setNegativeUrl("https://example.invalid/legacy");
        s.setNegativePublicId("filmcontest-tv3/" + UUID.randomUUID()); submissions.flush();
        assertThat(submissionService.get(s.getId()).negativeUrls()).noneMatch(x -> x.contains("example.invalid"));
        assertThatThrownBy(() -> submissionService.readAsset(s.getId(), "negative", storage)).hasMessageContaining("di trú");
        verify(storage, never()).readPrivate(any());
    }
    @Test void scanCannotBeChangedOrRemovedWhileInPortfolio() throws Exception {
        var f = frame(true); String id = portfolio(PortfolioVisibility.PRIVATE); portfolios.add(id, f.getId());
        assertThatThrownBy(() -> scans.upload(f.getFilmRoll().getId(), f.getId(), image())).hasMessageContaining("Portfolio");
        assertThatThrownBy(() -> scans.delete(f.getFilmRoll().getId(), f.getId())).hasMessageContaining("tham chiếu");
        assertThatThrownBy(() -> frameService.update(f.getFilmRoll().getId(), f.getId(), new FrameRequest(2, null))).hasMessageContaining("Portfolio");
    }
    @Test void scanDeleteRequiresOwnerAndMatchingRoll() {
        var f = frame(true);
        assertThatThrownBy(() -> scans.delete(roll(), f.getId())).hasMessageContaining("Không tìm");
        auth("other", Role.PARTICIPANT);
        assertThatThrownBy(() -> scans.delete(f.getFilmRoll().getId(), f.getId())).hasMessageContaining("Không tìm");
    }
    @Test void unusedScanCanBeRemovedWithoutDeletingFrame() {
        var f = frame(true); scans.delete(f.getFilmRoll().getId(), f.getId());
        assertThat(frames.findById(f.getId())).isPresent(); assertThat(f.getScanPublicId()).isNull();
        verify(storage, never()).delete(any());
    }
    @Test void submissionReferencedScanCannotBeDeleted() {
        var f = frame(true); var s = submission(); s.setFrame(f); submissions.flush();
        assertThatThrownBy(() -> scans.delete(f.getFilmRoll().getId(), f.getId())).hasMessageContaining("tham chiếu");
    }
    @Test void deletingSubmissionNeverDeletesSharedScan() {
        var f = frame(true); var s = submission(); s.setFrame(f); s.setImagePublicId(f.getScanPublicId()); submissions.flush();
        submissionService.delete(s.getId());
        assertThat(frames.findById(f.getId()).orElseThrow().getScanPublicId()).isNotNull();
        verify(storage, never()).delete(any());
        assertThat(org.springframework.transaction.support.TransactionSynchronizationManager.getSynchronizations()).isEmpty();
    }
    @Test void verifiedReusedImageIsPublicButPendingImageIsNot() {
        var s = submission(); s.setImagePublicId("filmcontest-tv3/private/" + UUID.randomUUID()); submissions.flush();
        SecurityContextHolder.clearContext();
        assertThatThrownBy(() -> submissionService.readAsset(s.getId(), "image", storage)).hasMessageContaining("đăng nhập");
        auth(owner, Role.PARTICIPANT); s.setStatus(SubmissionStatus.VERIFIED); submissions.flush();
        SecurityContextHolder.clearContext();
        assertThat(submissionService.readAsset(s.getId(), "image", storage)).isNotNull();
    }
    @Test
    void submissionCreateAndUpdateValidateCatalogAndKeepSnapshot() throws Exception {
        MasterDataItem brand = null;
        for (var entry : List.of(
                Map.entry(MasterDataType.FILM_BRAND, "Kodak"),
                Map.entry(MasterDataType.FILM_STOCK, "Gold"),
                Map.entry(MasterDataType.FILM_FORMAT, "35mm"),
                Map.entry(MasterDataType.CAMERA, "Canon"),
                Map.entry(MasterDataType.LENS, "50mm"),
                Map.entry(MasterDataType.LAB, "Lab"))) {
            var item = new MasterDataItem(); item.setType(entry.getKey()); item.setName(entry.getValue());
            item.setNormalizedName(entry.getValue().toLowerCase(Locale.ROOT)); item.setActive(true);
            item.setScope(entry.getKey() == MasterDataType.FILM_STOCK ? brand.getId() : "");
            if (entry.getKey() == MasterDataType.FILM_STOCK) item.setBrand(brand);
            item = catalogRepo.saveAndFlush(item);
            if (entry.getKey() == MasterDataType.FILM_BRAND) brand = item;
        }
        when(contests.lockParticipation(anyString(), anyString(), anyString(), any())).thenReturn(10);
        when(storage.upload(any())).thenReturn(new ImageStorage.Asset("https://example.invalid/photo", "asset"));
        var created = submissionService.create(P02MetadataTest.request(6400, "1"), image(), null);
        var edited = submissionService.update(created.id(), P02MetadataTest.request(25, "2"), null, null);
        assertThat(submissions.findById(edited.id()).orElseThrow().getMetadata().getIso()).isEqualTo(25);
        brand.setActive(false); catalogRepo.flush();
        assertThatThrownBy(() -> submissionService.update(created.id(), P02MetadataTest.request(25, "2"), null, null))
                .hasMessageContaining("FILM_BRAND");
        assertThat(submissionService.get(created.id()).metadata().getFilmBrand()).isEqualTo("Kodak");
    }
    @Test
    void providedEvidenceAlsoLocksArtworkAgainstLaterChanges() throws Exception {
        Submission s = submission();
        organizer();
        submissionService.requestEvidence(s.getId(), new VerificationReasonRequest("proof"));
        auth(owner, Role.PARTICIPANT);
        submissionService.provideEvidence(s.getId(), new EvidenceNoteRequest(null), image());
        SubmissionRequest q = new SubmissionRequest("1", "Changed", null, "Street", null,
                "Kodak", "Gold", 200, "Canon", "50mm", "35mm", "1", null, "HN", "Lab", "scan");
        assertThatThrownBy(() -> submissionService.update(s.getId(), q, null, null))
                .hasMessageContaining("bằng chứng");
        assertThat(s.getTitle()).isEqualTo("Photo");
    }
    @DynamicPropertySource
    static void db(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", () -> System.getenv("TV3_TEST_MYSQL_URL"));
        r.add("spring.datasource.username", () -> System.getenv("TV3_TEST_MYSQL_USER"));
        r.add("spring.datasource.password", () -> System.getenv("TV3_TEST_MYSQL_PASSWORD"));
    }

    @Autowired MasterDataService catalog;
    @Autowired MasterDataRepository catalogRepo;
    @Autowired PortfolioService portfolios;
    @Autowired PortfolioRepository portfolioRepo;
    @Autowired FilmRollService rolls;
    @Autowired FrameService frameService;
    @Autowired FrameScanService scans;
    @Autowired FrameRepository frames;
    @Autowired FilmRollRepository rollRepo;
    @Autowired SubmissionRepository submissions;
    @Autowired SubmissionService submissionService;
    @Autowired VerificationEventRepository events;
    @Autowired MockMvc mvc;
    @Autowired JwtService jwt;
    @Autowired org.springframework.transaction.PlatformTransactionManager txManager;
    @MockBean ImageStorage storage;
    @MockBean ContestAccess contests;
    @MockBean AiVerificationReader ai;
    String owner;

    @BeforeEach
    void setup() {
        // Callback rollback của test trước chạy sau reset mock; tách lịch sử tương tác giữa các test.
        clearInvocations(storage);
        owner = UUID.randomUUID().toString();
        auth(owner, Role.PARTICIPANT);
        when(storage.uploadPrivate(any()))
                .thenAnswer(
                        i ->
                                new ImageStorage.Asset(
                                        "https://example.invalid/private",
                                        "filmcontest-tv3/private/" + UUID.randomUUID()));
        when(storage.readPrivate(anyString()))
                .thenReturn(new ImageStorage.StoredImage(new byte[] {1, 2}, "image/png"));
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    void auth(String id, Role role) {
        SecurityContextHolder.getContext()
                .setAuthentication(
                        new UsernamePasswordAuthenticationToken(
                                new AuthenticatedUser(id, id + "@example.test", role),
                                null,
                                List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }

    String token(Role role) {
        return "Bearer " + jwt.generateToken(owner, owner + "@example.test", role.name());
    }

    String brand() {
        auth(owner, Role.ADMIN);
        return catalog.create(
                        new MasterDataRequest(
                                MasterDataType.FILM_BRAND,
                                "Brand " + UUID.randomUUID(),
                                null,
                                true))
                .id();
    }

    String roll() {
        auth(owner, Role.PARTICIPANT);
        return rolls.create(new FilmRollRequest("Roll", "Kodak", 200, "35mm", "Canon", 36, null))
                .id();
    }

    Frame frame(boolean withScan) {
        String roll = roll();
        String id = frameService.create(roll, new FrameRequest(1, null)).id();
        Frame f = frames.findById(id).orElseThrow();
        if (withScan) {
            f.setScanPublicId("filmcontest-tv3/private/" + UUID.randomUUID());
            frames.saveAndFlush(f);
        }
        return f;
    }

    String portfolio(PortfolioVisibility visibility) {
        auth(owner, Role.PARTICIPANT);
        return portfolios.create(new PortfolioRequest("Album", null, visibility)).id();
    }

    Submission submission() {
        Submission s = new Submission();
        s.setParticipantId(owner);
        s.setContestId("1");
        s.setCategory("Street");
        s.setTitle("Photo");
        s.setStatus(SubmissionStatus.PENDING);
        s.setImageUrl("https://example.invalid/image");
        s.setImagePublicId(UUID.randomUUID().toString());
        s.setMetadata(MetadataTest.valid().metadata());
        return submissions.saveAndFlush(s);
    }

    void organizer() {
        auth("organizer", Role.ORGANIZER);
    }

    MockMultipartFile image() throws Exception {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(2, 2, BufferedImage.TYPE_INT_RGB), "png", out);
        return new MockMultipartFile("file", "x.png", "image/png", out.toByteArray());
    }

    @Test
    void catalogCrudAndSoftDelete() {
        String id = brand();
        var updated =
                catalog.update(
                        id,
                        new MasterDataRequest(MasterDataType.FILM_BRAND, "Renamed", null, true));
        assertThat(updated.name()).isEqualTo("Renamed");
        catalog.delete(id);
        assertThat(catalogRepo.findById(id)).isPresent();
        assertThat(catalog.get(id).active()).isFalse();
        auth(owner, Role.PARTICIPANT);
        assertThatThrownBy(() -> catalog.get(id)).hasMessageContaining("Không tìm");
    }

    @Test
    void catalogRejectsDuplicateNormalizedName() {
        auth(owner, Role.ADMIN);
        catalog.create(new MasterDataRequest(MasterDataType.CAMERA, " Nikon   F3 ", null, true));
        assertThatThrownBy(
                        () ->
                                catalog.create(
                                        new MasterDataRequest(
                                                MasterDataType.CAMERA, "nikon f3", null, true)))
                .hasMessageContaining("đã tồn tại");
    }

    @Test
    void catalogDatabaseUniqueCannotBeBypassed() {
        String id = brand();
        MasterDataItem original = catalogRepo.findById(id).orElseThrow();
        MasterDataItem copy = new MasterDataItem();
        copy.setType(original.getType());
        copy.setName(original.getName());
        copy.setNormalizedName(original.getNormalizedName());
        copy.setScope("");
        copy.setActive(true);
        assertThatThrownBy(() -> catalogRepo.saveAndFlush(copy))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    @Test
    void stockRequiresActiveBrandAndAllowsSameNameAcrossBrands() {
        String a = brand(), b = brand();
        catalog.create(new MasterDataRequest(MasterDataType.FILM_STOCK, "Gold", a, true));
        catalog.create(new MasterDataRequest(MasterDataType.FILM_STOCK, "Gold", b, true));
        catalog.delete(a);
        assertThatThrownBy(
                        () ->
                                catalog.create(
                                        new MasterDataRequest(
                                                MasterDataType.FILM_STOCK, "Other", a, true)))
                .hasMessageContaining("không còn sử dụng");
    }

    @Test
    void stockHiddenWhenParentDeactivated() {
        String b = brand();
        String stock =
                catalog.create(new MasterDataRequest(MasterDataType.FILM_STOCK, "Gold", b, true))
                        .id();
        catalog.delete(b);
        auth(owner, Role.PARTICIPANT);
        assertThat(catalog.list(MasterDataType.FILM_STOCK, false))
                .noneMatch(i -> i.id().equals(stock));
    }

    @Test
    void stockWithoutBrandAndWrongParentAreRejected() {
        auth(owner, Role.ADMIN);
        assertThatThrownBy(
                        () ->
                                catalog.create(
                                        new MasterDataRequest(
                                                MasterDataType.FILM_STOCK, "Gold", null, true)))
                .hasMessageContaining("phải thuộc");
        String camera =
                catalog.create(new MasterDataRequest(MasterDataType.CAMERA, "Canon", null, true))
                        .id();
        assertThatThrownBy(
                        () ->
                                catalog.create(
                                        new MasterDataRequest(
                                                MasterDataType.FILM_STOCK, "Gold", camera, true)))
                .hasMessageContaining("Hãng phim");
    }

    @Test
    void participantCannotWriteMasterDataOrReadInactive() {
        assertThatThrownBy(
                        () ->
                                catalog.create(
                                        new MasterDataRequest(
                                                MasterDataType.LENS, "50mm", null, true)))
                .hasMessageContaining("không có quyền");
        assertThatThrownBy(() -> catalog.list(null, true)).hasMessageContaining("Chỉ Admin");
    }

    @Test
    void catalogRenameDoesNotRewriteSubmissionSnapshot() {
        Submission s = submission();
        String brand = brand();
        catalog.update(
                brand, new MasterDataRequest(MasterDataType.FILM_BRAND, "New Name", null, true));
        assertThat(submissions.findById(s.getId()).orElseThrow().getMetadata().getFilmBrand())
                .isEqualTo("Kodak");
    }

    @Test
    void jwtAdminCanCreateCatalogAndParticipantCannot() throws Exception {
        String json =
                "{\"type\":\"LAB\",\"name\":\"Lab " + UUID.randomUUID() + "\",\"active\":true}";
        mvc.perform(
                        post("/api/master-data")
                                .header("Authorization", token(Role.PARTICIPANT))
                                .contentType("application/json")
                                .content(json))
                .andExpect(status().isForbidden());
        mvc.perform(
                        post("/api/master-data")
                                .header("Authorization", token(Role.ADMIN))
                                .contentType("application/json")
                                .content(json))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("LAB"));
    }

    @Test
    void jwtCatalogValidationAndAnonymousReadDenied() throws Exception {
        mvc.perform(get("/api/master-data")).andExpect(status().is4xxClientError());
        mvc.perform(
                        post("/api/master-data")
                                .header("Authorization", token(Role.ADMIN))
                                .contentType("application/json")
                                .content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void portfolioCrudNeverDeletesFrameOrImage() {
        Frame f = frame(true);
        String id = portfolio(PortfolioVisibility.PRIVATE);
        portfolios.add(id, f.getId());
        assertThat(portfolios.get(id).frames()).hasSize(1);
        portfolios.update(id, new PortfolioRequest("New", null, PortfolioVisibility.PUBLIC));
        assertThat(portfolios.publicView(id).title()).isEqualTo("New");
        portfolios.delete(id);
        assertThat(frames.findById(f.getId())).isPresent();
        verify(storage, never()).delete(any());
        verify(storage, never()).uploadPrivate(any());
    }

    @Test
    void portfolioRemoveFrameKeepsOriginal() {
        Frame f = frame(true);
        String id = portfolio(PortfolioVisibility.PRIVATE);
        portfolios.add(id, f.getId());
        assertThat(portfolios.remove(id, f.getId()).frames()).isEmpty();
        assertThat(frames.findById(f.getId())).isPresent();
    }

    @Test
    void portfolioDuplicateAddIsIdempotent() {
        Frame f = frame(true);
        String id = portfolio(PortfolioVisibility.PRIVATE);
        portfolios.add(id, f.getId());
        assertThat(portfolios.add(id, f.getId()).frames()).hasSize(1);
    }

    @Test
    void privatePortfolioCannotBeReadOrChangedByAnotherParticipant() {
        String id = portfolio(PortfolioVisibility.PRIVATE);
        auth("other", Role.PARTICIPANT);
        assertThatThrownBy(() -> portfolios.get(id)).hasMessageContaining("Không tìm");
        assertThatThrownBy(
                        () ->
                                portfolios.update(
                                        id,
                                        new PortfolioRequest(
                                                "stolen", null, PortfolioVisibility.PUBLIC)))
                .hasMessageContaining("Không tìm");
    }

    @Test
    void cannotAddOtherOwnersFrame() {
        Frame f = frame(true);
        auth("other", Role.PARTICIPANT);
        String id =
                portfolios
                        .create(new PortfolioRequest("Other", null, PortfolioVisibility.PRIVATE))
                        .id();
        assertThatThrownBy(() -> portfolios.add(id, f.getId())).hasMessageContaining("Không tìm");
    }

    @Test
    void frameNeedsScanBeforePortfolioLink() {
        Frame f = frame(false);
        String id = portfolio(PortfolioVisibility.PRIVATE);
        assertThatThrownBy(() -> portfolios.add(id, f.getId()))
                .hasMessageContaining("chưa có ảnh scan");
    }

    @Test
    void publicEndpointDoesNotExposePrivatePortfolio() throws Exception {
        String id = portfolio(PortfolioVisibility.PRIVATE);
        mvc.perform(get("/api/portfolios/public/" + id)).andExpect(status().isNotFound());
    }

    @Test
    void anonymousPublicPortfolioContainsOnlyProxyScanPath() throws Exception {
        Frame f = frame(true);
        String id = portfolio(PortfolioVisibility.PUBLIC);
        portfolios.add(id, f.getId());
        mvc.perform(get("/api/portfolios/public/" + id))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.frames[0].scanPath")
                                .value("/api/frames/" + f.getId() + "/scan"));
    }

    @Test
    void linkedFrameCannotBeDeleted() {
        Frame f = frame(true);
        String id = portfolio(PortfolioVisibility.PRIVATE);
        portfolios.add(id, f.getId());
        assertThatThrownBy(() -> frameService.delete(f.getFilmRoll().getId(), f.getId()))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    @Test
    void scanUsesPrivateStorageAndDoesNotDeleteOldBeforeCommit() throws Exception {
        Frame f = frame(true);
        String old = f.getScanPublicId();
        scans.upload(f.getFilmRoll().getId(), f.getId(), image());
        assertThat(f.getScanPublicId()).isNotEqualTo(old);
        verify(storage).uploadPrivate(any());
        verify(storage, never()).delete(any());
    }

    @Test
    void invalidScanRejectedBeforeCloudUpload() {
        Frame f = frame(false);
        assertThatThrownBy(
                        () ->
                                scans.upload(
                                        f.getFilmRoll().getId(),
                                        f.getId(),
                                        new MockMultipartFile("file", new byte[] {1, 2})))
                .isInstanceOf(Tv3Exception.class);
        verify(storage, never()).uploadPrivate(any());
    }

    @Test
    void cloudFailureKeepsExistingScan() throws Exception {
        Frame f = frame(true);
        String old = f.getScanPublicId();
        when(storage.uploadPrivate(any())).thenThrow(new Tv3Exception(502, "cloud lỗi"));
        assertThatThrownBy(() -> scans.upload(f.getFilmRoll().getId(), f.getId(), image()))
                .hasMessageContaining("cloud lỗi");
        assertThat(f.getScanPublicId()).isEqualTo(old);
    }

    @Test
    void otherParticipantCannotReadPrivateScan() {
        Frame f = frame(true);
        auth("other", Role.PARTICIPANT);
        assertThatThrownBy(() -> scans.read(f.getId())).hasMessageContaining("Không tìm");
        verify(storage, never()).readPrivate(any());
    }

    @Test
    void anonymousCanReadPublicScanWithNoStore() throws Exception {
        Frame f = frame(true);
        String id = portfolio(PortfolioVisibility.PUBLIC);
        portfolios.add(id, f.getId());
        mvc.perform(get("/api/frames/" + f.getId() + "/scan"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(content().contentType("image/png"));
    }

    @Test
    void makingPortfolioPrivateRevokesPublicScanAccess() {
        Frame f = frame(true);
        String id = portfolio(PortfolioVisibility.PUBLIC);
        portfolios.add(id, f.getId());
        portfolios.update(id, new PortfolioRequest("private", null, PortfolioVisibility.PRIVATE));
        SecurityContextHolder.clearContext();
        assertThatThrownBy(() -> scans.read(f.getId())).hasMessageContaining("đăng nhập");
    }

    @Test
    void fullEvidenceWorkflowKeepsVerifiedContractAndHistory() throws Exception {
        Submission s = submission();
        organizer();
        submissionService.requestEvidence(s.getId(), new VerificationReasonRequest("Cần âm bản"));
        auth(owner, Role.PARTICIPANT);
        submissionService.provideEvidence(
                s.getId(), new EvidenceNoteRequest("Âm bản gốc"), image());
        organizer();
        submissionService.review(
                s.getId(),
                new SubmissionStatusRequest(SubmissionStatus.VERIFIED, "Đối chiếu thủ công"));
        var history = submissionService.verificationHistory(s.getId());
        assertThat(history)
                .extracting(VerificationEventResponse::action)
                .containsExactly("EVIDENCE_REQUESTED", "EVIDENCE_PROVIDED", "VERIFIED");
        assertThat(s.getStatus()).isEqualTo(SubmissionStatus.VERIFIED);
        assertThat(history.get(1).evidencePath()).isNotNull();
        assertThat(history)
                .allMatch(
                        h ->
                                h.actorId() != null
                                        && h.createdAt() != null
                                        && h.aiState().equals("UNAVAILABLE"));
    }

    @Test
    void outstandingEvidenceBlocksApprovalAndNormalEdit() {
        Submission s = submission();
        organizer();
        submissionService.requestEvidence(s.getId(), new VerificationReasonRequest("proof"));
        assertThatThrownBy(
                        () ->
                                submissionService.review(
                                        s.getId(),
                                        new SubmissionStatusRequest(
                                                SubmissionStatus.VERIFIED, null)))
                .hasMessageContaining("bằng chứng");
        auth(owner, Role.PARTICIPANT);
        assertThatThrownBy(
                        () ->
                                submissionService.update(
                                        s.getId(),
                                        new SubmissionRequest(
                                                "1", "Photo", null, "Street", null, "Kodak", "Gold",
                                                200, "Canon", "50mm", "35mm", "1", null, "HN",
                                                "Lab", "scan"),
                                        null,
                                        null))
                .hasMessageContaining("bằng chứng");
    }

    @Test
    void organizerMustManageContestForEvidenceAndReview() {
        Submission s = submission();
        organizer();
        doThrow(new Tv3Exception(403, "Không quản lý cuộc thi"))
                .when(contests)
                .lockManagement(eq("1"), any());
        assertThatThrownBy(
                        () ->
                                submissionService.requestEvidence(
                                        s.getId(), new VerificationReasonRequest("proof")))
                .hasMessageContaining("Không quản lý");
        assertThat(events.findBySubmissionIdOrderByCreatedAtAscIdAsc(s.getId())).isEmpty();
    }

    @Test
    void evidenceCannotBeProvidedWithoutRequestOrByOtherOwner() throws Exception {
        Submission s = submission();
        assertThatThrownBy(
                        () ->
                                submissionService.provideEvidence(
                                        s.getId(), new EvidenceNoteRequest(null), image()))
                .hasMessageContaining("Không có yêu cầu");
        organizer();
        submissionService.requestEvidence(s.getId(), new VerificationReasonRequest("proof"));
        auth("other", Role.PARTICIPANT);
        assertThatThrownBy(
                        () ->
                                submissionService.provideEvidence(
                                        s.getId(), new EvidenceNoteRequest(null), image()))
                .hasMessageContaining("Không tìm");
    }

    @Test
    void rejectionRecordsReasonAndDoesNotReopen() {
        Submission s = submission();
        organizer();
        submissionService.review(
                s.getId(),
                new SubmissionStatusRequest(SubmissionStatus.REJECTED, "Không đủ điều kiện"));
        assertThat(submissionService.verificationHistory(s.getId()).get(0).reason())
                .isEqualTo("Không đủ điều kiện");
        assertThatThrownBy(
                        () ->
                                submissionService.requestEvidence(
                                        s.getId(), new VerificationReasonRequest("proof")))
                .hasMessageContaining("PENDING");
    }

    @Test
    void aiFailureDoesNotDecideApproval() {
        Submission s = submission();
        when(ai.read(s.getId())).thenThrow(new IllegalStateException("timeout"));
        organizer();
        assertThat(submissionService.verificationContext(s.getId()).ai().state())
                .isEqualTo(AiVerificationReader.State.UNAVAILABLE);
        submissionService.review(
                s.getId(),
                new SubmissionStatusRequest(SubmissionStatus.VERIFIED, "Đã xác minh trực tiếp"));
        assertThat(s.getStatus()).isEqualTo(SubmissionStatus.VERIFIED);
    }

    @Test
    void readsActualAiStateWithoutAutoChangingSubmission() {
        Submission s = submission();
        when(ai.read(s.getId()))
                .thenReturn(
                        new AiVerificationReader.Snapshot(
                                AiVerificationReader.State.SUCCEEDED, true, true));
        assertThat(submissionService.verificationContext(s.getId()).ai().duplicate()).isTrue();
        assertThat(s.getStatus()).isEqualTo(SubmissionStatus.PENDING);
    }

    @Test
    void evidenceHistoryCannotBeDeletedOrReadByAnotherParticipant() {
        Submission s = submission();
        organizer();
        submissionService.requestEvidence(s.getId(), new VerificationReasonRequest("proof"));
        auth(owner, Role.PARTICIPANT);
        assertThatThrownBy(() -> submissionService.delete(s.getId()))
                .hasMessageContaining("lịch sử");
        auth("other", Role.PARTICIPANT);
        assertThatThrownBy(() -> submissionService.verificationHistory(s.getId()))
                .hasMessageContaining("Không tìm");
    }

    @Test
    void repeatedEvidenceRequestConflictsWithoutDuplicateHistory() {
        Submission s = submission();
        organizer();
        submissionService.requestEvidence(s.getId(), new VerificationReasonRequest("proof"));
        assertThatThrownBy(
                        () ->
                                submissionService.requestEvidence(
                                        s.getId(), new VerificationReasonRequest("again")))
                .hasMessageContaining("Đã có");
        assertThat(events.findBySubmissionIdOrderByCreatedAtAscIdAsc(s.getId())).hasSize(1);
    }

    @Test
    void evidenceApiUsesJwtAndValidatesReason() throws Exception {
        Submission s = submission();
        mvc.perform(
                        post("/api/submissions/" + s.getId() + "/evidence-requests")
                                .header("Authorization", token(Role.PARTICIPANT))
                                .contentType("application/json")
                                .content("{\"reason\":\"proof\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(
                        post("/api/submissions/" + s.getId() + "/evidence-requests")
                                .header("Authorization", token(Role.ORGANIZER))
                                .contentType("application/json")
                                .content("{\"reason\":\" \"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @Transactional(
            propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    void concurrentEvidenceRequestsCreateOnlyOneHistoryEvent() throws Exception {
        String id =
                new org.springframework.transaction.support.TransactionTemplate(txManager)
                        .execute(status -> submission().getId());
        var gate = new java.util.concurrent.CountDownLatch(2);
        doAnswer(
                        invocation -> {
                            gate.countDown();
                            if (!gate.await(10, java.util.concurrent.TimeUnit.SECONDS))
                                throw new IllegalStateException("timeout");
                            return null;
                        })
                .when(contests)
                .lockManagement(any(), any());
        var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        java.util.concurrent.Callable<Integer> request =
                () -> {
                    auth("organizer", Role.ORGANIZER);
                    try {
                        submissionService.requestEvidence(
                                id, new VerificationReasonRequest("proof"));
                        return 200;
                    } catch (Tv3Exception e) {
                        return e.status();
                    } catch (org.springframework.dao.ConcurrencyFailureException e) {
                        return 409;
                    } finally {
                        SecurityContextHolder.clearContext();
                    }
                };
        try {
            var a = pool.submit(request);
            var b = pool.submit(request);
            assertThat(
                            List.of(
                                    a.get(20, java.util.concurrent.TimeUnit.SECONDS),
                                    b.get(20, java.util.concurrent.TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
            assertThat(events.findBySubmissionIdOrderByCreatedAtAscIdAsc(id)).hasSize(1);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void evidenceDownloadRequiresOwnerOrOrganizerAndHidesPublicId() throws Exception {
        Submission s = submission();
        organizer();
        submissionService.requestEvidence(s.getId(), new VerificationReasonRequest("proof"));
        auth(owner, Role.PARTICIPANT);
        submissionService.provideEvidence(s.getId(), new EvidenceNoteRequest(null), image());
        var proof = submissionService.verificationHistory(s.getId()).get(1);
        mvc.perform(get(proof.evidencePath()).header("Authorization", token(Role.PARTICIPANT)))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"));
        String other = "Bearer " + jwt.generateToken("other", "other@example.test", "PARTICIPANT");
        mvc.perform(get(proof.evidencePath()).header("Authorization", other))
                .andExpect(status().isNotFound());
        mvc.perform(get(proof.evidencePath())).andExpect(status().isUnauthorized());
    }

    @Test
    void evidenceCannotBeDownloadedThroughAnotherSubmission() throws Exception {
        Submission s = submission(), other = submission();
        organizer();
        submissionService.requestEvidence(s.getId(), new VerificationReasonRequest("proof"));
        auth(owner, Role.PARTICIPANT);
        submissionService.provideEvidence(s.getId(), new EvidenceNoteRequest(null), image());
        String eventId = submissionService.verificationHistory(s.getId()).get(1).id();
        assertThatThrownBy(() -> submissionService.evidence(other.getId(), eventId, storage))
                .hasMessageContaining("Không tìm");
    }

    @Test
    void evidenceCloudFailureDoesNotAdvanceWorkflow() throws Exception {
        Submission s = submission();
        organizer();
        submissionService.requestEvidence(s.getId(), new VerificationReasonRequest("proof"));
        auth(owner, Role.PARTICIPANT);
        when(storage.uploadPrivate(any())).thenThrow(new Tv3Exception(502, "cloud lỗi"));
        assertThatThrownBy(
                        () ->
                                submissionService.provideEvidence(
                                        s.getId(), new EvidenceNoteRequest(null), image()))
                .hasMessageContaining("cloud lỗi");
        assertThat(s.getEvidenceState()).isEqualTo(EvidenceState.REQUESTED);
        assertThat(events.findBySubmissionIdOrderByCreatedAtAscIdAsc(s.getId())).hasSize(1);
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.EnumSource(
            value = AiVerificationReader.State.class,
            names = {"FAILED", "TIMEOUT", "UNAVAILABLE"})
    void manualReviewRemainsAvailableForEachAiFailureState(AiVerificationReader.State state) {
        Submission s = submission();
        when(ai.read(s.getId())).thenReturn(new AiVerificationReader.Snapshot(state, null, null));
        organizer();
        submissionService.review(
                s.getId(),
                new SubmissionStatusRequest(
                        SubmissionStatus.VERIFIED, "Đã kiểm tra âm bản trực tiếp"));
        assertThat(s.getStatus()).isEqualTo(SubmissionStatus.VERIFIED);
        assertThat(submissionService.verificationHistory(s.getId()).get(0).aiState())
                .isEqualTo(state.name());
    }

    @Test
    void submittedFrameCannotHaveItsScanReplaced() throws Exception {
        Frame f = frame(true);
        Submission s = submission();
        s.setFrame(f);
        submissions.saveAndFlush(s);
        assertThatThrownBy(() -> scans.upload(f.getFilmRoll().getId(), f.getId(), image()))
                .hasMessageContaining("đã nộp");
        verify(storage, never()).uploadPrivate(any());
    }

    @Test
    void jwtEvidenceWorkflowUsesExistingReviewEndpoint() throws Exception {
        Submission s = submission();
        String path = "/api/submissions/" + s.getId();
        mvc.perform(
                        post(path + "/evidence-requests")
                                .header("Authorization", token(Role.ORGANIZER))
                                .contentType("application/json")
                                .content("{\"reason\":\"Provide negative\"}"))
                .andExpect(status().isNoContent());
        mvc.perform(
                        multipart(path + "/evidence")
                                .file(image())
                                .header("Authorization", token(Role.PARTICIPANT))
                                .param("note", "Original negative"))
                .andExpect(status().isNoContent());
        mvc.perform(
                        patch(path + "/status")
                                .header("Authorization", token(Role.ORGANIZER))
                                .contentType("application/json")
                                .content(
                                        "{\"status\":\"VERIFIED\",\"reason\":\"Manually"
                                            + " checked\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("VERIFIED"));
        mvc.perform(
                        get(path + "/verification-history")
                                .header("Authorization", token(Role.PARTICIPANT)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[2].action").value("VERIFIED"));
    }

    @Test
    void jwtScanUploadAndPrivateReadUseOwner() throws Exception {
        Frame f = frame(false);
        mvc.perform(
                        multipart(
                                        "/api/film-rolls/"
                                                + f.getFilmRoll().getId()
                                                + "/frames/"
                                                + f.getId()
                                                + "/scan")
                                .file(image())
                                .header("Authorization", token(Role.PARTICIPANT)))
                .andExpect(status().isNoContent());
        mvc.perform(
                        get("/api/frames/" + f.getId() + "/scan")
                                .header("Authorization", token(Role.PARTICIPANT)))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/png"));
    }
}
