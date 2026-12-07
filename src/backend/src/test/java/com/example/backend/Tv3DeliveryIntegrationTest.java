package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.example.backend.entity.User;
import com.example.backend.enums.Role;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.storage.ImageStorage;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("tv3")
@Transactional
@EnabledIfEnvironmentVariable(named = "TV3_TEST_MYSQL_URL", matches = ".+")
class Tv3DeliveryIntegrationTest {
    @DynamicPropertySource
    static void database(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", () -> System.getenv("TV3_TEST_MYSQL_URL"));
        r.add("spring.datasource.username", () -> System.getenv("TV3_TEST_MYSQL_USER"));
        r.add("spring.datasource.password", () -> System.getenv("TV3_TEST_MYSQL_PASSWORD"));
    }

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired SubmissionRepository submissions;
    @MockBean ImageStorage storage;

    @Test
    void ownerApprovesRegistrationAndReviewsSubmittedFrameWithEvidence() throws Exception {
        Account owner = login(Role.ORGANIZER);
        Account outsider = login(Role.ORGANIZER);
        Account participant = login(Role.PARTICIPANT);
        Account admin = login(Role.ADMIN);
        var now = LocalDateTime.now();
        String contestId = id(send(post("/api/contests"), owner, Map.of("title", "TV3 delivery",
                "startDate", now.minusDays(2).toString(), "endDate", now.plusDays(2).toString(),
                "registrationDeadline", now.plusDays(1).toString(), "maxPhotosPerPerson", 1)), 201);
        String registrationId = id(send(post("/api/registrations"), participant,
                Map.of("contestId", contestId, "userId", participant.id())), 201);
        mvc.perform(patch("/api/registrations/{id}/review", registrationId).param("status", "APPROVED")
                .header("Authorization", outsider.token())).andExpect(status().isForbidden());
        mvc.perform(patch("/api/registrations/{id}/review", registrationId).param("status", "APPROVED")
                .header("Authorization", owner.token())).andExpect(status().isOk());

        String name = "TV3 " + UUID.randomUUID().toString().substring(0, 8);
        String brandId = catalog(admin, "FILM_BRAND", name, null);
        catalog(admin, "FILM_STOCK", name, brandId);
        for (String type : new String[]{"CAMERA", "LENS", "FILM_FORMAT", "LAB"}) catalog(admin, type, name, null);
        String roll = id(send(post("/api/film-rolls"), participant, Map.of("name", name, "brand", name,
                "cameraBody", name, "format", name, "iso", 200, "totalFrames", 36)), 201);
        String frame = id(send(post("/api/film-rolls/{roll}/frames", roll), participant,
                Map.of("frameNumber", 20, "notes", "Chụp ngược sáng")), 201);
        when(storage.uploadPrivate(any())).thenAnswer(invocation -> new ImageStorage.Asset(
                "https://example.invalid/private", "filmcontest-tv3/private/" + UUID.randomUUID()));
        mvc.perform(multipart("/api/film-rolls/{roll}/frames/{frame}/scan", roll, frame).file(image())
                .header("Authorization", participant.token())).andExpect(status().isNoContent());
        var form = multipart("/api/submissions").param("contestId", contestId).param("title", "Khung 20")
                .param("category", "Film").param("frameId", frame).param("filmBrand", name)
                .param("filmStock", name).param("iso", "200").param("camera", name).param("lens", name)
                .param("format", name).param("frameNumber", "20").param("shootingLocation", "Đà Nẵng")
                .param("developingLab", name).param("scanningSpecs", "2400 dpi")
                .header("Authorization", participant.token());
        String entry = id(mvc.perform(form).andExpect(jsonPath("$.status").value("PENDING")), 201);
        mvc.perform(form).andExpect(status().isConflict());
        mvc.perform(get("/api/submissions/mine").header("Authorization", participant.token()))
                .andExpect(jsonPath("$[0].id").value(entry));
        mvc.perform(get("/api/submissions").param("contestId", contestId).header("Authorization", owner.token()))
                .andExpect(jsonPath("$[0].id").value(entry));
        send(patch("/api/submissions/{id}/review", entry), outsider, Map.of("status", "VERIFIED"))
                .andExpect(status().isForbidden());
        send(post("/api/submissions/{id}/evidence-requests", entry), owner, Map.of("reason", "Gửi ảnh âm bản"))
                .andExpect(status().isNoContent());
        send(patch("/api/submissions/{id}/review", entry), owner, Map.of("status", "VERIFIED"))
                .andExpect(status().isConflict());
        mvc.perform(multipart("/api/submissions/{id}/evidence", entry).file(image())
                .header("Authorization", participant.token())).andExpect(status().isNoContent());
        send(patch("/api/submissions/{id}/review", entry), owner, Map.of("status", "VERIFIED"))
                .andExpect(jsonPath("$.status").value("VERIFIED"));
        var saved = submissions.findById(entry).orElseThrow();
        assertThat(saved.getMetadata().getFrameNumber()).isEqualTo("20");
        assertThat(saved.getStatus().name()).isEqualTo("VERIFIED");
        mvc.perform(get("/api/assignments/setup").param("contestId", contestId).header("Authorization", owner.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.submissions[0].id").value(entry));
        mvc.perform(get("/api/submissions/{id}/verification-history", entry).header("Authorization", owner.token()))
                .andExpect(jsonPath("$.length()").value(3));
    }

    private String catalog(Account admin, String type, String name, String brandId) throws Exception {
        var body = new java.util.HashMap<String, Object>(Map.of("type", type, "name", name, "active", true));
        if (brandId != null) body.put("brandId", brandId);
        return id(send(post("/api/master-data"), admin, body), 201);
    }

    private Account login(Role role) throws Exception {
        String password = UUID.randomUUID().toString();
        User user = new User();
        user.setEmail(UUID.randomUUID() + "@example.test"); user.setName("TV3 " + role);
        user.setRole(role); user.setStatus("ACTIVE"); user.setPassword(encoder.encode(password));
        user = users.saveAndFlush(user);
        String response = mvc.perform(post("/api/auth/login").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email", user.getEmail(), "password", password))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return new Account(user.getId(), "Bearer " + json.readTree(response).get("accessToken").asText());
    }

    private ResultActions send(MockHttpServletRequestBuilder request, Account actor, Object body) throws Exception {
        return mvc.perform(request.header("Authorization", actor.token()).contentType("application/json")
                .content(json.writeValueAsString(body)));
    }

    private String id(ResultActions response, int expected) throws Exception {
        return json.readTree(response.andExpect(status().is(expected)).andReturn().getResponse().getContentAsString())
                .get("id").asText();
    }

    private MockMultipartFile image() throws Exception {
        var buffer = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(8, 8, BufferedImage.TYPE_INT_RGB), "png", buffer);
        return new MockMultipartFile("file", "proof.png", "image/png", buffer.toByteArray());
    }

    private record Account(String id, String token) {}
}
