package com.example.backend.controller;

import com.example.backend.service.FrameScanService;

import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@Profile("tv3")
public class FrameScanController {
    private final FrameScanService service;

    public FrameScanController(FrameScanService service) {
        this.service = service;
    }

    /**
     * Nhận multipart file cho frameId trong rollId. Service kiểm tra chủ, validation ảnh và upload private;
     * thành công trả 204.
     */
    @PostMapping(
            value = "/api/film-rolls/{rollId}/frames/{frameId}/scan",
            consumes = "multipart/form-data")
    public ResponseEntity<Void> upload(
            @PathVariable String rollId,
            @PathVariable String frameId,
            @RequestParam("file") MultipartFile file) {
        service.upload(rollId, frameId, file);
        return ResponseEntity.noContent().build();
    }

    /** Xóa scan riêng, giữ Frame; service kiểm tra chủ và chặn tài nguyên đang được tham chiếu. */
    @DeleteMapping("/api/film-rolls/{rollId}/frames/{frameId}/scan")
    public ResponseEntity<Void> delete(@PathVariable String rollId, @PathVariable String frameId) {
        service.delete(rollId, frameId);
        return ResponseEntity.noContent().build();
    }

    /** Đọc scan qua phân quyền, không cache hoặc trả URL cloud. */
    @GetMapping("/api/frames/{frameId}/scan")
    public ResponseEntity<byte[]> read(@PathVariable String frameId) {
        var image = service.read(frameId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType(image.contentType()))
                .header("X-Content-Type-Options", "nosniff")
                .body(image.content());
    }
}
