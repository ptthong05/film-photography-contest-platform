package com.example.backend.controller;

import com.example.backend.dto.*;
import com.example.backend.service.PortfolioService;

import jakarta.validation.Valid;

import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@Profile("tv3")
@RequestMapping("/api/portfolios")
public class PortfolioController {
    private final PortfolioService service;

    public PortfolioController(PortfolioService service) {
        this.service = service;
    }

    /**
     * Lấy các bộ sưu tập của principal hiện tại; không nhận participantId tùy ý từ client.
     */
    @GetMapping
    public List<PortfolioResponse> mine() {
        return service.mine();
    }

    /**
     * Đọc bộ sưu tập id của chủ sở hữu; service trả 404 khi id không tồn tại hoặc thuộc người khác.
     */
    @GetMapping("/{id}")
    public PortfolioResponse get(@PathVariable String id) {
        return service.get(id);
    }

    /**
     * Đường đọc công khai chỉ cho PUBLIC. Không cần JWT nhưng vẫn phải lọc visibility tại service.
     */
    @GetMapping("/public/{id}")
    public PortfolioResponse publicView(@PathVariable String id) {
        return service.publicView(id);
    }

    /**
     * Nhận title/description/visibility đã @Valid; chủ bộ sưu tập lấy từ JWT. Tạo thành công trả 201.
     */
    @PostMapping
    public ResponseEntity<PortfolioResponse> create(@Valid @RequestBody PortfolioRequest q) {
        return ResponseEntity.status(201).body(service.create(q));
    }

    /**
     * Chỉ chủ sở hữu được đổi nội dung và visibility của id; không thay chủ sở hữu bằng request.
     */
    @PutMapping("/{id}")
    public PortfolioResponse update(
            @PathVariable String id, @Valid @RequestBody PortfolioRequest q) {
        return service.update(id, q);
    }

    /**
     * Liên kết frameId vào bộ sưu tập id bằng PUT; service kiểm tra cả chủ Frame và chủ bộ sưu tập, không
     * upload lại ảnh.
     */
    @PutMapping("/{id}/frames/{frameId}")
    public PortfolioResponse add(@PathVariable String id, @PathVariable String frameId) {
        return service.add(id, frameId);
    }

    /**
     * Bỏ liên kết frameId khỏi bộ sưu tập id; giữ nguyên Frame và ảnh gốc.
     */
    @DeleteMapping("/{id}/frames/{frameId}")
    public PortfolioResponse remove(@PathVariable String id, @PathVariable String frameId) {
        return service.remove(id, frameId);
    }

    /**
     * Xóa bộ sưu tập cá nhân và liên kết của nó; không cascade xóa Frame hoặc tài nguyên cloud.
     */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
