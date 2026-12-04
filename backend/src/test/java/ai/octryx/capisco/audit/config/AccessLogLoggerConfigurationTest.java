package ai.octryx.capisco.audit.config;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.LoggerContext;
import ch.qos.logback.core.Appender;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.slf4j.LoggerFactory;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class AccessLogLoggerConfigurationTest {

    private final Logger audit = ((LoggerContext) LoggerFactory.getILoggerFactory()).getLogger("AUDIT_LOGGER");

    @AfterEach
    void detach() {
        audit.detachAndStopAllAppenders();
    }

    private AccessLogLoggerConfiguration config(String file) {
        AccessLogLoggerConfiguration c = new AccessLogLoggerConfiguration();
        ReflectionTestUtils.setField(c, "auditEnabled", true);
        ReflectionTestUtils.setField(c, "accessLogFile", file);
        ReflectionTestUtils.setField(c, "accessLogPattern", "%msg%n");
        ReflectionTestUtils.setField(c, "maxHistory", 30);
        ReflectionTestUtils.setField(c, "maxFileSize", "10MB");
        ReflectionTestUtils.setField(c, "totalSizeCap", "1GB");
        return c;
    }

    @Test
    @DisplayName("The audit file appender actually starts and writes (it silently did not)")
    void fileAppenderStartsAndWrites(@TempDir Path dir) throws Exception {
        Path file = dir.resolve("audit.log");
        config(file.toString()).configureAccessLogger();

        Appender<?> appender = audit.getAppender("AUDIT_FILE_APPENDER");
        assertNotNull(appender);
        assertTrue(appender.isStarted(), "file appender must be running");
        audit.info("audit-line");
        assertTrue(Files.readString(file).contains("audit-line"));
    }

    @Test
    @DisplayName("No file configured: stdout only, no file appender")
    void blankFileMeansStdoutOnly() {
        config("").configureAccessLogger();
        assertNull(audit.getAppender("AUDIT_FILE_APPENDER"));
        assertTrue(audit.getAppender("AUDIT_CONSOLE_APPENDER").isStarted());
    }
}
