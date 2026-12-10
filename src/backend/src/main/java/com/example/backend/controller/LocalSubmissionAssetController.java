package com.example.backend.controller;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.storage.CloudinaryStorage;

@RestController
@Profile("tv3")
@RequestMapping("/api/submissions/local-assets")
public class LocalSubmissionAssetController {

    private static final Path LOCAL_ASSET_DIR = Path.of("uploads", "tv3-assets");
    private static final Pattern SAFE_KEY = Pattern.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");

    @GetMapping("/{key}")
    public ResponseEntity<byte[]> readPublic(@PathVariable String key) {
        if (key == null || !SAFE_KEY.matcher(key).matches()) {
            throw new ResourceNotFoundException("Không tìm thấy tệp ảnh");
        }
        Path file = LOCAL_ASSET_DIR.resolve(key);
        if (!Files.isRegularFile(file)) {
            throw new ResourceNotFoundException("Không tìm thấy tệp ảnh");
        }
        try {
            byte[] bytes = Files.readAllBytes(file);
            return ResponseEntity.ok()
                    .cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePublic())
                    .contentType(MediaType.parseMediaType(CloudinaryStorage.detectMimeType(bytes)))
                    .header("X-Content-Type-Options", "nosniff")
                    .body(bytes);
        } catch (IOException ex) {
            throw new ResourceNotFoundException("Không đọc được tệp ảnh");
        }
    }
}
