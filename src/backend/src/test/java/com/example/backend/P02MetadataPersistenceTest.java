package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import com.example.backend.entity.*;
import com.example.backend.enums.*;
import com.example.backend.repository.*;
import com.example.backend.service.MetadataValidation;
import jakarta.persistence.EntityManager;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@DataJpaTest(properties = "spring.jpa.hibernate.ddl-auto=update")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@EnabledIfEnvironmentVariable(named = "TV3_TEST_MYSQL_URL", matches = ".+")
class P02MetadataPersistenceTest {
    @DynamicPropertySource static void db(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", () -> System.getenv("TV3_TEST_MYSQL_URL"));
        r.add("spring.datasource.username", () -> System.getenv("TV3_TEST_MYSQL_USER"));
        r.add("spring.datasource.password", () -> System.getenv("TV3_TEST_MYSQL_PASSWORD"));
    }
    @Autowired SubmissionRepository submissions;
    @Autowired MasterDataRepository catalog;
    @Autowired EntityManager em;

    MasterDataItem item(MasterDataType type, String name, MasterDataItem brand) {
        var i = new MasterDataItem(); i.setType(type); i.setName(name);
        i.setNormalizedName(name.toLowerCase(java.util.Locale.ROOT));
        i.setScope(brand == null ? "" : brand.getId()); i.setBrand(brand); i.setActive(true);
        return catalog.saveAndFlush(i);
    }
    void seed() {
        var brand = item(MasterDataType.FILM_BRAND, "Kodak", null);
        item(MasterDataType.FILM_STOCK, "Gold", brand);
        item(MasterDataType.FILM_FORMAT, "35mm", null);
        item(MasterDataType.CAMERA, "Canon", null);
        item(MasterDataType.LENS, "50mm", null);
        item(MasterDataType.LAB, "Lab", null);
    }
    @Test void catalogRelationAndInactiveAreCheckedAgainstMySql() {
        seed();
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validation = new MetadataValidation(catalog, factory.getValidator());
            validation.validate(P02MetadataTest.request(6400, "1"));
            var stock = catalog.findByTypeOrderByNameAsc(MasterDataType.FILM_STOCK).get(0);
            stock.setScope("wrong-brand"); catalog.flush();
            assertThatThrownBy(() -> validation.validate(P02MetadataTest.request(200, "1")))
                    .hasMessageContaining("FILM_STOCK");
            stock.setScope(stock.getBrand().getId()); stock.setActive(false); catalog.flush();
            assertThatThrownBy(() -> validation.validate(P02MetadataTest.request(200, "1")))
                    .hasMessageContaining("FILM_STOCK");
        }
    }
    @Test void snapshotLivesOnlyInMetadataTableAndSurvivesCatalogChanges() {
        seed();
        var s = new Submission(); s.setContestId("test"); s.setParticipantId("owner");
        s.setTitle("Photo"); s.setCategory("Street"); s.setStatus(SubmissionStatus.PENDING);
        s.setImageUrl("https://example.invalid/image"); s.setImagePublicId("test");
        s.setMetadata(P02MetadataTest.request(6400, "1").metadata());
        submissions.saveAndFlush(s);
        String id = s.getId();
        var brand = catalog.findByTypeOrderByNameAsc(MasterDataType.FILM_BRAND).get(0);
        brand.setName("Changed"); brand.setActive(false); catalog.flush(); em.clear();
        var saved = submissions.findById(id).orElseThrow();
        assertThat(saved.getMetadata().getFilmBrand()).isEqualTo("Kodak");
        assertThat(saved.getMetadata().getIso()).isEqualTo(6400);
        assertThat(em.createNativeQuery("select film_brand from film_metadata where submission_id=:id")
                .setParameter("id", id).getSingleResult()).isEqualTo("Kodak");
        saved.setMetadata(P02MetadataTest.request(25, "2").metadata()); submissions.flush(); em.clear();
        assertThat(submissions.findById(id).orElseThrow().getMetadata().getIso()).isEqualTo(25);
        submissions.deleteById(id); submissions.flush();
        assertThat(((Number) em.createNativeQuery("select count(*) from film_metadata where submission_id=:id")
                .setParameter("id", id).getSingleResult()).longValue()).isZero();
    }
}
