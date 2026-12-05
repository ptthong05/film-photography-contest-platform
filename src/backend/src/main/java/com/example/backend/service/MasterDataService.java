package com.example.backend.service;

import com.example.backend.dto.*;
import com.example.backend.entity.MasterDataItem;
import com.example.backend.enums.*;
import com.example.backend.exception.Tv3Exception;
import com.example.backend.integration.CurrentActor;
import com.example.backend.repository.MasterDataRepository;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.*;

@Service
@Profile("tv3")
@Transactional
public class MasterDataService {
    private final MasterDataRepository repo;
    private final CurrentActor actors;

    public MasterDataService(MasterDataRepository repo, CurrentActor actors) {
        this.repo = repo;
        this.actors = actors;
    }

    /**
     * type là bộ lọc tùy chọn; includeInactive yêu cầu vai trò Admin. Mục hoặc hãng cha đã ngừng sử dụng
     * được ẩn khỏi danh sách chọn.
     */
    public List<MasterDataResponse> list(MasterDataType type, boolean includeInactive) {
        var a = actors.require(Role.ADMIN, Role.PARTICIPANT, Role.ORGANIZER, Role.JUDGE);
        if (includeInactive && a.role() != Role.ADMIN)
            throw new Tv3Exception(403, "Chỉ Admin xem danh mục ngừng sử dụng");
        var items = type == null ? repo.findAll() : repo.findByTypeOrderByNameAsc(type);
        return items.stream()
                .filter(i -> includeInactive || usable(i))
                .map(MasterDataResponse::from)
                .toList();
    }

    /**
     * Kiểm tra danh tính trước khi đọc id; Admin đọc được mục ngừng sử dụng, các vai trò còn lại nhận 404
     * để tránh dùng danh mục không hợp lệ.
     */
    public MasterDataResponse get(String id) {
        var a = actors.require(Role.ADMIN, Role.PARTICIPANT, Role.ORGANIZER, Role.JUDGE);
        var i = find(id);
        if (a.role() != Role.ADMIN && !usable(i))
            throw new Tv3Exception(404, "Không tìm thấy danh mục");
        return MasterDataResponse.from(i);
    }

    /**
     * Chỉ Admin được tạo. apply chuẩn hóa tên, kiểm tra hãng cha và trùng lặp; saveAndFlush phát hiện vi
     * phạm UNIQUE ngay trong transaction.
     */
    public MasterDataResponse create(MasterDataRequest q) {
        actors.require(Role.ADMIN);
        var i = new MasterDataItem();
        apply(i, q);
        return MasterDataResponse.from(repo.saveAndFlush(i));
    }

    /**
     * Khóa mục id để tránh hai cập nhật ghi đè; không đổi type. Dữ liệu JSON q chỉ sửa danh mục, không viết
     * lại metadata snapshot của Submission.
     */
    public MasterDataResponse update(String id, MasterDataRequest q) {
        actors.require(Role.ADMIN);
        var i =
                repo.lockById(id)
                        .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy danh mục"));
        if (i.getType() != q.type()) throw new Tv3Exception(409, "Không đổi loại danh mục đã tạo");
        apply(i, q);
        return MasterDataResponse.from(repo.saveAndFlush(i));
    }

    /**
     * Ngừng sử dụng bằng active=false thay vì xóa cứng. Khóa bản ghi và kiểm tra Admin; quan hệ hãng/dòng
     * phim và dữ liệu lịch sử được giữ nguyên.
     */
    public void delete(String id) {
        actors.require(Role.ADMIN);
        var i =
                repo.lockById(id)
                        .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy danh mục"));
        i.setActive(false);
        repo.saveAndFlush(i);
    }

    private MasterDataItem find(String id) {
        return repo.findById(id)
                .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy danh mục"));
    }

    private boolean usable(MasterDataItem i) {
        return i.getActive() && (i.getBrand() == null || i.getBrand().getActive());
    }

    /**
     * q chứa dữ liệu danh mục. Chuẩn hóa Unicode/khoảng trắng/chữ thường để chống trùng; scope là id hãng
     * với FILM_STOCK, chuỗi rỗng với loại khác.
     * Hãng cha phải là FILM_BRAND đang hoạt động; UNIQUE trong DB bảo vệ cả hai request cùng vượt qua kiểm
     * tra service.
     */
    private void apply(MasterDataItem i, MasterDataRequest q) {
        String name =
                Normalizer.normalize(q.name(), Normalizer.Form.NFKC)
                        .strip()
                        .replaceAll("\\s+", " ");
        String normalized = name.toLowerCase(Locale.ROOT);
        if (name.isBlank() || name.length() > 120)
            throw new Tv3Exception(400, "Tên danh mục không hợp lệ");
        MasterDataItem brand = null;
        String scope = "";
        if (q.type() == MasterDataType.FILM_STOCK) {
            if (q.brandId() == null || q.brandId().isBlank())
                throw new Tv3Exception(400, "Dòng phim phải thuộc hãng phim");
            brand =
                    repo.lockById(q.brandId())
                            .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy hãng phim"));
            if (brand.getType() != MasterDataType.FILM_BRAND || !brand.getActive())
                throw new Tv3Exception(409, "Hãng phim không còn sử dụng");
            scope = brand.getId();
        } else if (q.brandId() != null && !q.brandId().isBlank())
            throw new Tv3Exception(400, "Chỉ dòng phim có hãng phim cha");
        if (repo.existsByTypeAndScopeAndNormalizedNameAndIdNot(
                q.type(), scope, normalized, i.getId()))
            throw new Tv3Exception(409, "Danh mục đã tồn tại");
        i.setType(q.type());
        i.setName(name);
        i.setNormalizedName(normalized);
        i.setScope(scope);
        i.setBrand(brand);
        i.setActive(q.active());
    }
}
