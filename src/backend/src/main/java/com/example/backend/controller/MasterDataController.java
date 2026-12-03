package com.example.backend.controller;

import com.example.backend.dto.*;
import com.example.backend.enums.MasterDataType;
import com.example.backend.service.MasterDataService;

import jakarta.validation.Valid;

import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@Profile("tv3")
@RequestMapping("/api/master-data")
public class MasterDataController {
    private final MasterDataService service;

    public MasterDataController(MasterDataService service) {
        this.service = service;
    }

    /**
     * Tra cứu theo type; includeInactive chỉ dành cho Admin. Service kiểm tra vai trò trước khi trả DTO,
     * không trả Entity JPA.
     */
    @GetMapping
    public List<MasterDataResponse> list(
            @RequestParam(required = false) MasterDataType type,
            @RequestParam(defaultValue = "false") boolean includeInactive) {
        return service.list(type, includeInactive);
    }

    /**
     * Đọc mục theo id; mục ngừng sử dụng bị ẩn với người không phải Admin bằng lỗi 404.
     */
    @GetMapping("/{id}")
    public MasterDataResponse get(@PathVariable String id) {
        return service.get(id);
    }

    /**
     * Nhận JSON MasterDataRequest và chạy @Valid trước khi gọi service.create; tạo thành công trả 201, lỗi
     * dữ liệu/quyền do handler xử lý.
     */
    @PostMapping
    public ResponseEntity<MasterDataResponse> create(@Valid @RequestBody MasterDataRequest q) {
        return ResponseEntity.status(201).body(service.create(q));
    }

    /**
     * Cập nhật mục id bằng DTO đã validation; service khóa bản ghi và giữ nguyên loại danh mục.
     */
    @PutMapping("/{id}")
    public MasterDataResponse update(
            @PathVariable String id, @Valid @RequestBody MasterDataRequest q) {
        return service.update(id, q);
    }

    /**
     * DELETE chỉ ngừng sử dụng mục id; không xóa dữ liệu đang được tham chiếu. Thành công trả 204.
     */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
