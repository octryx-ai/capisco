package ai.octryx.capisco.privacy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** The server side of masking: which columns, how, and the way back from a mask to its rows. */
class PersonalDataMaskingTest {

    private final MaskingFixture f = new MaskingFixture()
            .decide("demo.observations", "customer_email", MaskType.EMAIL)
            .decide("demo.observations", "customer_mobile_phone", MaskType.PHONE);

    private static Map<String, Object> row(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    private static QueryResultDTO result(List<Map<String, Object>> rows) {
        return new QueryResultDTO(new ArrayList<>(rows.get(0).keySet()), rows, rows.size(), 1, "q", false);
    }

    @Test
    @DisplayName("A dataset answer is masked by the statement's lineage; nothing raw is left in it")
    void datasetAnswerMasked() throws Exception {
        String sql = "SELECT customer_email AS mail, customer_mobile_phone, amount, upper(customer_email) AS shout "
                + "FROM demo.observations";
        var answer = f.service.maskDatasetAnswer(45L, sql, (Long) null, result(List.of(
                row("mail", "john@example.com", "customer_mobile_phone", "+44 7700 123412", "amount", 12.5,
                        "shout", "JOHN@EXAMPLE.COM"),
                row("mail", "john@example.com", "customer_mobile_phone", null, "amount", 3, "shout", "JOHN@EXAMPLE.COM"))));
        String json = new ObjectMapper().writeValueAsString(answer);
        assertFalse(json.contains("john@"), json);
        assertFalse(json.contains("JOHN@"), json);
        assertFalse(json.contains("1234512"), json);
        var rows = answer.getRows();
        assertTrue(String.valueOf(rows.get(0).get("mail")).startsWith("j***@example.com #"));
        assertEquals(rows.get(0).get("mail"), rows.get(1).get("mail"), "same value, same mask");
        assertEquals(12.5, rows.get(0).get("amount"));
        assertNull(rows.get(1).get("customer_mobile_phone"));
        assertTrue(String.valueOf(rows.get(0).get("shout")).startsWith("*** #"));
        assertEquals(List.of("mail", "customer_mobile_phone", "amount", "shout"), answer.getColumns());
    }

    @Test
    @DisplayName("Masking off: the answer leaves untouched")
    void offMeansUntouched() {
        f.on = false;
        var original = result(List.of(row("customer_email", "john@example.com")));
        assertSame(original, f.service.maskDatasetAnswer(45L, "SELECT customer_email FROM demo.observations",
                (Long) null, original));
    }

    @Test
    @DisplayName("Filter before mask: a mask the user was shown comes back as its value, others stay as they are")
    void filterBeforeMask() {
        var answer = f.service.maskDatasetAnswer(45L, "SELECT customer_email FROM demo.observations", (Long) null,
                result(List.of(row("customer_email", "john@example.com"))));
        String mask = (String) answer.getRows().get(0).get("customer_email");
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("row.customer_email", mask);
        values.put("filter.q", "typed by the user");
        var resolved = f.service.resolveValues(values);
        assertEquals("john@example.com", resolved.get("row.customer_email"));
        assertEquals("typed by the user", resolved.get("filter.q"));
        assertEquals(List.of("john@example.com", 5), f.service.resolveParams(List.of(mask, 5)));
        // another user cannot resolve a mask handed to this one
        f.user = "someone.else";
        assertEquals(mask, f.service.resolveValues(Map.of("v", mask)).get("v"));
    }

    @Test
    @DisplayName("Page declarations: mark a free-text column, declare a computed column non-personal - not a direct one")
    void pageDeclarations() throws Exception {
        JsonNode layout = new ObjectMapper().readTree("{\"privacy\":{\"fields\":["
                + "{\"column\":\"note_text\",\"mask\":\"FULL\"},"
                + "{\"column\":\"mail_hash\",\"mask\":\"NONE\",\"reason\":\"a hash\"},"
                + "{\"column\":\"customer_email\",\"mask\":\"NONE\"}]}}");
        var masks = f.service.forSql("SELECT customer_email, md5(customer_email) AS mail_hash, note_text "
                + "FROM demo.observations", List.of(7L), PageDeclarations.of(layout));
        assertEquals(MaskType.EMAIL, masks.typeOf("customer_email"), "the source decision stands");
        assertNull(masks.typeOf("mail_hash"));
        assertEquals(MaskType.FULL, masks.typeOf("note_text"));
    }

    @Test
    @DisplayName("BY_KEY: each value of a key/value list is masked as the field its key names; unknown keys fully")
    void byKey() throws Exception {
        f.decide("demo.observations", "customer_segment", null);
        JsonNode layout = new ObjectMapper().readTree("{\"privacy\":{\"fields\":["
                + "{\"column\":\"value\",\"mask\":\"BY_KEY\",\"keyColumn\":\"field\",\"keyPrefix\":\"customer_\"},"
                + "{\"column\":\"field\",\"mask\":\"NONE\"}]}}");
        var masks = f.service.forSql("SELECT kv.1 AS field, JSONExtractString(kv.2) AS value FROM demo.observations "
                + "ARRAY JOIN JSONExtractKeysAndValuesRaw(customer_email) AS kv", List.of(7L), PageDeclarations.of(layout));
        var rows = f.service.maskRows(List.of(row("field", "email", "value", "john@example.com"),
                row("field", "segment", "value", "5411"), row("field", "secret_thing", "value", "abc")), masks);
        assertTrue(String.valueOf(rows.get(0).get("value")).startsWith("j***@example.com #"), rows.toString());
        assertEquals("5411", rows.get(1).get("value"), "decided not personal stays readable");
        assertTrue(String.valueOf(rows.get(2).get("value")).startsWith("*** #"), "nobody decided: masked fully");
        assertEquals("email", rows.get(0).get("field"));
        var noDeclaration = f.service.maskRows(List.of(row("field", "segment", "value", "5411")),
                f.service.forSql("SELECT kv.1 AS field, JSONExtractString(kv.2) AS value FROM demo.observations "
                        + "ARRAY JOIN JSONExtractKeysAndValuesRaw(customer_email) AS kv", List.of(7L), PageDeclarations.none()));
        assertTrue(String.valueOf(noDeclaration.get(0).get("value")).startsWith("*** #"), "without BY_KEY: fail-closed");
        var otherStatement = f.service.maskRows(List.of(row("field", "x", "value", 42)),
                f.service.forSql("SELECT 'x' AS field, count(*) AS value FROM demo.observations", List.of(7L),
                        PageDeclarations.of(layout)));
        assertEquals(42, otherStatement.get(0).get("value"), "BY_KEY does not touch a value that carries nothing personal");
    }

    @Test
    @DisplayName("Provider: declared personal columns masked, undeclared keys masked fully (fail-closed)")
    void providerFailsClosed() {
        var masks = f.service.forColumns(Map.of("holder", MaskType.NAME), List.of("holder", "status"),
                PageDeclarations.none());
        var rows = f.service.maskRows(List.of(row("holder", "Maria Muster", "status", "open", "extra", "secret")), masks);
        assertTrue(String.valueOf(rows.get(0).get("holder")).startsWith("M. M. #"));
        assertEquals("open", rows.get(0).get("status"));
        assertTrue(String.valueOf(rows.get(0).get("extra")).startsWith("*** #"));
    }

    @Test
    @DisplayName("Payloads: values masked by key, also inside JSON held as text")
    void payloadByKey() throws Exception {
        String json = "{\"response\":{\"rows\":[{\"customer_email\":\"john@example.com\",\"amount\":3}]},"
                + "\"contextData\":\"{\\\"customer_mobile_phone\\\":\\\"+44 7700 123412\\\"}\",\"status\":\"OK\"}";
        String masked = f.service.maskJson(json);
        assertFalse(masked.contains("john@"), masked);
        assertFalse(masked.contains("1234512"), masked);
        assertTrue(masked.contains("\"status\":\"OK\""));
        assertTrue(masked.contains("\"amount\":3"));
    }
}
