package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.example.backend.service.MetadataSchemaGuard;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class MetadataSchemaGuardTest {
    @Test void refusesStartupWithLegacyColumns() {
        var jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForObject(anyString(), eq(Integer.class))).thenReturn(11);
        assertThatThrownBy(() -> new MetadataSchemaGuard(jdbc).run(null))
                .hasMessageContaining("p02_1_film_metadata.sql");
    }
    @Test void acceptsMigratedSchema() {
        var jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForObject(anyString(), eq(Integer.class))).thenReturn(0);
        assertThatCode(() -> new MetadataSchemaGuard(jdbc).run(null)).doesNotThrowAnyException();
    }
}
