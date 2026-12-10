package com.example.backend.service;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.Instant;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import javax.imageio.ImageIO;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.dto.AiAnalysisResultResponse;
import com.example.backend.entity.AiAnalysisResult;
import com.example.backend.entity.Submission;
import com.example.backend.enums.AiAnalysisStatus;
import com.example.backend.repository.AiAnalysisResultRepository;
import com.example.backend.repository.SubmissionRepository;

/** Flags visually similar submissions with pHash; it never makes moderation decisions. */
@Service
public class PerceptualDuplicateService {

    private static final int RESIZE_SIZE = 32;
    private static final int HASH_SIZE = 8;
    private static final double DUPLICATE_REVIEW_THRESHOLD = 0.90;
    private static final String MODEL_NAME = "PERCEPTUAL_HASH_DCT";
    private static final String MODEL_VERSION = "1";

    private final AiAnalysisResultRepository analysisRepository;

    public PerceptualDuplicateService(AiAnalysisResultRepository analysisRepository) {
        this.analysisRepository = analysisRepository;
    }

    @Transactional
    public AiAnalysisResult analyze(String submissionId, String contestId, byte[] imageBytes) {
        AiAnalysisResult result = new AiAnalysisResult();
        result.setSubmissionId(submissionId);
        result.setContestId(contestId);
        result.setModelName(MODEL_NAME);
        result.setModelVersion(MODEL_VERSION);
        result.setCheckedAt(Instant.now());
        result.setSuggestedTagsJson("[]");
        try {
            long hash = perceptualHash(imageBytes);
            result.setPerceptualHash(HexFormat.of().toHexDigits(hash));
            // Keep local matching inside one contest so organizers cannot inspect other contests' submissions.
            analysisRepository.findByContestIdAndPerceptualHashIsNotNull(contestId).stream()
                    .filter(previous -> !submissionId.equals(previous.getSubmissionId()))
                    .filter(previous -> previous.getPerceptualHash() != null)
                    .map(previous -> new Similarity(previous,
                            similarity(hash, Long.parseUnsignedLong(previous.getPerceptualHash(), 16))))
                    .max(Comparator.comparingDouble(Similarity::score))
                    .ifPresent(best -> {
                        result.setSimilarityScore(best.score());
                        if (best.score() >= DUPLICATE_REVIEW_THRESHOLD) {
                            result.setDuplicateFlag(true);
                            result.setMatchedSubmissionId(best.result().getSubmissionId());
                        }
                    });
        } catch (IOException | IllegalArgumentException ex) {
            result.setErrorMessage("Không phân tích được ảnh bằng perceptual hash");
        }
        result.setStatus(AiAnalysisStatus.QUEUED);
        return analysisRepository.save(result);
    }

    public record PrecheckMatch(
            boolean duplicateDetected,
            double similarityScore,
            String matchedSubmissionId,
            String matchedContestId) {
    }

    /**
     * Kiểm tra trùng ảnh bằng pHash trên toàn hệ thống (cả trong cùng cuộc thi lẫn chéo cuộc thi)
     * trước khi lưu bài, chỉ đối chiếu với các bài hiện còn tồn tại trong bảng submissions.
     */
    @Transactional(readOnly = true)
    public PrecheckMatch precheckAcrossContests(byte[] imageBytes, SubmissionRepository submissionRepository) {
        return precheckAcrossContests(imageBytes, submissionRepository, DUPLICATE_REVIEW_THRESHOLD);
    }

