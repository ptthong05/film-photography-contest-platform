package com.example.backend.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.entity.FilmRoll;
import com.example.backend.entity.Frame;
import com.example.backend.entity.Submission;
import com.example.backend.repository.FrameRepository;
import com.example.backend.repository.SubmissionRepository;

/**
 * Đối chiếu chéo 10 trường metadata ảnh phim để cắm cờ khi có dấu hiệu dùng lại frame
 * hoặc thông số mâu thuẫn với cuộn phim đã khai báo.
 */
@Service
public class MetadataConsistencyService {

    public record MetadataCheckResult(boolean flagged, List<String> reasons) {
    }

    private final FrameRepository frameRepository;
    private final SubmissionRepository submissionRepository;

    public MetadataConsistencyService(
            FrameRepository frameRepository,
            SubmissionRepository submissionRepository) {
        this.frameRepository = frameRepository;
        this.submissionRepository = submissionRepository;
    }

    @Transactional(readOnly = true)
    public MetadataCheckResult verify(
            String participantId,
            String frameId,
            String filmBrand,
            String filmStock,
            Integer iso,
            String camera,
            String filmFormat,
            String frameNumber) {
        List<String> reasons = new ArrayList<>();

        if (iso != null && (iso < 6 || iso > 6400)) {
            reasons.add("Giá trị ISO (" + iso + ") nằm ngoài dải phổ thông của phim analog (6–6400)");
        }

        if (isBrandStockConflict(filmBrand, filmStock)) {
            reasons.add("Hãng phim (" + filmBrand + ") không khớp với tên dòng phim (" + filmStock + ")");
        }

        if (frameId != null && !frameId.isBlank()) {
            String cleanFrameId = frameId.trim();
            if (submissionRepository.existsByFrameId(cleanFrameId)) {
                reasons.add("Khung hình (Frame) này đã được liên kết với một bài dự thi khác");
            }
            frameRepository.findById(cleanFrameId).ifPresent(frame -> checkLinkedFrame(
                    frame, filmBrand, filmStock, iso, camera, filmFormat, frameNumber, reasons));
        } else if (participantId != null && !participantId.isBlank()) {
            List<Submission> prior = submissionRepository.findByParticipantId(participantId);
            boolean sameFrameUsed = prior.stream().anyMatch(s -> s.getMetadata() != null
                    && eqIgnoreCase(s.getMetadata().getFilmBrand(), filmBrand)
                    && eqIgnoreCase(s.getMetadata().getFilmStock(), filmStock)
                    && eqIgnoreCase(s.getMetadata().getCamera(), camera)
                    && eqIgnoreCase(s.getMetadata().getFrameNumber(), frameNumber));
            if (sameFrameUsed) {
                reasons.add("Thông số máy/phim/frame #" + safe(frameNumber) + " trùng với bài dự thi bạn đã nộp trước đó");
            }
        }

        return new MetadataCheckResult(!reasons.isEmpty(), List.copyOf(reasons));
    }

    private static void checkLinkedFrame(
            Frame frame,
            String filmBrand,
            String filmStock,
            Integer iso,
            String camera,
            String filmFormat,
            String frameNumber,
            List<String> reasons) {
        FilmRoll roll = frame.getFilmRoll();
        if (roll == null) {
            return;
        }
        List<String> mismatches = new ArrayList<>();
        if (notBlank(filmBrand) && !eqIgnoreCase(roll.getBrand(), filmBrand)) {
            mismatches.add("Hãng phim");
        }
        if (notBlank(filmStock) && !eqIgnoreCase(roll.getName(), filmStock)) {
            mismatches.add("Loại phim");
        }
        if (iso != null && roll.getIso() > 0 && !Objects.equals(iso, roll.getIso())) {
            mismatches.add("ISO");
        }
        if (notBlank(camera) && !eqIgnoreCase(roll.getCameraBody(), camera)) {
            mismatches.add("Máy ảnh");
        }
        if (notBlank(filmFormat) && !eqIgnoreCase(roll.getFormat(), filmFormat)) {
            mismatches.add("Khổ phim");
        }
        if (notBlank(frameNumber) && !String.valueOf(frame.getFrameNumber()).equals(frameNumber.trim())) {
            mismatches.add("Số frame");
        }
        if (!mismatches.isEmpty()) {
            reasons.add("Thông số " + String.join(", ", mismatches)
                    + " không khớp với cuộn phim tham chiếu đã khai báo");
        }
    }

    private static boolean isBrandStockConflict(String brand, String stock) {
        if (!notBlank(brand) || !notBlank(stock)) {
            return false;
        }
        String b = brand.trim().toLowerCase(Locale.ROOT);
        String s = stock.trim().toLowerCase(Locale.ROOT);
        if (b.contains("kodak") && (s.contains("fujicolor") || s.contains("superia") || s.contains("provia") || s.contains("velvia") || s.contains("ilford"))) {
            return true;
        }
        if (b.contains("fuji") && (s.contains("portra") || s.contains("gold 200") || s.contains("ultramax") || s.contains("tri-x") || s.contains("ektar"))) {
            return true;
        }
        return b.contains("ilford") && (s.contains("portra") || s.contains("fujicolor") || s.contains("gold"));
    }

    private static boolean eqIgnoreCase(String a, String b) {
        return a != null && b != null && a.trim().equalsIgnoreCase(b.trim());
    }

    private static boolean notBlank(String value) {
        return value != null && !value.isBlank();
    }

    private static String safe(String value) {
        return value == null ? "" : value.trim();
    }
}
