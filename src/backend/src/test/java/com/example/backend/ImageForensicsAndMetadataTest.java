package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.nio.charset.StandardCharsets;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.example.backend.repository.FrameRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.service.ImageForensicsService;
import com.example.backend.service.MetadataConsistencyService;

class ImageForensicsAndMetadataTest {

    @Test
    void detectsDigitalPhoneAndAiSoftwareMarkersWhileAllowingFilmScanners() {
        ImageForensicsService service = new ImageForensicsService();

        byte[] phoneExif = "Exif Apple iPhone 15 Pro Max HDR".getBytes(StandardCharsets.US_ASCII);
        var phoneResult = service.inspect(phoneExif);
        assertThat(phoneResult.flagged()).isTrue();
        assertThat(phoneResult.reasons()).anyMatch(r -> r.contains("iphone"));

        byte[] midjourneyChunk = "tEXtSoftware Midjourney v6 prompt".getBytes(StandardCharsets.US_ASCII);
        var aiResult = service.inspect(midjourneyChunk);
        assertThat(aiResult.flagged()).isTrue();
        assertThat(aiResult.reasons()).anyMatch(r -> r.contains("midjourney"));

        byte[] noritsuScan = "Exif NORITSU KOKI QSS-32_33 Fujifilm SP-3000".getBytes(StandardCharsets.US_ASCII);
        var filmResult = service.inspect(noritsuScan);
        assertThat(filmResult.flagged()).isFalse();
        assertThat(filmResult.reasons()).isEmpty();
    }

    @Test
    void flagsBrandStockConflictAndExtremeIsoWhileAllowingConsistentMetadata() {
        FrameRepository frameRepo = mock(FrameRepository.class);
        SubmissionRepository subRepo = mock(SubmissionRepository.class);
        when(subRepo.findByParticipantId("user-1")).thenReturn(List.of());
        MetadataConsistencyService service = new MetadataConsistencyService(frameRepo, subRepo);

        var conflict = service.verify("user-1", null, "Kodak", "Fujicolor C200", 25600, "Nikon FM2", "35mm", "1");
        assertThat(conflict.flagged()).isTrue();
        assertThat(conflict.reasons()).hasSize(2);

        var valid = service.verify("user-1", null, "Kodak", "Portra 400", 400, "Nikon FM2", "35mm", "12");
        assertThat(valid.flagged()).isFalse();
        assertThat(valid.reasons()).isEmpty();
    }
}
