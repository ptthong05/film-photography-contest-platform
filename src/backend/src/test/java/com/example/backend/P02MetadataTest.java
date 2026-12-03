package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.example.backend.dto.SubmissionRequest;
import com.example.backend.entity.MasterDataItem;
import com.example.backend.enums.MasterDataType;
import com.example.backend.repository.MasterDataRepository;
import com.example.backend.service.MetadataValidation;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import java.util.Optional;

class P02MetadataTest {
    @Test void positiveIsoOutsideOldRangeIsValid() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var service = new MetadataValidation(catalog(), factory.getValidator());
            for (int iso : new int[] {1, 25, 6400, Integer.MAX_VALUE}) service.validate(request(iso, "1"));
        }
    }
    @Test void invalidIsoAndFrameAreRejectedInService() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var service = new MetadataValidation(catalog(), factory.getValidator());
            for (int iso : new int[] {-1, 0})
                assertThatThrownBy(() -> service.validate(request(iso, "1"))).hasMessageContaining("iso");
            for (String frame : new String[] {"0", "-1", "abc", "1000000000"})
                assertThatThrownBy(() -> service.validate(request(200, frame))).hasMessageContaining("frameNumber");
        }
    }
    @Test void missingInactiveOrWrongBrandStockIsRejected() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var repo = catalog();
            when(repo.findByTypeAndScopeAndNormalizedName(eq(MasterDataType.FILM_STOCK), anyString(), anyString()))
                    .thenReturn(Optional.empty());
            var service = new MetadataValidation(repo, factory.getValidator());
            assertThatThrownBy(() -> service.validate(request(200, "1"))).hasMessageContaining("FILM_STOCK");
            var inactive = new MasterDataItem(); inactive.setActive(false);
            when(repo.findByTypeAndScopeAndNormalizedName(eq(MasterDataType.FILM_BRAND), anyString(), anyString()))
                    .thenReturn(Optional.of(inactive));
            assertThatThrownBy(() -> service.validate(request(200, "1"))).hasMessageContaining("FILM_BRAND");
        }
    }
    static MasterDataRepository catalog() {
        var repo = mock(MasterDataRepository.class);
        var brand = new MasterDataItem(); brand.setActive(true);
        when(repo.findByTypeAndScopeAndNormalizedName(any(), anyString(), anyString()))
                .thenAnswer(i -> {
                    if (i.getArgument(0) == MasterDataType.FILM_BRAND) return Optional.of(brand);
                    var item = new MasterDataItem(); item.setActive(true);
                    return Optional.of(item);
                });
        return repo;
    }
    static SubmissionRequest request(int iso, String frame) {
        return new SubmissionRequest("contest", "Photo", null, "Street", null, "Kodak", "Gold", iso,
                "Canon", "50mm", "35mm", frame, null, "HN", "Lab", "4000dpi");
    }
}
