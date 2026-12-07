package com.example.backend.service;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
@Profile("tv3")
public class MetadataSchemaGuard implements ApplicationRunner {
    private final JdbcTemplate jdbc;
    public MetadataSchemaGuard(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** Dừng khởi động nếu còn cột metadata cũ: ddl-auto không thể tự chuyển snapshot lịch sử. */
    @Override public void run(ApplicationArguments args) {
        Integer legacy = jdbc.queryForObject("""
                select count(*) from information_schema.columns
                where table_schema=database() and table_name='submissions'
                and column_name in ('film_brand','film_stock','iso','camera','lens','film_format',
                  'frame_number','shooting_date','shooting_location','developing_lab','scan_spec')
                """, Integer.class);
        if (legacy != null && legacy > 0)
            throw new IllegalStateException(
                    "TV3: backup and run src/database/patches/p02_1_film_metadata.sql before startup");
    }
}
