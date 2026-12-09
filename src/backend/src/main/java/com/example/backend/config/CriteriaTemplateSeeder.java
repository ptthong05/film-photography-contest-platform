package com.example.backend.config;

import com.example.backend.service.CriteriaTemplateService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Bảo đảm luôn có bộ tiêu chí mặc định đặc thù ảnh phim */
@Component
public class CriteriaTemplateSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(CriteriaTemplateSeeder.class);

    private final CriteriaTemplateService templateService;

    public CriteriaTemplateSeeder(CriteriaTemplateService templateService) {
        this.templateService = templateService;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            templateService.ensureDefault();
        } catch (RuntimeException ex) {
            log.warn("Không tạo được bộ tiêu chí mặc định: {}", ex.getMessage());
        }
    }
}
