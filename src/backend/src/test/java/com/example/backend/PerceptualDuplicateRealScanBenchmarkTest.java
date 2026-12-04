package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import javax.imageio.ImageIO;

import com.example.backend.entity.AiAnalysisResult;
import com.example.backend.repository.AiAnalysisResultRepository;
import com.example.backend.service.PerceptualDuplicateService;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class PerceptualDuplicateRealScanBenchmarkTest {

    private static final String CONTEST_ID = "real-scan-benchmark";
    private static final double REVIEW_THRESHOLD = 0.90;

    @Mock
    private AiAnalysisResultRepository repository;

    @Test
    void measuresSameSourceVariantsAgainstCuratedHardNegatives() throws Exception {
        String datasetDirectory = System.getProperty("film.scan.dataset.dir");
        Assumptions.assumeTrue(datasetDirectory != null && !datasetDirectory.isBlank(),
                "Set -Dfilm.scan.dataset.dir to the downloaded CC BY 4.0 scan directory");
        Path hardNegativeManifest = Path.of(System.getProperty(
                "film.scan.hard-negative.pairs",
                "../../ai-module/evaluation/perceptual-duplicate-hard-negatives.csv"));
        assertThat(hardNegativeManifest).exists();

        List<Path> imagePaths;
        try (var files = Files.list(Path.of(datasetDirectory))) {
            imagePaths = files
                    .filter(Files::isRegularFile)
                    .filter(PerceptualDuplicateRealScanBenchmarkTest::isSupportedImage)
                    .sorted(Comparator.comparing(path -> path.getFileName().toString()))
                    .toList();
        }
        assertThat(imagePaths).hasSize(44);
        List<HardNegativePair> hardNegativePairs = readHardNegativePairs(hardNegativeManifest);
        assertThat(hardNegativePairs).isNotEmpty();

        List<AiAnalysisResult> activeCandidates = new ArrayList<>();
        when(repository.findByContestIdAndPerceptualHashIsNotNull(CONTEST_ID))
                .thenAnswer(invocation -> List.copyOf(activeCandidates));
        when(repository.save(org.mockito.ArgumentMatchers.any()))
                .thenAnswer(invocation -> invocation.getArgument(0));

        PerceptualDuplicateService service = new PerceptualDuplicateService(repository);
        List<byte[]> originals = new ArrayList<>();
        List<AiAnalysisResult> sourceResults = new ArrayList<>();
        Map<String, byte[]> originalsByFile = new HashMap<>();
        Map<String, AiAnalysisResult> resultsByFile = new HashMap<>();
        for (int index = 0; index < imagePaths.size(); index++) {
            byte[] image = Files.readAllBytes(imagePaths.get(index));
            originals.add(image);
            String filename = imagePaths.get(index).getFileName().toString();
            originalsByFile.put(filename, image);
            activeCandidates.clear();
            AiAnalysisResult result = service.analyze("source-" + index, CONTEST_ID, image);
            sourceResults.add(result);
            resultsByFile.put(filename, result);
        }

        List<PairOutcome> outcomes = new ArrayList<>(imagePaths.size() + hardNegativePairs.size());
        for (int index = 0; index < imagePaths.size(); index++) {
            activeCandidates.clear();
            activeCandidates.add(sourceResults.get(index));
            AiAnalysisResult sameSource = service.analyze(
                    "same-source-" + index, CONTEST_ID, jpegResizedVariant(originals.get(index)));
            outcomes.add(new PairOutcome(
                    "same_source_resized_jpeg",
                    imagePaths.get(index).getFileName().toString(),
                    imagePaths.get(index).getFileName().toString(),
                    sameSource.getSimilarityScore(),
                    Boolean.TRUE.equals(sameSource.getDuplicateFlag()),
                    true,
                    "same source resized to half-size and JPEG encoded"));
        }

        Set<String> normalizedPairs = new HashSet<>();
        for (int index = 0; index < hardNegativePairs.size(); index++) {
            HardNegativePair pair = hardNegativePairs.get(index);
            assertThat(pair.sourceFile()).isNotEqualTo(pair.candidateFile());
            assertThat(originalsByFile).containsKeys(pair.sourceFile(), pair.candidateFile());
            String normalizedPair = pair.sourceFile().compareTo(pair.candidateFile()) < 0
                    ? pair.sourceFile() + "\u0000" + pair.candidateFile()
                    : pair.candidateFile() + "\u0000" + pair.sourceFile();
            assertThat(normalizedPairs.add(normalizedPair)).as("duplicate manifest pair %s", pair).isTrue();

            activeCandidates.clear();
            activeCandidates.add(resultsByFile.get(pair.candidateFile()));
            AiAnalysisResult hardNegative = service.analyze(
                    "hard-negative-" + index,
                    CONTEST_ID,
                    originalsByFile.get(pair.sourceFile()));
            outcomes.add(new PairOutcome(
                    "curated_hard_negative",
                    pair.sourceFile(),
                    pair.candidateFile(),
                    hardNegative.getSimilarityScore(),
                    Boolean.TRUE.equals(hardNegative.getDuplicateFlag()),
                    false,
                    pair.rationale()));
        }

        long truePositive = outcomes.stream().filter(PairOutcome::isTruePositive).count();
        long falsePositive = outcomes.stream().filter(PairOutcome::isFalsePositive).count();
        long trueNegative = outcomes.stream().filter(PairOutcome::isTrueNegative).count();
        long falseNegative = outcomes.stream().filter(PairOutcome::isFalseNegative).count();

        Path outputDirectory = Path.of(System.getProperty(
                "perceptual.benchmark.output", "target/perceptual-duplicate-benchmark"));
        Files.createDirectories(outputDirectory);
        writeCsv(outputDirectory.resolve("perceptual-duplicate-real-film-pairs.csv"), outcomes);
        System.out.printf(
                "threshold=%.2f pairs=%d TP=%d FP=%d TN=%d FN=%d recall=%.4f specificity=%.4f%n",
                REVIEW_THRESHOLD,
                outcomes.size(),
                truePositive,
                falsePositive,
                trueNegative,
                falseNegative,
                ratio(truePositive, truePositive + falseNegative),
                ratio(trueNegative, trueNegative + falsePositive));
    }

    private static List<HardNegativePair> readHardNegativePairs(Path manifest) throws Exception {
        List<String> lines = Files.readAllLines(manifest);
        assertThat(lines).isNotEmpty();
        assertThat(lines.get(0)).isEqualTo("source_file,candidate_file,rationale");
        List<HardNegativePair> pairs = new ArrayList<>();
        for (String line : lines.subList(1, lines.size())) {
            if (line.isBlank()) continue;
            String[] columns = line.split(",", -1);
            assertThat(columns).hasSize(3);
            pairs.add(new HardNegativePair(columns[0], columns[1], columns[2]));
        }
        return pairs;
    }

    private static boolean isSupportedImage(Path path) {
        String name = path.getFileName().toString().toLowerCase();
        return name.endsWith(".jpg") || name.endsWith(".jpeg") || name.endsWith(".png");
    }

    private static byte[] jpegResizedVariant(byte[] sourceBytes) throws Exception {
        BufferedImage source = ImageIO.read(new java.io.ByteArrayInputStream(sourceBytes));
        assertThat(source).isNotNull();
        int width = Math.max(128, source.getWidth() / 2);
        int height = Math.max(128, source.getHeight() / 2);
        BufferedImage resized = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = resized.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            graphics.drawImage(source, 0, 0, width, height, null);
        } finally {
            graphics.dispose();
            source.flush();
        }
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        ImageIO.write(resized, "jpeg", output);
        resized.flush();
        return output.toByteArray();
    }

    private static double ratio(long numerator, long denominator) {
        return denominator == 0 ? 0 : (double) numerator / denominator;
    }

    private static void writeCsv(Path path, List<PairOutcome> outcomes) throws Exception {
        try (var writer = Files.newBufferedWriter(path)) {
            writer.write(
                    "pair_type,source_file,candidate_file,similarity_score,flagged_duplicate,expected_duplicate,label_note");
            writer.newLine();
            for (PairOutcome outcome : outcomes) {
                writer.write(String.format(
                        "\"%s\",\"%s\",\"%s\",%s,%s,%s,\"%s\"",
                        outcome.pairType(),
                        outcome.sourceFile(),
                        outcome.candidateFile(),
                        outcome.similarityScore() == null ? "" : outcome.similarityScore(),
                        outcome.flaggedDuplicate(),
                        outcome.expectedDuplicate(),
                        outcome.labelNote()));
                writer.newLine();
            }
        }
    }

    private record HardNegativePair(String sourceFile, String candidateFile, String rationale) {
    }

    private record PairOutcome(
            String pairType,
            String sourceFile,
            String candidateFile,
            Double similarityScore,
            boolean flaggedDuplicate,
            boolean expectedDuplicate,
            String labelNote) {
        boolean isTruePositive() {
            return expectedDuplicate && flaggedDuplicate;
        }

        boolean isFalsePositive() {
            return !expectedDuplicate && flaggedDuplicate;
        }

        boolean isTrueNegative() {
            return !expectedDuplicate && !flaggedDuplicate;
        }

        boolean isFalseNegative() {
            return expectedDuplicate && !flaggedDuplicate;
        }
    }
}
