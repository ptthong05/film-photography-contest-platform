package com.example.backend.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * Dự án dùng ddl-auto=update, Hibernate chỉ thêm cột mới chứ không đổi kiểu cột đã có.
 * Bảng articles tạo trước đây có author_id BIGINT (id user giờ là UUID) và cover_image VARCHAR(500)
 * (không chứa được ảnh tải lên), nên đổi kiểu một lần khi khởi động. DB mới tạo đã đúng kiểu thì không làm gì.
 * Bỏ class này khi dự án chuyển sang Flyway.
 */
@Component
public class ArticleSchemaUpgrade implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(ArticleSchemaUpgrade.class);

    /** cột -> (kiểu đúng trong information_schema, lệnh đổi kiểu) */
    private static final Map<String, List<String>> UPGRADES = Map.of(
            "author_id", List.of("varchar", "ALTER TABLE articles MODIFY author_id VARCHAR(36) NOT NULL"),
            "cover_image", List.of("mediumtext", "ALTER TABLE articles MODIFY cover_image MEDIUMTEXT NULL"));

    private final JdbcTemplate jdbc;

    public ArticleSchemaUpgrade(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        UPGRADES.forEach((column, upgrade) -> {
            try {
                List<String> types = jdbc.queryForList(
                        "SELECT DATA_TYPE FROM information_schema.COLUMNS "
                                + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'articles' AND COLUMN_NAME = ?",
                        String.class, column);
                if (!types.isEmpty() && !upgrade.get(0).equalsIgnoreCase(types.get(0))) {
                    jdbc.execute(upgrade.get(1));
                    log.info("Đã đổi kiểu cột articles.{} từ {} sang {}", column, types.get(0), upgrade.get(0));
                }
            } catch (RuntimeException ex) {
                // Không chặn khởi động; lỗi hiện ra khi lưu bài nên ghi rõ để biết cần sửa tay
                log.warn("Không đổi được kiểu cột articles.{}: {}", column, ex.getMessage());
            }
        });
    }
}
