package ai.octryx.capisco.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

/**
 * backend/.env is read on start: application.yml imports it as an optional
 * properties file, so KEY=value lines fill the ${JWT_SECRET:} style
 * placeholders, and a missing file is no error.
 */
class DotEnvImportTest {

    static final String IMPORT = "optional:file:.env[.properties]";

    @Configuration
    static class Empty {
    }

    @Test
    void applicationYmlImportsTheDotEnvFile() throws Exception {
        String yml = new ClassPathResource("application.yml").getContentAsString(StandardCharsets.UTF_8);
        assertTrue(yml.contains("import: \"" + IMPORT + "\""), "application.yml must import " + IMPORT);
    }

    @Test
    void aDotEnvFileFillsThePlaceholders(@TempDir Path dir) throws Exception {
        Path env = dir.resolve(".env");
        Files.writeString(env, "# comment\nJWT_SECRET=from-dot-env\nJASYPT_ENCRYPTOR_PASSWORD=pw\n");
        try (var context = new SpringApplicationBuilder(Empty.class)
                .web(WebApplicationType.NONE)
                .properties("spring.config.import=" + IMPORT.replace("file:.env", "file:" + env),
                        "spring.main.banner-mode=off",
                        "probe=${JWT_SECRET:}")
                .run()) {
            assertEquals("from-dot-env", context.getEnvironment().getProperty("probe"));
            assertEquals("pw", context.getEnvironment().getProperty("JASYPT_ENCRYPTOR_PASSWORD"));
        }
    }

    @Test
    void aMissingDotEnvFileIsNoError(@TempDir Path dir) {
        try (var context = new SpringApplicationBuilder(Empty.class)
                .web(WebApplicationType.NONE)
                .properties("spring.config.import=optional:file:" + dir.resolve(".env") + "[.properties]",
                        "spring.main.banner-mode=off")
                .run()) {
            assertNull(context.getEnvironment().getProperty("JWT_SECRET_PROBE_UNSET"));
        }
    }
}
