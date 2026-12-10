package com.example.backend.service;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.stereotype.Service;

/**
 * Quét metadata nhị phân (EXIF / XMP / PNG chunks) của tệp ảnh tải lên để phát hiện
 * dấu hiệu chụp từ điện thoại/máy ảnh số hoặc phần mềm tạo ảnh AI.
 */
@Service
public class ImageForensicsService {

    public record ForensicsResult(
            boolean flagged,
            List<String> reasons,
            String detectedMarker) {
    }

    private static final List<String> SCANNER_HINTS = List.of(
            "noritsu", "frontier", "sp-3000", "sp-2000", "hs-1800", "coolscan",
            "plustek", "epson perfection", "v600", "v700", "v850", "silverfast", "vuescan"
    );

    private static final List<String> DIGITAL_DEVICE_MARKERS = List.of(
            "iphone", "ipad", "samsung", "sm-g", "sm-s", "sm-a", "pixel ",
            "xiaomi", "redmi", "poco ", "oppo", "vivo ", "realme", "huawei",
            "sony ilce", "ilce-", "zv-e", "canon eos r", "canon eos m", "canon eos 5d",
            "canon eos 6d", "nikon z ", "nikon z6", "nikon z7", "nikon z8", "nikon z9",
            "fujifilm x-t", "fujifilm x100", "fujifilm x-pro", "lumix dc-", "dji fc"
    );

    private static final List<String> EDIT_OR_AI_MARKERS = List.of(
            "midjourney", "dall-e", "stable diffusion", "comfyui", "automatic1111",
            "dreamstudio", "c2pa", "trainedalgorithmicmedia", "adobe firefly",
            "leonardo.ai", "novelai", "bing image creator", "adobe photoshop", "lightroom"
    );

    public ForensicsResult inspect(byte[] imageBytes) {
        if (imageBytes == null || imageBytes.length == 0) {
            return new ForensicsResult(false, List.of(), null);
        }

        // Đọc phần đầu (EXIF/APP1/PNG text chunks) và phần cuối (trailing XMP) dưới dạng ASCII chữ thường
        int headLen = Math.min(imageBytes.length, 96 * 1024);
        StringBuilder searchable = new StringBuilder(headLen + 16384);
        appendPrintableAscii(searchable, imageBytes, 0, headLen);
        if (imageBytes.length > headLen) {
            int tailStart = Math.max(headLen, imageBytes.length - 16 * 1024);
            appendPrintableAscii(searchable, imageBytes, tailStart, imageBytes.length);
        }

        String normalized = searchable.toString().toLowerCase(Locale.ROOT);
        boolean isKnownScanner = SCANNER_HINTS.stream().anyMatch(normalized::contains);

        List<String> reasons = new ArrayList<>();
        String detectedMarker = null;

        for (String marker : EDIT_OR_AI_MARKERS) {
            if (normalized.contains(marker)) {
                detectedMarker = marker;
                reasons.add("Phát hiện dấu hiệu phần mềm chỉnh sửa / tạo ảnh AI (" + marker + ")");
                break;
            }
        }

        if (!isKnownScanner) {
            for (String device : DIGITAL_DEVICE_MARKERS) {
                if (normalized.contains(device)) {
                    if (detectedMarker == null) {
                        detectedMarker = device.trim();
                    }
                    reasons.add("Phát hiện EXIF thiết bị kỹ thuật số (" + device.trim() + ")");
                    break;
                }
            }
        }

        return new ForensicsResult(!reasons.isEmpty(), List.copyOf(reasons), detectedMarker);
    }

    private static void appendPrintableAscii(StringBuilder out, byte[] bytes, int from, int to) {
        byte[] slice = new byte[to - from];
        int n = 0;
        for (int i = from; i < to; i++) {
            byte b = bytes[i];
            if (b >= 32 && b <= 126) {
                slice[n++] = b;
            } else if (n > 0 && slice[n - 1] != ' ') {
                slice[n++] = ' ';
            }
        }
        out.append(new String(slice, 0, n, StandardCharsets.US_ASCII));
    }
}
