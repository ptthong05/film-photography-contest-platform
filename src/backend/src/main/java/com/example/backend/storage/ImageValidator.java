package com.example.backend.storage;

import com.example.backend.exception.Tv3Exception;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.*;
import java.util.Set;

import javax.imageio.ImageIO;

@Component
@Profile("tv3")
public class ImageValidator {
    private final long maxBytes;
    private final long maxPixels;

    private final int minWidth, minHeight, maxWidth, maxHeight;

    public ImageValidator(long maxBytes, long maxPixels) {
        this(maxBytes, maxPixels, 0, 0, 0, 0);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public ImageValidator(
            @Value("${tv3.upload.max-bytes:20971520}") long maxBytes,
            @Value("${tv3.upload.max-pixels:60000000}") long maxPixels,
            @Value("${tv3.upload.min-width:0}") int minWidth,
            @Value("${tv3.upload.min-height:0}") int minHeight,
            @Value("${tv3.upload.max-width:0}") int maxWidth,
            @Value("${tv3.upload.max-height:0}") int maxHeight) {
        if (maxBytes < 1 || maxBytes >= Integer.MAX_VALUE || maxPixels < 1)
            throw new IllegalArgumentException("Giới hạn dung lượng/pixel ảnh không hợp lệ");
        if (minWidth < 0 || minHeight < 0 || maxWidth < 0 || maxHeight < 0
                || (maxWidth > 0 && minWidth > maxWidth) || (maxHeight > 0 && minHeight > maxHeight))
            throw new IllegalArgumentException("Giới hạn chiều ảnh không hợp lệ");
        this.minWidth = minWidth; this.minHeight = minHeight;
        this.maxWidth = maxWidth; this.maxHeight = maxHeight;
        this.maxBytes = maxBytes;
        this.maxPixels = maxPixels;
    }

    /** Đối chiếu MIME/đuôi với decoder, kiểm tra giới hạn trước giải mã.
     * Ngưỡng chiều bằng 0 là chưa cấu hình; không đánh giá chất lượng nghệ thuật. */
    public byte[] validate(MultipartFile file) {
        if (file == null || file.isEmpty())
            throw new Tv3Exception(400, "Vui lòng chọn file ảnh không rỗng");
        if (file.getSize() > maxBytes) throw new Tv3Exception(413, "Ảnh vượt dung lượng cho phép");
        try (var input = file.getInputStream()) {
            byte[] bytes = input.readNBytes((int) Math.min(maxBytes + 1, Integer.MAX_VALUE));
            if (bytes.length > maxBytes)
                throw new Tv3Exception(413, "Ảnh vượt dung lượng cho phép");
            try (var stream = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
                var readers = ImageIO.getImageReaders(stream);
                if (!readers.hasNext())
                    throw new Tv3Exception(400, "Nội dung file không phải ảnh được hỗ trợ");
                var reader = readers.next();
                try {
                    var damaged = new java.util.concurrent.atomic.AtomicBoolean(false);
                    reader.addIIOReadWarningListener((source, warning) -> damaged.set(true));
                    if (!Set.of("jpeg", "jpg", "png", "tif", "tiff", "webp")
                            .contains(reader.getFormatName().toLowerCase(java.util.Locale.ROOT)))
                        throw new Tv3Exception(400, "Chỉ hỗ trợ JPEG, PNG, WEBP, TIFF");
                    String format = reader.getFormatName().toLowerCase(java.util.Locale.ROOT);
                    String mime = file.getContentType();
                    String expected = switch (format) {
                        case "jpg", "jpeg" -> "image/jpeg";
                        case "tif", "tiff" -> "image/tiff";
                        default -> "image/" + format;
                    };
                    if (mime != null && !mime.isBlank() && !mime.equalsIgnoreCase(expected))
                        throw new Tv3Exception(400, "MIME không khớp nội dung ảnh");
                    String name = file.getOriginalFilename();
                    if (name != null && name.contains(".")) {
                        String extension = name.substring(name.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT);
                        boolean matches = switch (format) {
                            case "jpg", "jpeg" -> Set.of("jpg", "jpeg").contains(extension);
                            case "tif", "tiff" -> Set.of("tif", "tiff").contains(extension);
                            default -> format.equals(extension);
                        };
                        if (!matches) throw new Tv3Exception(400, "Phần mở rộng không khớp nội dung ảnh");
                    }
                    reader.setInput(stream, true, true);
                    int width = reader.getWidth(0), height = reader.getHeight(0);
                    if (width < minWidth || height < minHeight || (maxWidth > 0 && width > maxWidth)
                            || (maxHeight > 0 && height > maxHeight))
                        throw new Tv3Exception(400, "Chiều rộng/chiều cao ngoài giới hạn cấu hình");
                    long pixels = (long) reader.getWidth(0) * reader.getHeight(0);
                    if (pixels < 1 || pixels > maxPixels)
                        throw new Tv3Exception(400, "Kích thước ảnh không hợp lệ");
                    if (reader.read(0) == null || damaged.get())
                        throw new Tv3Exception(400, "Ảnh bị lỗi hoặc thiếu dữ liệu");
                } finally {
                    reader.dispose();
                }
            }
            return bytes;
        } catch (IOException | IllegalArgumentException e) {
            throw new Tv3Exception(400, "Không đọc được nội dung ảnh");
        }
    }
}
