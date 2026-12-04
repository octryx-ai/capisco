package ai.octryx.capisco.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Provides the Jackson 2 ObjectMapper the application uses; Spring Boot 4 only auto-configures Jackson 3's.
 * Kept outside optional modules, with {@code findAndRegisterModules()} unchanged so the JSON output does not shift.
 */
@Configuration
public class JacksonConfig {

    @Bean
    public ObjectMapper objectMapper() {
        ObjectMapper mapper = new ObjectMapper();
        mapper.findAndRegisterModules();
        return mapper;
    }

    /**
     * Writes SQL arrays (a ClickHouse {@code Array(String)}, a PostgreSQL {@code text[]}) as JSON arrays in every HTTP
     * answer instead of the driver's internal object. A value the driver can no longer hand over is written as text
     * rather than failing the answer.
     */
    @Bean
    public tools.jackson.databind.JacksonModule sqlArrayModule() {
        tools.jackson.databind.module.SimpleModule module =
                new tools.jackson.databind.module.SimpleModule("sql-array");
        module.addSerializer(java.sql.Array.class, new tools.jackson.databind.ValueSerializer<java.sql.Array>() {
            @Override
            public void serialize(java.sql.Array value, tools.jackson.core.JsonGenerator gen,
                                  tools.jackson.databind.SerializationContext context) {
                Object elements;
                try {
                    elements = value.getArray();
                } catch (java.sql.SQLException e) {
                    gen.writeString(String.valueOf(value));
                    return;
                }
                context.writeValue(gen, elements);
            }
        });
        return module;
    }
}
