package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.List;

import javax.imageio.ImageIO;

import com.example.backend.entity.AiAnalysisResult;
import com.example.backend.repository.AiAnalysisResultRepository;
import com.example.backend.service.PerceptualDuplicateService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class PerceptualDuplicateServiceTest {

    @Mock
    private AiAnalysisResultRepository repository;

    private PerceptualDuplicateService service;

    @BeforeEach
    void setUp() {
        service = new PerceptualDuplicateService(repository);
    }

    @Test
    void flagsAnExactImageMatchWithinTheSameContest() throws Exception {
        byte[] image = gradientImage(true);
        when(repository.findByContestIdAndPerceptualHashIsNotNull("contest-1"))
                .thenReturn(List.of());
        when(repository.save(org.mockito.ArgumentMatchers.any()))
                .thenAnswer(invocation -> invocation.getArgument(0));

        AiAnalysisResult first = service.analyze("submission-1", "contest-1", image);
        when(repository.findByContestIdAndPerceptualHashIsNotNull("contest-1"))
                .thenReturn(List.of(first));

        AiAnalysisResult second = service.analyze("submission-2", "contest-1", image);

        assertThat(second.getSimilarityScore()).isEqualTo(1.0);
        assertThat(second.getDuplicateFlag()).isTrue();
        assertThat(second.getMatchedSubmissionId()).isEqualTo("submission-1");
    }

    @Test
    void doesNotCompareImagesFromAnotherContest() throws Exception {
        byte[] image = gradientImage(true);
        when(repository.findByContestIdAndPerceptualHashIsNotNull("contest-1"))
                .thenReturn(List.of());
        when(repository.findByContestIdAndPerceptualHashIsNotNull("contest-2"))
                .thenReturn(List.of());
        when(repository.save(org.mockito.ArgumentMatchers.any()))
                .thenAnswer(invocation -> invocation.getArgument(0));

        service.analyze("submission-1", "contest-1", image);
        AiAnalysisResult second = service.analyze("submission-2", "contest-2", image);

        assertThat(second.getSimilarityScore()).isNull();
        assertThat(second.getDuplicateFlag()).isNull();
        assertThat(second.getMatchedSubmissionId()).isNull();
    }

    @Test
    void doesNotFlagVisuallyDifferentImagePatterns() throws Exception {
        byte[] firstImage = gradientImage(true);
        byte[] differentImage = gradientImage(false);
        when(repository.findByContestIdAndPerceptualHashIsNotNull("contest-1"))
                .thenReturn(List.of());
        when(repository.save(org.mockito.ArgumentMatchers.any()))
                .thenAnswer(invocation -> invocation.getArgument(0));

        AiAnalysisResult first = service.analyze("submission-1", "contest-1", firstImage);
        when(repository.findByContestIdAndPerceptualHashIsNotNull("contest-1"))
                .thenReturn(List.of(first));

        AiAnalysisResult second = service.analyze("submission-2", "contest-1", differentImage);

        assertThat(second.getSimilarityScore()).isLessThan(0.90);
        assertThat(second.getDuplicateFlag()).isNotEqualTo(Boolean.TRUE);
        assertThat(second.getMatchedSubmissionId()).isNull();
    }

    private static byte[] gradientImage(boolean horizontal) throws Exception {
        BufferedImage image = new BufferedImage(64, 64, BufferedImage.TYPE_INT_RGB);
        for (int y = 0; y < image.getHeight(); y++) {
            for (int x = 0; x < image.getWidth(); x++) {
                int shade = (horizontal ? x : y) * 255 / 63;
                image.setRGB(x, y, (shade << 16) | (shade << 8) | shade);
            }
        }
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        ImageIO.write(image, "png", output);
        image.flush();
        return output.toByteArray();
    }
}
