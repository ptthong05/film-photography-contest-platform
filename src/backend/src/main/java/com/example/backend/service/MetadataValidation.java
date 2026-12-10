package com.example.backend.service;

import com.example.backend.dto.SubmissionRequest;
import com.example.backend.entity.MasterDataItem;
import com.example.backend.enums.MasterDataType;
import com.example.backend.exception.Tv3Exception;
import com.example.backend.repository.MasterDataRepository;
import jakarta.validation.Validator;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Service;
import java.text.Normalizer;
import java.util.Locale;

@Service
@Profile("tv3")
public class MetadataValidation {
    private final MasterDataRepository catalog;
    private final Validator validator;
    private final boolean allowAutoCreateInDemo;

    public MetadataValidation(MasterDataRepository catalog, Validator validator) {
        this.catalog = catalog;
        this.validator = validator;
        this.allowAutoCreateInDemo = false;
    }

    @Autowired
    public MetadataValidation(MasterDataRepository catalog, Validator validator, Environment env) {
        this.catalog = catalog;
        this.validator = validator;
        this.allowAutoCreateInDemo = env != null && env.acceptsProfiles(Profiles.of("demo"));
    }

    /** Kiểm tra DTO và danh mục active khi nộp/sửa; không áp dụng lại lên snapshot lịch sử. */
    public void validate(SubmissionRequest q) {
        validateFields(q);
        var brand = item(MasterDataType.FILM_BRAND, q.filmBrand(), "");
        item(MasterDataType.FILM_STOCK, q.filmStock(), brand.getId());
        item(MasterDataType.FILM_FORMAT, q.format(), "");
        item(MasterDataType.CAMERA, q.camera(), "");
        item(MasterDataType.LENS, q.lens(), "");
        item(MasterDataType.LAB, q.developingLab(), "");
    }

    /** Chặn null/ISO/số Frame sai trước khi service parse số hoặc đối chiếu cuộn phim. */
    public void validateFields(SubmissionRequest q) {
        var errors = validator.validate(q);
        if (!errors.isEmpty()) throw new Tv3Exception(400, errors.stream()
                .map(e -> e.getPropertyPath() + ": " + e.getMessage()).sorted()
                .collect(java.util.stream.Collectors.joining("; ")));
    }

    /** Chuẩn hóa tên như P01; scope bảo đảm dòng phim thuộc đúng hãng. */
    private MasterDataItem item(MasterDataType type, String name, String scope) {
        String cleanName = name == null ? "" : name.strip().replaceAll("\\s+", " ");
        String normalized = Normalizer.normalize(cleanName, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT);
        var existing = catalog.findByTypeAndScopeAndNormalizedName(type, scope, normalized);
        if (existing.isPresent()) {
            return existing
                    .filter(i -> i.getActive() && (i.getBrand() == null || i.getBrand().getActive()))
                    .orElseThrow(() -> new Tv3Exception(400, type + ": danh mục không tồn tại, ngừng sử dụng hoặc sai hãng"));
        }
        if (!allowAutoCreateInDemo || normalized.isEmpty()) {
            throw new Tv3Exception(400, type + ": danh mục không tồn tại, ngừng sử dụng hoặc sai hãng");
        }
        if (type == MasterDataType.FILM_STOCK) {
            boolean belongsToAnotherBrand = catalog.findByTypeOrderByNameAsc(MasterDataType.FILM_STOCK).stream()
                    .anyMatch(other -> normalized.equals(other.getNormalizedName()) && !scope.equals(other.getScope()));
            if (belongsToAnotherBrand) {
                throw new Tv3Exception(400, type + ": danh mục không tồn tại, ngừng sử dụng hoặc sai hãng");
            }
        }
        MasterDataItem created = new MasterDataItem();
        created.setType(type);
        created.setName(cleanName);
        created.setNormalizedName(normalized);
        created.setScope(scope);
        if (type == MasterDataType.FILM_STOCK && !scope.isEmpty()) {
            catalog.findById(scope).ifPresent(created::setBrand);
        }
        created.setActive(true);
        return catalog.saveAndFlush(created);
    }
}
