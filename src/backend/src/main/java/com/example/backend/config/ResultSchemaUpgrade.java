package com.example.backend.config;

import com.example.backend.service.ResultService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * contest_results trước đây unique theo (contest_id, submission_id) nên không công bố lại được khi giữ lịch sử.
 * ddl-auto=update không xoá ràng buộc cũ, nên bỏ nó một lần khi khởi động rồi gom kết quả cũ thành một lần công bố.
 * DB mới tạo không có ràng buộc cũ và không có dữ liệu cũ thì không làm gì. Bỏ class này khi chuyển sang Flyway.
 * Chạy khi ứng dụng sẵn sàng (sau mọi CommandLineRunner/ApplicationRunner) để kết quả do DemoContestSeeder ghi
 * theo kiểu cũ (chưa gắn lần công bố) được gom ngay trong lần khởi động đó.
 */
@Component
public class ResultSchemaUpgrade {

    private static final Logger log = LoggerFactory.getLogger(ResultSchemaUpgrade.class);
    private static final String LEGACY_UNIQUE = "uk_result_contest_submission";

    private final JdbcTemplate jdbc;
    private final ResultService resultService;

    public ResultSchemaUpgrade(JdbcTemplate jdbc, ResultService resultService) {
        this.jdbc = jdbc;
        this.resultService = resultService;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void upgrade() {
        try {
            Integer legacyIndexes = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM information_schema.STATISTICS "
                            + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contest_results' AND INDEX_NAME = ?",
                    Integer.class, LEGACY_UNIQUE);
            if (legacyIndexes != null && legacyIndexes > 0) {
                jdbc.execute("ALTER TABLE contest_results DROP INDEX " + LEGACY_UNIQUE);
                log.info("Đã bỏ ràng buộc cũ {} của contest_results", LEGACY_UNIQUE);
            }
        } catch (RuntimeException ex) {
            log.warn("Không bỏ được ràng buộc {}: {}", LEGACY_UNIQUE, ex.getMessage());
        }
        try {
            int keyed = resultService.backfillActivePublicationKeys();
            if (keyed > 0) {
                log.info("Đã gán khóa công bố đang hiệu lực cho {} lần công bố cũ", keyed);
            }
        } catch (RuntimeException ex) {
            log.warn("Không gán được khóa công bố đang hiệu lực: {}", ex.getMessage());
        }
        try {
            int adopted = resultService.adoptLegacyResults();
            if (adopted > 0) {
                log.info("Đã gom kết quả cũ của {} cuộc thi thành lần công bố", adopted);
            }
        } catch (RuntimeException ex) {
            log.warn("Không gom được kết quả công bố cũ: {}", ex.getMessage());
        }
    }
}
