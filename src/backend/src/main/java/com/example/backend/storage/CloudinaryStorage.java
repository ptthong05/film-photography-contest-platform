package com.example.backend.storage;

import com.cloudinary.Cloudinary;
import com.example.backend.exception.Tv3Exception;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.UUID;

@Component
@Profile("tv3")
public class CloudinaryStorage implements ImageStorage {
    private static final java.util.regex.Pattern OWNED_ID =
            java.util.regex.Pattern.compile(
                    "filmcontest-tv3/(private/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
    private static final Path LOCAL_ASSET_DIR = Path.of("uploads", "tv3-assets");
    private final Cloudinary cloud;
    private final boolean configured;
    private final boolean localFallbackEnabled;
    private long maxBytes = 20971520;

    public CloudinaryStorage(String name, String key, String secret) {
        this(name, key, secret, 20971520, null);
    }

    public CloudinaryStorage(String name, String key, String secret, long maxBytes) {
        this(name, key, secret, maxBytes, null);
    }

    @Autowired
    public CloudinaryStorage(
            @Value("${tv3.cloudinary.cloud-name:}") String name,
            @Value("${tv3.cloudinary.api-key:}") String key,
            @Value("${tv3.cloudinary.api-secret:}") String secret,
            @Value("${tv3.upload.max-bytes:20971520}") long maxBytes,
            Environment env) {
        if (maxBytes < 1 || maxBytes >= Integer.MAX_VALUE) throw new IllegalArgumentException("Giới hạn ảnh không hợp lệ");
        this.maxBytes = maxBytes;
        configured = !name.isBlank() && !key.isBlank() && !secret.isBlank();
        localFallbackEnabled = !configured && env != null && env.acceptsProfiles(Profiles.of("demo"));
        cloud =
                new Cloudinary(
                        Map.of(
                                "cloud_name",
                                name,
                                "api_key",
                                key,
                                "api_secret",
                                secret,
                                "secure",
                                true));
    }

    CloudinaryStorage(Cloudinary cloud, boolean configured) {
        this.cloud = cloud;
        this.configured = configured;
        this.localFallbackEnabled = false;
    }

    /**
     * Upload ảnh thường; bytes phải được ImageValidator kiểm tra ở service trước khi gọi. Tài nguyên loại
     * upload hiện vẫn là ảnh công khai.
     */
    public Asset upload(byte[] bytes) {
        return uploadInternal(bytes, false);
    }

    /**
     * Upload scan/bằng chứng bằng authenticated delivery. Chỉ service có kiểm tra quyền mới được đọc tài
     * nguyên qua proxy.
     */
    public Asset uploadPrivate(byte[] bytes) {
        return uploadInternal(bytes, true);
    }

    /**
     * restricted chọn authenticated hoặc upload; UUID do server sinh, không dùng filename client.
     * Lưu trên cloud và trả URL/ID; nếu SDK lỗi hoặc timeout sau khi đã nhận file thì thử thu hồi ID đã
     * biết, trả lỗi 502 không lộ chi tiết provider.
     */
    private Asset uploadInternal(byte[] bytes, boolean restricted) {
        String id = "filmcontest-tv3/" + (restricted ? "private/" : "") + UUID.randomUUID();
        if (!configured) {
            if (localFallbackEnabled) {
                return saveLocalAsset(bytes, id, restricted);
            }
            throw new Tv3Exception(503, "Chưa cấu hình Cloudinary");
        }
        try {
            Map<?, ?> result =
                    cloud.uploader()
                            .upload(
                                    bytes,
                                    Map.of(
                                            "public_id",
                                            id,
                                            "resource_type",
                                            "image",
                                            "type",
                                            restricted ? "authenticated" : "upload",
                                            "overwrite",
                                            false));
            Object url = result.get("secure_url");
            if (!(url instanceof String value) || !value.startsWith("https://"))
                throw new IOException("Missing secure URL");
            return new Asset(value, id);
        } catch (IOException | RuntimeException e) {
            // Timeout vẫn có thể xảy ra sau khi cloud đã nhận file; thu hồi lặp lại phải an toàn.
            try {
                delete(id);
            } catch (RuntimeException cleanup) {
                org.slf4j.LoggerFactory.getLogger(getClass())
                        .error("Cloud cleanup requires retry: {}", id);
            }
            throw new Tv3Exception(502, "Upload ảnh thất bại");
        }
    }

    /**
     * Chỉ xóa ID đúng namespace TV3 và đúng delivery type. ok/not found là kết quả idempotent hợp lệ; kết
     * quả khác hoặc SDK lỗi trả 502.
     */
    public void delete(String id) {
        if (id == null) return;
        if (!OWNED_ID.matcher(id).matches())
            throw new Tv3Exception(400, "Tài nguyên ảnh không thuộc namespace TV3");
        if (!configured) {
            if (localFallbackEnabled) {
                deleteLocalAsset(id);
                return;
            }
            throw new Tv3Exception(503, "Chưa cấu hình Cloudinary");
        }
        try {
            Map<?, ?> result =
                    cloud.uploader()
                            .destroy(
                                    id,
                                    Map.of(
                                            "resource_type",
                                            "image",
                                            "invalidate",
                                            true,
                                            "type",
                                            id.contains("/private/") ? "authenticated" : "upload"));
            if (result == null
                    || !("ok".equals(result.get("result"))
                            || "not found".equals(result.get("result"))))
                throw new IOException("Cloud resource deletion was not confirmed");
        } catch (IOException | RuntimeException e) {
            throw new Tv3Exception(502, "Xóa tài nguyên cloud thất bại");
        }
    }

    /**
     * Kiểm tra ID private rồi tạo URL ký để tải nội bộ; quyền nghiệp vụ phải được service kiểm tra trước.
     * Giới hạn MIME/dung lượng, cấu hình timeout; không đưa URL ký ra response. Thiếu cấu hình trả 503, lỗi
     * provider trả 502.
     */
    public StoredImage readPrivate(String id) {
        if (id == null
                || !OWNED_ID.matcher(id).matches()
                || !id.startsWith("filmcontest-tv3/private/"))
            throw new Tv3Exception(400, "Tài nguyên ảnh riêng tư không hợp lệ");
        if (!configured) {
            if (localFallbackEnabled) {
                return readLocalAsset(id);
            }
            throw new Tv3Exception(503, "Chưa cấu hình Cloudinary");
        }
        try {
            String url =
                    cloud.url()
                            .secure(true)
                            .resourceType("image")
                            .type("authenticated")
                            .signed(true)
                            .generate(id);
            var client =
                    java.net.http.HttpClient.newBuilder()
                            .connectTimeout(java.time.Duration.ofSeconds(10))
                            .build();
            var request =
                    java.net.http.HttpRequest.newBuilder(java.net.URI.create(url))
                            .timeout(java.time.Duration.ofSeconds(20))
                            .GET()
                            .build();
            var response =
                    client.send(request, java.net.http.HttpResponse.BodyHandlers.ofInputStream());
            try (var body = response.body()) {
                String type =
                        response.headers()
                                .firstValue("Content-Type")
                                .orElse("")
                                .split(";")[0]
                                .trim();
                if (response.statusCode() != 200
                        || !java.util.Set.of("image/jpeg", "image/png", "image/tiff", "image/webp")
                                .contains(type))
                    throw new IOException("Không đọc được ảnh private");
                byte[] bytes = body.readNBytes((int) maxBytes + 1);
                if (bytes.length > maxBytes) throw new IOException("Ảnh quá lớn");
                return new StoredImage(bytes, type);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new Tv3Exception(502, "Đọc ảnh cloud bị gián đoạn");
        } catch (IOException | RuntimeException e) {
            throw new Tv3Exception(502, "Không đọc được ảnh cloud");
        }
    }

    private Asset saveLocalAsset(byte[] bytes, String id, boolean restricted) {
        try {
            Files.createDirectories(LOCAL_ASSET_DIR);
            String key = toLocalKey(id);
            Files.write(LOCAL_ASSET_DIR.resolve(key), bytes);
            String url = restricted ? null : "/api/submissions/local-assets/" + key;
            return new Asset(url, id);
        } catch (IOException e) {
            throw new Tv3Exception(500, "Không lưu được tệp ảnh cục bộ");
        }
    }

    private void deleteLocalAsset(String id) {
        try {
            Files.deleteIfExists(LOCAL_ASSET_DIR.resolve(toLocalKey(id)));
        } catch (IOException ignored) {
            // Cleanup thất bại không chặn giao dịch chính
        }
    }

    private StoredImage readLocalAsset(String id) {
        try {
            Path file = LOCAL_ASSET_DIR.resolve(toLocalKey(id));
            if (!Files.isRegularFile(file)) {
                throw new Tv3Exception(404, "Không tìm thấy tệp ảnh cục bộ");
            }
            byte[] bytes = Files.readAllBytes(file);
            return new StoredImage(bytes, detectMimeType(bytes));
        } catch (IOException e) {
            throw new Tv3Exception(502, "Không đọc được tệp ảnh cục bộ");
        }
    }

    private static String toLocalKey(String id) {
        return id.replace("filmcontest-tv3/", "").replace("/", "_");
    }

    public static String detectMimeType(byte[] bytes) {
        if (bytes != null && bytes.length >= 4) {
            if (bytes[0] == (byte) 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47) {
                return "image/png";
            }
            if (bytes.length >= 12 && bytes[0] == 0x52 && bytes[1] == 0x49 && bytes[8] == 0x57 && bytes[9] == 0x45) {
                return "image/webp";
            }
            if ((bytes[0] == 0x49 && bytes[1] == 0x49 && bytes[2] == 0x2A)
                    || (bytes[0] == 0x4D && bytes[1] == 0x4D && bytes[3] == 0x2A)) {
                return "image/tiff";
            }
        }
        return "image/jpeg";
    }
}
