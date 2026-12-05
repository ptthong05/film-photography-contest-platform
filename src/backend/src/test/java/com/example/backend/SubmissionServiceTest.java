package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.example.backend.enums.AiAnalysisStatus;
import com.example.backend.dto.*;
import com.example.backend.entity.*;
import com.example.backend.enums.Role;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.exception.Tv3Exception;
import com.example.backend.integration.*;
import com.example.backend.repository.*;
import com.example.backend.service.*;
import com.example.backend.storage.*;

import jakarta.persistence.EntityManager;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.*;

@ExtendWith(MockitoExtension.class)
class SubmissionServiceTest {
    @Mock SubmissionRepository repo;
    @Mock FrameRepository frames;
    @Mock FilmRollService rolls;
    @Mock CurrentActor actors;
    @Mock IntegrationPorts ports;
    @Mock ContestAccess contests;
    @Mock ImageValidator validator;
    @Mock TransactionalImages images;
    @Mock EntityManager em;
    @Mock PerceptualDuplicateService duplicateService;
    @Mock AiModuleAnalysisService aiAnalysisService;
    SubmissionService service;
    Submission s;

    @BeforeEach
    void init() {
        service = new SubmissionService(
                repo, frames, rolls, actors, ports, validator, images, em,
                duplicateService, aiAnalysisService,
                mock(ManualVerification.class), mock(MetadataValidation.class));
        s = new Submission();
        s.setParticipantId("owner");
        s.setContestId("contest");
        s.setStatus(SubmissionStatus.PENDING);
        s.setImageUrl("https://cloud/image");
        s.setImagePublicId("old");
        lenient().when(ports.contests()).thenReturn(contests);
        lenient()
                .when(actors.require(Role.PARTICIPANT))
                .thenReturn(new Actor("owner", Role.PARTICIPANT));
        lenient().when(repo.findById(s.getId())).thenReturn(Optional.of(s));
        lenient().when(repo.lockById(s.getId())).thenReturn(Optional.of(s));
        lenient().when(repo.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void submitsPendingAfterUpload() {
        when(contests.lockParticipation(any(), any(), any(), any())).thenReturn(2);
        when(images.upload(any())).thenReturn(new ImageStorage.Asset("https://cloud/new", "new"));
        var result = service.create(MetadataTest.valid(), null, null);
        assertThat(result.status()).isEqualTo(SubmissionStatus.PENDING);
        assertThat(result.participantId()).isEqualTo("owner");
        verify(repo).saveAndFlush(any());
    }

    @Test
    void rejectsUnapprovedRegistrationBeforeUpload() {
        doThrow(new Tv3Exception(409, "Chưa được duyệt đăng ký"))
                .when(contests)
                .lockParticipation(any(), any(), any(), any());
        assertThatThrownBy(() -> service.create(MetadataTest.valid(), null, null))
                .hasMessageContaining("đăng ký");
        verifyNoInteractions(images);
        verify(repo, never()).saveAndFlush(any());
    }

    @Test
    void rejectsClosedContestBeforeUpload() {
        doThrow(new Tv3Exception(409, "Quá hạn"))
                .when(contests)
                .lockParticipation(any(), any(), any(), any());
        assertThatThrownBy(() -> service.create(MetadataTest.valid(), null, null))
                .hasMessageContaining("Quá hạn");
        verifyNoInteractions(images);
    }

    @Test
    void rejectsQuota() {
        when(contests.lockParticipation(any(), any(), any(), any())).thenReturn(1);
        when(repo.countByContestIdAndParticipantId("contest", "owner")).thenReturn(1L);
        assertThatThrownBy(() -> service.create(MetadataTest.valid(), null, null))
                .hasMessageContaining("giới hạn");
        verifyNoInteractions(images);
    }

    @ParameterizedTest
    @EnumSource(
            value = SubmissionStatus.class,
            names = {"VERIFIED", "REJECTED"})
    void finalStatusesCannotBeEditedOrDeleted(SubmissionStatus status) {
        s.setStatus(status);
        assertThatThrownBy(() -> service.update(s.getId(), MetadataTest.valid(), null, null))
                .hasMessageContaining("PENDING");
        assertThatThrownBy(() -> service.delete(s.getId())).hasMessageContaining("PENDING");
        verifyNoInteractions(images);
    }

    @Test
    void blocksOtherParticipant() {
        s.setParticipantId("someone");
        assertThatThrownBy(() -> service.delete(s.getId())).hasMessageContaining("Không tìm");
    }

    @Test
    void aiAnalysisIncludesComparisonImageFromTheSameContest() {
        organizer();
        AiAnalysisResult analysis = queuedAnalysis("matched-submission");
        when(duplicateService.latest(s.getId()))
                .thenReturn(Optional.of(AiAnalysisResultResponse.fromEntity(analysis)));
        Submission matched = mock(Submission.class);
        when(matched.getId()).thenReturn("matched-submission");
        when(matched.getContestId()).thenReturn("contest");
        when(matched.getImageUrl()).thenReturn("https://cloud/matched-image");
        when(repo.findById("matched-submission")).thenReturn(Optional.of(matched));

        AiAnalysisResultResponse response = service.getAiAnalysis(s.getId()).orElseThrow();

        assertThat(response.matchedSubmissionId()).isEqualTo("matched-submission");
        assertThat(response.matchedSubmissionImageUrl()).isEqualTo("https://cloud/matched-image");
    }

    @Test
    void aiAnalysisDoesNotExposeComparisonImageFromAnotherContest() {
        organizer();
        AiAnalysisResult analysis = queuedAnalysis("other-contest-submission");
        when(duplicateService.latest(s.getId()))
                .thenReturn(Optional.of(AiAnalysisResultResponse.fromEntity(analysis)));
        Submission matched = mock(Submission.class);
        when(matched.getContestId()).thenReturn("another-contest");
        when(repo.findById("other-contest-submission")).thenReturn(Optional.of(matched));

        AiAnalysisResultResponse response = service.getAiAnalysis(s.getId()).orElseThrow();

        assertThat(response.matchedSubmissionId()).isNull();
        assertThat(response.matchedSubmissionImageUrl()).isNull();
    }

    private static AiAnalysisResult queuedAnalysis(String matchedSubmissionId) {
        AiAnalysisResult result = new AiAnalysisResult();
        result.setSubmissionId("submission");
        result.setContestId("contest");
        result.setModelName("PERCEPTUAL_HASH_DCT");
        result.setModelVersion("1");
        result.setMatchedSubmissionId(matchedSubmissionId);
        result.setDuplicateFlag(true);
        result.setStatus(AiAnalysisStatus.QUEUED);
        result.setCheckedAt(java.time.Instant.now());
        return result;
    }

    void organizer() {
        when(actors.require(Role.ORGANIZER, Role.ADMIN))
                .thenReturn(new Actor("organizer", Role.ORGANIZER));
    }

    @Test
    void reviewVerified() {
        organizer();
        var result =
                service.review(
                        s.getId(), new SubmissionStatusRequest(SubmissionStatus.VERIFIED, null));
        assertThat(result.status()).isEqualTo(SubmissionStatus.VERIFIED);
        assertThat(result.reviewedBy()).isEqualTo("organizer");
    }

    @Test
    void rejectionRequiresReasonAndStoresIt() {
        organizer();
        assertThatThrownBy(
                        () ->
                                service.review(
                                        s.getId(),
                                        new SubmissionStatusRequest(
                                                SubmissionStatus.REJECTED, " ")))
                .hasMessageContaining("lý do");
        assertThat(
                        service.review(
                                        s.getId(),
                                        new SubmissionStatusRequest(
                                                SubmissionStatus.REJECTED, " Lỗi metadata "))
                                .rejectionReason())
                .isEqualTo("Lỗi metadata");
    }

    @Test
    void blocksWrongOrganizer() {
        organizer();
        doThrow(new Tv3Exception(403, "Không quản lý")).when(contests).lockManagement(any(), any());
        assertThatThrownBy(
                        () ->
                                service.review(
                                        s.getId(),
                                        new SubmissionStatusRequest(
                                                SubmissionStatus.VERIFIED, null)))
                .hasMessageContaining("Không quản lý");
        verify(repo, never()).saveAndFlush(any());
    }

    @Test
    void blocksReReviewAndPendingTransition() {
        organizer();
        assertThatThrownBy(
                        () ->
                                service.review(
                                        s.getId(),
                                        new SubmissionStatusRequest(
                                                SubmissionStatus.PENDING, null)))
                .hasMessageContaining("Chỉ duyệt");
        s.setStatus(SubmissionStatus.VERIFIED);
        assertThatThrownBy(
                        () ->
                                service.review(
                                        s.getId(),
                                        new SubmissionStatusRequest(
                                                SubmissionStatus.REJECTED, "bad")))
                .hasMessageContaining("PENDING");
    }

    @Test
    void validatesBothFilesBeforeAnyUpload() {
        when(contests.lockParticipation(any(), any(), any(), any())).thenReturn(2);
        var negative =
                new org.springframework.mock.web.MockMultipartFile("negativeFile", new byte[] {1});
        when(validator.validate(isNull())).thenReturn(new byte[] {1});
        when(validator.validate(negative)).thenThrow(new Tv3Exception(400, "Âm bản lỗi"));
        assertThatThrownBy(() -> service.create(MetadataTest.valid(), null, negative))
                .hasMessageContaining("Âm bản lỗi");
        verifyNoInteractions(images);
    }
}