    @Transactional(readOnly = true)
    public PrecheckMatch precheckAcrossContests(
            byte[] imageBytes,
            SubmissionRepository submissionRepository,
            double threshold) {
        double safeThreshold = Math.max(0.50, Math.min(1.0, threshold));
        try {
            long hash = perceptualHash(imageBytes);
            List<AiAnalysisResult> candidates = analysisRepository.findByPerceptualHashIsNotNull();
            if (candidates.isEmpty()) {
                return new PrecheckMatch(false, 0.0, null, null);
            }
            Set<String> candidateIds = candidates.stream()
                    .map(AiAnalysisResult::getSubmissionId)
                    .collect(Collectors.toSet());
            Map<String, Submission> existingById = submissionRepository.findAllById(candidateIds).stream()
                    .collect(Collectors.toMap(Submission::getId, Function.identity()));

            return candidates.stream()
                    .filter(previous -> existingById.containsKey(previous.getSubmissionId()))
                    .map(previous -> new Similarity(previous,
                            similarity(hash, Long.parseUnsignedLong(previous.getPerceptualHash(), 16))))
                    .max(Comparator.comparingDouble(Similarity::score))
                    .map(best -> {
                        boolean dup = best.score() >= safeThreshold;
                        Submission matched = existingById.get(best.result().getSubmissionId());
                        return new PrecheckMatch(
                                dup,
                                best.score(),
                                dup ? matched.getId() : null,
                                dup ? matched.getContestId() : null);
                    })
                    .orElse(new PrecheckMatch(false, 0.0, null, null));
        } catch (IOException | IllegalArgumentException ex) {
            return new PrecheckMatch(false, 0.0, null, null);
        }
    }

    @Transactional(readOnly = true)
    public Optional<AiAnalysisResultResponse> latest(String submissionId) {
        return analysisRepository.findTopBySubmissionIdOrderByCheckedAtDesc(submissionId)
                .map(AiAnalysisResultResponse::fromEntity);
    }

    @Transactional
    public void deleteBySubmission(String submissionId) {
        analysisRepository.deleteBySubmissionId(submissionId);
    }

    private static long perceptualHash(byte[] bytes) throws IOException {
        BufferedImage source = ImageIO.read(new ByteArrayInputStream(bytes));
        if (source == null) throw new IOException("Unsupported image format");

        BufferedImage resized = new BufferedImage(RESIZE_SIZE, RESIZE_SIZE, BufferedImage.TYPE_BYTE_GRAY);
        Graphics2D graphics = resized.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            graphics.drawImage(source, 0, 0, RESIZE_SIZE, RESIZE_SIZE, null);
        } finally {
            graphics.dispose();
            source.flush();
        }

        double[][] pixels = new double[RESIZE_SIZE][RESIZE_SIZE];
        for (int y = 0; y < RESIZE_SIZE; y++) {
            for (int x = 0; x < RESIZE_SIZE; x++) {
                pixels[y][x] = resized.getRaster().getSample(x, y, 0);
            }
        }
        resized.flush();

        double[] lowFrequencies = new double[HASH_SIZE * HASH_SIZE];
        int index = 0;
        for (int v = 0; v < HASH_SIZE; v++) {
            for (int u = 0; u < HASH_SIZE; u++) {
                double coefficient = 0;
                for (int y = 0; y < RESIZE_SIZE; y++) {
                    for (int x = 0; x < RESIZE_SIZE; x++) {
                        coefficient += pixels[y][x]
                                * Math.cos(((2 * x + 1) * u * Math.PI) / (2 * RESIZE_SIZE))
                                * Math.cos(((2 * y + 1) * v * Math.PI) / (2 * RESIZE_SIZE));
                    }
                }
                lowFrequencies[index++] = coefficient;
            }
        }

        double[] medianValues = new double[lowFrequencies.length - 1];
        System.arraycopy(lowFrequencies, 1, medianValues, 0, medianValues.length);
        java.util.Arrays.sort(medianValues);
        double median = medianValues[medianValues.length / 2];
        long hash = 0L;
        for (int i = 0; i < lowFrequencies.length; i++) {
            if (lowFrequencies[i] > median) hash |= (1L << i);
        }
        return hash;
    }

    private static double similarity(long first, long second) {
        return 1.0 - (Long.bitCount(first ^ second) / 64.0);
    }

    private record Similarity(AiAnalysisResult result, double score) {
    }
}
