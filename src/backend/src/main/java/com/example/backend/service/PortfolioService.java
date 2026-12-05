package com.example.backend.service;

import com.example.backend.dto.*;
import com.example.backend.entity.*;
import com.example.backend.enums.*;
import com.example.backend.exception.Tv3Exception;
import com.example.backend.integration.CurrentActor;
import com.example.backend.repository.*;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Profile("tv3")
@Transactional
public class PortfolioService {
    private final PortfolioRepository repo;
    private final FrameRepository frames;
    private final FilmRollService rolls;
    private final CurrentActor actors;

    public PortfolioService(
            PortfolioRepository repo,
            FrameRepository frames,
            FilmRollService rolls,
            CurrentActor actors) {
        this.repo = repo;
        this.frames = frames;
        this.rolls = rolls;
        this.actors = actors;
    }

    /**
     * Lấy id dưới khóa ghi và so sánh participantId với JWT. Dùng chung cho thao tác cá nhân để tránh bỏ
     * sót kiểm tra sở hữu.
     */
    private Portfolio owned(String id) {
        String owner = actors.require(Role.PARTICIPANT).id();
        return repo.lockById(id)
                .filter(p -> p.getParticipantId().equals(owner))
                .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy bộ sưu tập"));
    }

    /**
     * Chỉ lấy portfolio theo id của Participant đang đăng nhập; chuyển Entity sang DTO trong transaction để
     * đọc collection LAZY an toàn.
     */
    public List<PortfolioResponse> mine() {
        return repo.findByParticipantId(actors.require(Role.PARTICIPANT).id()).stream()
                .map(PortfolioResponse::from)
                .toList();
    }

    /**
     * Đọc portfolio cá nhân qua owned; không dùng đường public để suy diễn quyền sửa.
     */
    public PortfolioResponse get(String id) {
        return PortfolioResponse.from(owned(id));
    }

    /**
     * Cho phép đọc không đăng nhập nhưng chỉ trả PUBLIC. DTO chứa đường proxy scan, không chứa public ID
     * hoặc URL cloud private.
     */
    public PortfolioResponse publicView(String id) {
        return PortfolioResponse.from(
                repo.findById(id)
                        .filter(p -> p.getVisibility() == PortfolioVisibility.PUBLIC)
                        .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy bộ sưu tập")));
    }

    /**
     * Tạo portfolio bằng dữ liệu q và gán participantId từ JWT, không tin dữ liệu chủ sở hữu gửi lên.
     */
    public PortfolioResponse create(PortfolioRequest q) {
        var a = actors.require(Role.PARTICIPANT);
        Portfolio p = new Portfolio();
        p.setParticipantId(a.id());
        apply(p, q);
        return PortfolioResponse.from(repo.saveAndFlush(p));
    }

    /**
     * Khóa và kiểm tra chủ trước khi áp dụng q. Đổi PUBLIC thành PRIVATE làm mất điều kiện đọc scan công
     * khai nếu không còn portfolio public khác.
     */
    public PortfolioResponse update(String id, PortfolioRequest q) {
        var p = owned(id);
        apply(p, q);
        return PortfolioResponse.from(repo.saveAndFlush(p));
    }

    /**
     * Khóa cuộn phim trước portfolio để giữ thứ tự khóa. frameId phải thuộc cuộn cá nhân và có scan; Set
     * cùng UNIQUE tránh liên kết trùng.
     */
    public PortfolioResponse add(String id, String frameId) {
        actors.require(Role.PARTICIPANT);
        Frame f =
                frames.findById(frameId)
                        .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy Frame"));
        rolls.owned(f.getFilmRoll().getId());
        rolls.refreshFrame(f);
        var p = owned(id);
        if (f.getScanPublicId() == null) throw new Tv3Exception(409, "Frame chưa có ảnh scan");
        p.getFrames().add(f);
        return PortfolioResponse.from(repo.saveAndFlush(p));
    }

    /**
     * Chỉ bỏ liên kết trong collection của chủ sở hữu; không xóa bản ghi frames hay ảnh cloud.
     */
    public PortfolioResponse remove(String id, String frameId) {
        var p = owned(id);
        p.getFrames().removeIf(f -> f.getId().equals(frameId));
        return PortfolioResponse.from(repo.saveAndFlush(p));
    }

    /**
     * Xóa portfolio đã kiểm tra chủ. Quan hệ ManyToMany không có cascade REMOVE nên Frame/scan vẫn được
     * giữ.
     */
    public void delete(String id) {
        repo.delete(owned(id));
        repo.flush();
    }

    private void apply(Portfolio p, PortfolioRequest q) {
        p.setTitle(q.title().trim());
        p.setDescription(q.description());
        p.setVisibility(q.visibility());
    }
}
