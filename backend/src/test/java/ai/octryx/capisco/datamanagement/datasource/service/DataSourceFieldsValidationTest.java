package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.dto.DataSourceDTO;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** A custom JDBC URL carries host, port and database, so those fields are optional then. */
class DataSourceFieldsValidationTest {

    private static DataSourceDTO database() {
        DataSourceDTO dto = new DataSourceDTO();
        dto.setName("orders");
        dto.setSourceType(DataSourceType.DATABASE);
        dto.setDriverClass("org.postgresql.Driver");
        return dto;
    }

    @Test
    @DisplayName("A custom URL (also a ${VAR} reference) needs no port, host or database")
    void customUrlWithoutPort() {
        DataSourceDTO dto = database();
        dto.setUseCustomUrl(true);
        dto.setConnectionUrl("${ORDERS_DB_URL}");

        assertDoesNotThrow(() -> DataSourceFields.validate(dto));
    }

    @Test
    @DisplayName("Use custom URL without a URL is refused")
    void customUrlMissing() {
        DataSourceDTO dto = database();
        dto.setUseCustomUrl(true);

        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> DataSourceFields.validate(dto));
        assertEquals("Connection URL is required when a custom URL is used", e.getMessage());
    }

    @Test
    @DisplayName("The guided setup still requires a port")
    void guidedSetupNeedsPort() {
        DataSourceDTO dto = database();
        dto.setHost("db.example.org");
        dto.setDatabase("orders");

        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> DataSourceFields.validate(dto));
        assertEquals("Port is required for database connections", e.getMessage());
    }
}
