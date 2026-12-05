package com.example.backend.service;

import com.example.backend.entity.Frame;
import com.example.backend.enums.*;
import com.example.backend.exception.Tv3Exception;
import com.example.backend.integration.CurrentActor;
import com.example.backend.repository.*;
import com.example.backend.storage.*;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@Profile("tv3")
@Transactional
public class FrameScanService {
    private final FrameRepository frames;
    private final SubmissionRepository submissions;
    private final PortfolioRepository portfolios;
    private final FilmRollService rolls;
    private final CurrentActor actors;
    private final ImageValidator validator;
    private final TransactionalImages images;
    private final ImageStorage storage;

    public FrameScanService(
            FrameRepository f,
            SubmissionRepository s,
            PortfolioRepository p,
            FilmRollService r,
            CurrentActor a,
            ImageValidator v,
            TransactionalImages i,
            ImageStorage storage) {
        frames = f;
        submissions = s;
        portfolios = p;
        rolls = r;
        actors = a;
        validator = v;
        images = i;
        this.storage = storage;
    }

    /**
     * rollId/frameId phải khớp và thuộc principal; Frame đã nộp dự thi không được thay scan.
     * Validate file trước uploadPrivate; lưu public ID vào frames, xóa scan cũ sau commit. Nếu DB rollback
     * thì TransactionalImages thu hồi ảnh mới.
     */
    public void upload(String rollId, String frameId, MultipartFile file) {
        rolls.owned(rollId);
        Frame f =
                frames.findById(frameId)
                        .filter(x -> x.getFilmRoll().getId().equals(rollId))
                        .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy Frame"));
        rolls.refreshFrame(f);
        if (submissions.existsByFrameId(frameId))
            throw new Tv3Exception(409, "Không đổi scan của Frame đã nộp dự thi");
        if (portfolios.existsByFramesId(frameId))
            throw new Tv3Exception(409, "Không đổi scan đang thuộc Portfolio");
        byte[] data = validator.validate(file);
        var asset = images.uploadPrivate(data);
        images.deleteAfterCommit(f.getScanPublicId());
        f.setScanPublicId(asset.publicId());
        frames.saveAndFlush(f);
    }

    /** Chỉ chủ cuộn xóa scan chưa tham chiếu; xóa cloud sau commit, rollback giữ ảnh nguồn. */
    public void delete(String rollId, String frameId) {
        rolls.owned(rollId);
        Frame f = frames.findById(frameId).filter(x -> x.getFilmRoll().getId().equals(rollId))
                .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy Frame"));
        rolls.refreshFrame(f);
        if (submissions.existsByFrameId(frameId) || portfolios.existsByFramesId(frameId))
            throw new Tv3Exception(409, "Scan đang được tham chiếu");
        images.deleteAfterCommit(f.getScanPublicId());
        f.setScanPublicId(null);
        frames.saveAndFlush(f);
    }

    /** Chủ Frame hoặc Portfolio PUBLIC được đọc bytes; không trả URL ký cloud. */
    public ImageStorage.StoredImage read(String frameId) {
        Frame f =
                frames.findById(frameId)
                        .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy ảnh scan"));
        boolean visible =
                portfolios.existsByVisibilityAndFramesId(PortfolioVisibility.PUBLIC, frameId);
        if (!visible) {
            var actor = actors.require(Role.PARTICIPANT);
            if (!actor.id().equals(f.getFilmRoll().getParticipantId()))
                throw new Tv3Exception(404, "Không tìm thấy ảnh scan");
        }
        if (f.getScanPublicId() == null) throw new Tv3Exception(404, "Frame chưa có ảnh scan");
        return storage.readPrivate(f.getScanPublicId());
    }
}
