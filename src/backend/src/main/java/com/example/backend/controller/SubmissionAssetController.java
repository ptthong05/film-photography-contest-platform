package com.example.backend.controller;

import com.example.backend.service.SubmissionService;
import com.example.backend.storage.ImageStorage;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@Profile("tv3")
@RequestMapping("/api/submissions/{id}/assets/{kind}")
public class SubmissionAssetController {
    private final SubmissionService service;
    private final ImageStorage storage;
    public SubmissionAssetController(SubmissionService service, ImageStorage storage) {
        this.service = service; this.storage = storage;
    }

    /** Service kiểm tra chủ, thời hạn và khóa xác minh trước upload bằng chứng private. */
    @PostMapping(consumes = "multipart/form-data")
    public ResponseEntity<Void> replace(@PathVariable String id, @PathVariable String kind,
                                       @RequestParam("file") MultipartFile file) {
        service.replaceAsset(id, kind, file);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping
    public ResponseEntity<Void> delete(@PathVariable String id, @PathVariable String kind) {
        service.deleteAsset(id, kind);
        return ResponseEntity.noContent().build();
    }

    /** Trả bytes sau phân quyền; không trả URL cloud hoặc cho cache bằng chứng riêng tư. */
    @GetMapping
    public ResponseEntity<byte[]> read(@PathVariable String id, @PathVariable String kind) {
        var image = service.readAsset(id, kind, storage);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType(image.contentType()))
                .header("X-Content-Type-Options", "nosniff").body(image.content());
    }
}
