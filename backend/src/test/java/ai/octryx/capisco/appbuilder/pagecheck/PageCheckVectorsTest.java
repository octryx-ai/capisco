package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;

import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

/**
 * Parity with the builder: every vector under pagecheck/vectors runs through this check AND through
 * pageCheckStatic.ts (frontend pageCheckVectors.test.ts reads the same files). The expected findings were produced by
 * the TypeScript check, which is the source of truth - a vector that fails here is a place where the server would
 * report differently from the builder.
 */
class PageCheckVectorsTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    /** The rules of pageCheckStatic.ts. Each needs a vector that fires it and one that stays silent. */
    private static final Set<String> RULES = Set.of("placeholderWithoutSource", "templateNotFilledIn",
            "tileWithoutQuery", "fieldMappingMissing", "columnWithoutData", "tileWithoutContent", "eventWithoutSender",
            "targetPageMissing", "targetPageNotPublished", "linkFieldMissing", "rawHeading", "translationMissing",
            "noAccess");

    private static List<Path> vectorFiles() throws Exception {
        URL dir = PageCheckVectorsTest.class.getResource("/pagecheck/vectors");
        assertNotNull(dir, "the shared vectors are on the test classpath");
        try (Stream<Path> files = Files.list(Path.of(dir.toURI()))) {
            return files.filter(p -> p.toString().endsWith(".json")).sorted().toList();
        }
    }

    @TestFactory
    @DisplayName("Every shared vector gives the builder's findings, in the builder's order")
    Stream<DynamicTest> vectors() throws Exception {
        return vectorFiles().stream().map(file -> DynamicTest.dynamicTest(file.getFileName().toString(), () -> {
            JsonNode vector = JSON.readTree(file.toFile());
            PageCheckContext context = JSON.treeToValue(vector.get("context"), PageCheckContext.class);
            List<Finding> actual = PageCheck.check(JSON.writeValueAsString(vector.get("layout")), context);

            JsonNode expected = vector.get("expected");
            assertEquals(expected.size(), actual.size(), () -> "number of findings, got " + rules(actual));
            for (int i = 0; i < expected.size(); i++) {
                JsonNode want = expected.get(i);
                JsonNode got = JSON.valueToTree(actual.get(i));
                for (Iterator<String> it = want.fieldNames(); it.hasNext(); ) {
                    String field = it.next();
                    if (!same(want.get(field), got.get(field))) {
                        fail("finding " + i + " (" + want.path("rule").asText() + ") field '" + field + "': expected "
                                + want.get(field) + " but was " + got.get(field));
                    }
                }
                // The builder shows nothing of what the server adds - but the message must be complete English.
                String message = actual.get(i).message();
                assertTrue(message != null && !message.isBlank() && !message.contains("{{")
                        && !message.startsWith("pageCheck."), () -> "rendered message: " + message);
            }
        }));
    }

    @Test
    @DisplayName("Each rule has a vector that fires it and one named for it that stays silent about it")
    void everyRuleIsCovered() throws Exception {
        Map<String, int[]> seen = new TreeMap<>();
        for (Path file : vectorFiles()) {
            JsonNode vector = JSON.readTree(file.toFile());
            String name = vector.get("name").asText();
            String rule = name.substring(0, name.indexOf('-'));
            // Whole-page vectors ("wholePage-...") cover several rules at once.
            if (!RULES.contains(rule)) continue;
            boolean fires = false;
            for (JsonNode e : vector.get("expected")) fires |= e.get("rule").asText().equals(rule);
            int[] counts = seen.computeIfAbsent(rule, r -> new int[2]);
            if (name.contains("-pos-")) {
                assertTrue(fires, name + " is meant to fire " + rule);
                counts[0]++;
            } else if (name.contains("-neg-")) {
                assertFalse(fires, name + " is meant to stay silent about " + rule);
                counts[1]++;
            }
        }
        for (String rule : RULES) {
            int[] counts = seen.get(rule);
            assertTrue(counts != null && counts[0] > 0 && counts[1] > 0, rule + " needs a positive and a negative vector");
        }
    }

    @Test
    @DisplayName("A layout that is not JSON is refused, not reported as clean")
    void invalidJsonIsRefused() {
        assertThrows(IllegalArgumentException.class, () -> PageCheck.check("{\"containers\": [", null));
        assertThrows(IllegalArgumentException.class, () -> PageCheck.check("{} trailing", null));
        assertEquals(List.of(), PageCheck.check("\"no layout\"", null));
    }

    private static List<String> rules(List<Finding> findings) {
        List<String> out = new ArrayList<>();
        for (Finding f : findings) out.add(f.rule() + "@" + f.tileId());
        return out;
    }

    /** JSON equality where 2 and 2.0 and a long 2 are the same number - the two languages type numbers differently. */
    private static boolean same(JsonNode a, JsonNode b) {
        if (a == null || b == null) return a == b;
        if (a.isNumber() && b.isNumber()) return a.decimalValue().compareTo(b.decimalValue()) == 0;
        if (a.isObject() && b.isObject()) {
            if (a.size() != b.size()) return false;
            for (Iterator<String> it = a.fieldNames(); it.hasNext(); ) {
                String f = it.next();
                if (!same(a.get(f), b.get(f))) return false;
            }
            return true;
        }
        if (a.isArray() && b.isArray()) {
            if (a.size() != b.size()) return false;
            for (int i = 0; i < a.size(); i++) if (!same(a.get(i), b.get(i))) return false;
            return true;
        }
        return a.equals(b);
    }
}
