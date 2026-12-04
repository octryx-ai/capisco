package ai.octryx.capisco.datamanagement.datasource.dto;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The tenant column has to be visible and settable through the user interface. */
class DataSourceTenantColumnTest {

    private final Validator reviewer = Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    @DisplayName("The form gets to see the stored tenant column")
    void theDtoCarriesTheColumn() {
        DataSource source = new DataSource();
        source.setName("demo-db");
        source.setTenantColumn("TENANT_ID");

        assertEquals("TENANT_ID", new DataSourceDTO(source).getTenantColumn());
    }

    @Test
    @DisplayName("An empty field is allowed - not every source carries tenants")
    void blankIsAllowed() {
        assertTrue(violations(null).isEmpty(), "null has to pass");
        assertTrue(violations("").isEmpty(), "the form sends an empty string for empty");
    }

    @Test
    @DisplayName("Only a real column name gets through - the value lands in the SQL text")
    void onlyColumnNamesGetThrough() {
        assertTrue(violations("TENANT_ID").isEmpty());
        assertFalse(violations("TENANT_ID) OR (1=1").isEmpty(), "parentheses do not belong in a column name");
        assertFalse(violations("tenant id").isEmpty(), "spaces would change the statement");
        assertFalse(violations("1_tenant").isEmpty(), "a column name does not start with a digit");
    }

    @Test
    @DisplayName("The tenant key kind reaches the form and only the three known values pass")
    void tenantKeyKind() {
        DataSource source = new DataSource();
        source.setName("reference");
        source.setTenantKeyKind("NO_TENANT");
        assertEquals("NO_TENANT", new DataSourceDTO(source).getTenantKeyKind());

        DataSourceDTO dto = new DataSourceDTO();
        dto.setName("source");
        for (String ok : new String[] {null, "", "DATA_ID", "PROPERTY", "NO_TENANT"}) {
            dto.setTenantKeyKind(ok);
            assertTrue(reviewer.validateProperty(dto, "tenantKeyKind").isEmpty(), ok + " has to pass");
        }
        for (String retired : new String[] {"ALL", "PROPERTY:partner_id", "property"}) {
            dto.setTenantKeyKind(retired);
            assertFalse(reviewer.validateProperty(dto, "tenantKeyKind").isEmpty(),
                    "an unknown kind must not be stored: " + retired);
        }
    }

    @Test
    @DisplayName("The key property travels with the kind and must look like a property key")
    void tenantKeyProperty() {
        DataSource source = new DataSource();
        source.setName("partner-data");
        source.setTenantKeyKind("PROPERTY");
        source.setTenantKeyProperty("partner_id");
        assertEquals("partner_id", new DataSourceDTO(source).getTenantKeyProperty());

        DataSourceDTO dto = new DataSourceDTO();
        dto.setName("source");
        for (String ok : new String[] {null, "", "partner_id"}) {
            dto.setTenantKeyProperty(ok);
            assertTrue(reviewer.validateProperty(dto, "tenantKeyProperty").isEmpty(), ok + " has to pass");
        }
        for (String bad : new String[] {"Partner Id", "1x", "x;drop"}) {
            dto.setTenantKeyProperty(bad);
            assertFalse(reviewer.validateProperty(dto, "tenantKeyProperty").isEmpty(), bad + " must not pass");
        }
    }

    private java.util.Set<jakarta.validation.ConstraintViolation<DataSourceDTO>> violations(String column) {
        DataSourceDTO dto = new DataSourceDTO();
        dto.setName("source");
        dto.setTenantColumn(column);
        return reviewer.validateProperty(dto, "tenantColumn");
    }
}
