package ai.octryx.capisco.appbuilder.query;

import ai.octryx.capisco.appbuilder.query.SqlTemplateFiller.Dialect;
import ai.octryx.capisco.appbuilder.query.SqlTemplateFiller.ParamType;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.*;

/** A page parameter declared as text stays a string literal even when it holds digits only; a number must be one. */
class TypedPageParametersTest {

    private static final Function<String, String> NONE = name -> null;

    @Test
    void aTextParameterWithDigitsStaysAStringLiteral() {
        assertEquals("WHERE customer_id = '14911'", SqlTemplateFiller.fill("WHERE customer_id = ${param.customer_id}",
                Map.of("param.customer_id", "14911"), Dialect.STANDARD, NONE, Map.of("customer_id", ParamType.TEXT)));
        assertEquals("WHERE c = '0042'", SqlTemplateFiller.fill("WHERE c = ${param.c}",
                Map.of("param.c", "0042"), Dialect.BACKSLASH, NONE, Map.of("c", ParamType.TEXT)));
        assertEquals("WHERE c = '7'", SqlTemplateFiller.fill("WHERE c = '${param.c}'",
                Map.of("param.c", "7"), Dialect.STANDARD, NONE, Map.of("c", ParamType.TEXT)), "a quoted placeholder as before");
    }

    @Test
    void aNumberParameterMustBeANumber() {
        assertEquals("LIMIT 25", SqlTemplateFiller.fill("LIMIT ${param.n}", Map.of("param.n", "25"), Dialect.STANDARD,
                NONE, Map.of("n", ParamType.NUMBER)));
        var e = assertThrows(IllegalArgumentException.class, () -> SqlTemplateFiller.fill("LIMIT ${param.n}",
                Map.of("param.n", "25 OR 1=1"), Dialect.STANDARD, NONE, Map.of("n", ParamType.NUMBER)));
        assertTrue(e.getMessage().contains("must be a number"));
    }

    @Test
    void undeclaredParametersKeepTheOldRule() {
        assertEquals("WHERE id = 14911", SqlTemplateFiller.fill("WHERE id = ${param.id}",
                Map.of("param.id", "14911"), Dialect.STANDARD, NONE, Map.of("other", ParamType.TEXT)));
    }

    @Test
    void theLayoutDeclaresTheTypes() throws Exception {
        var json = new ObjectMapper();
        var asText = json.readTree("{\"settings\":{\"paramTypes\":\"{\\\"customer_id\\\":\\\"text\\\",\\\"n\\\":\\\"Number\\\"}\"}}");
        assertEquals(Map.of("customer_id", ParamType.TEXT, "n", ParamType.NUMBER), RegisteredStatements.paramTypes(asText));
        var asObject = json.readTree("{\"settings\":{\"paramTypes\":{\"customer_id\":\"text\",\"x\":\"date\"}}}");
        assertEquals(Map.of("customer_id", ParamType.TEXT), RegisteredStatements.paramTypes(asObject));
        assertEquals(Map.of(), RegisteredStatements.paramTypes(json.readTree("{\"settings\":{\"paramTypes\":\"not json\"}}")));
        assertEquals(Map.of(), RegisteredStatements.paramTypes(json.readTree("{}")));
    }
}
