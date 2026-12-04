package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/**
 * What a data source file may change in an environment. A pull must not switch off an environment's own TLS URL
 * (useCustomUrl true -> false), nor report a server-set default mode as a change.
 */
class ConnectionFieldsTravelTest {

    private static JsonNode json(String s) throws Exception {
        return new ObjectMapper().readTree(s);
    }

    @Test
    @DisplayName("useCustomUrl stays at home when the URL does")
    void useCustomUrlFollowsTheUrl() throws Exception {
        JsonNode literalUrlAtHome = json("{\"name\":\"t\",\"useCustomUrl\":false,\"_needsValueHere\":[\"connectionUrl\"]}");
        assertFalse(StagingImportDecoding.travels(literalUrlAtHome, "useCustomUrl"));

        JsonNode urlAsReference = json("{\"name\":\"t\",\"useCustomUrl\":true,\"connectionUrl\":\"${TRINO_URL}\"}");
        assertTrue(StagingImportDecoding.travels(urlAsReference, "useCustomUrl"));
    }

    @Test
    @DisplayName("An empty connection mode never overwrites, and equals the default")
    void connectionModeDefault() throws Exception {
        assertFalse(StagingImportDecoding.travels(json("{\"connectionMode\":null}"), "connectionMode"));
        assertFalse(StagingImportDecoding.travels(json("{\"connectionMode\":\"\"}"), "connectionMode"));
        assertTrue(StagingImportDecoding.travels(json("{\"connectionMode\":\"DIRECT\"}"), "connectionMode"));
        assertEquals(StagingImportDecoding.comparable("connectionMode", null),
                StagingImportDecoding.comparable("connectionMode", "DIRECT"));
        assertEquals(StagingImportDecoding.comparable("connectionMode", ""),
                StagingImportDecoding.comparable("connectionMode", null));
    }

    @Test
    @DisplayName("Ordinary settings still travel")
    void settingsTravel() throws Exception {
        JsonNode c = json("{\"driverClass\":\"io.trino.jdbc.TrinoDriver\",\"tenantColumn\":\"t\"}");
        assertTrue(StagingImportDecoding.travels(c, "driverClass"));
        assertTrue(StagingImportDecoding.travels(c, "tenantColumn"));
    }
}
