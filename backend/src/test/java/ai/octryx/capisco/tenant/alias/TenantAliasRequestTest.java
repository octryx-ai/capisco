package ai.octryx.capisco.tenant.alias;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * An alias as it arrives from the form. The tenant is in the path of the request, not in its body,
 * and the service sets it.
 */
@DisplayName("an alias request")
class TenantAliasRequestTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Validator VALIDATOR =
            Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    @DisplayName("carries no tenant and is accepted anyway - the path names it")
    void bodyWithoutTenant() throws Exception {
        TenantAlias alias = JSON.readValue(
                "{\"aliasKey\":\"DAK_DK\",\"propertyValues\":{\"4\":\"208\"}}", TenantAlias.class);

        assertNull(alias.getTenantId());
        assertEquals("DAK_DK", alias.getAliasKey());
        assertEquals("208", alias.getPropertyValues().get(4L));
        assertTrue(VALIDATOR.validate(alias).isEmpty(),
                () -> "a form body must not be refused: " + VALIDATOR.validate(alias));
    }

    @Test
    @DisplayName("without the id that arrives with an incoming record it is refused")
    void keyIsRequired() throws Exception {
        TenantAlias alias = JSON.readValue("{\"aliasKey\":\"  \"}", TenantAlias.class);

        assertFalse(VALIDATOR.validate(alias).isEmpty());
    }

    @Test
    @DisplayName("an alias without values of its own holds a map, not null")
    void valuesDefault() throws Exception {
        TenantAlias alias = JSON.readValue("{\"aliasKey\":\"ACME_RETAIL\"}", TenantAlias.class);

        assertTrue(alias.getPropertyValues().isEmpty());
    }
}
