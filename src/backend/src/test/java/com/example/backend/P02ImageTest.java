package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import com.example.backend.storage.ImageValidator;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;

class P02ImageTest {
    static byte[] png() throws Exception {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(4, 3, BufferedImage.TYPE_INT_RGB), "png", out);
        return out.toByteArray();
    }
    @Test void rejectsDisguisedExtensionAndMime() throws Exception {
        var validator = new ImageValidator(10000, 10000);
        byte[] bytes = png();
        assertThatThrownBy(() -> validator.validate(new MockMultipartFile("file", "fake.jpg", "image/png", bytes)))
                .hasMessageContaining("Phần mở rộng");
        assertThatThrownBy(() -> validator.validate(new MockMultipartFile("file", "photo.png", "image/jpeg", bytes)))
                .hasMessageContaining("MIME");
        assertThat(validator.validate(new MockMultipartFile("file", "photo.PNG", "image/png", bytes))).isEqualTo(bytes);
    }
    @Test void checksConfiguredWidthHeightAndPixelLimits() throws Exception {
        var file = new MockMultipartFile("file", "photo.png", "image/png", png());
        assertThatThrownBy(() -> new ImageValidator(10000, 10000, 5, 0, 0, 0).validate(file))
                .hasMessageContaining("chiều cao");
        assertThatThrownBy(() -> new ImageValidator(10000, 10000, 0, 0, 0, 2).validate(file))
                .hasMessageContaining("chiều cao");
        assertThatThrownBy(() -> new ImageValidator(10000, 11).validate(file)).hasMessageContaining("Kích thước");
    }
    @Test void rejectsCorruptPng() throws Exception {
        byte[] truncated = java.util.Arrays.copyOf(png(), 30);
        assertThatThrownBy(() -> new ImageValidator(10000, 10000).validate(
                new MockMultipartFile("file", "photo.png", "image/png", truncated)))
                .isInstanceOf(com.example.backend.exception.Tv3Exception.class);
    }
}
