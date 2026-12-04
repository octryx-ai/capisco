package ai.octryx.capisco.tenant.property;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A property as it arrives from the form. */
@DisplayName("a property request")
class PropertyRequestTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Validator VALIDATOR =
            Validation.buildDefaultValidatorFactory().getValidator();

    @Test
    @DisplayName("without a display order is read with the defaults and passes validation")
    void formBodyIsAccepted() throws Exception {
        Property property = JSON.readValue(
                "{\"name\":\"Reference currency\",\"type\":\"string\",\"required\":false,"
                        + "\"key\":\"reference_currency\",\"cardinality\":\"one\"}",
                Property.class);

        assertEquals("reference_currency", property.getKey());
        assertEquals("one", property.getCardinality());
        assertEquals(0, property.getDisplayOrder());
        assertTrue(VALIDATOR.validate(property).isEmpty(),
                () -> "a form body must not be refused: " + VALIDATOR.validate(property));
    }

    @Test
    @DisplayName("names its cardinality one even when the body leaves it out")
    void cardinalityDefaults() throws Exception {
        Property property = JSON.readValue(
                "{\"name\":\"Legacy note\",\"type\":\"text\",\"required\":false}", Property.class);

        assertEquals(TenantPropertyValueCodec.ONE, property.getCardinality());
    }
}
