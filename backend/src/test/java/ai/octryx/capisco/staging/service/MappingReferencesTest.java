package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class MappingReferencesTest {

    @Test
    void sharedThemeAndNestedFormatsTravelWithoutEnvironmentIds() throws Exception {
        String tokens = MAPPER.writeValueAsString(Map.of("formatProfiles", Map.of("action",
                Map.of("mappingListId", "44", "referencePresentation", "compact")), "detailTableStyle",
                Map.of("fontSize", "14px")));
        String themeFile = MAPPER.writeValueAsString(Map.of("name", "Analyst", "tokens", tokens));
        String stable = LayoutReferences.mappingToUuids(themeFile, Map.of(44L, U44));
        assertTrue(IdLeakCheck.find(Map.of("themes/Analyst.json", stable)).isEmpty());
        assertTrue(LayoutReferences.mappingToIds(stable, Map.of(U44, 901L)).contains("901"));
        String page = "{\"settings\":{\"themeId\":\"7\"},\"singlePointMappingListId\":\"44\"}";
        String exported = LayoutReferences.idsToStable(LayoutReferences.mappingToUuids(page, Map.of(44L, U44)),
                "themeId", Map.of(7L, "theme:Analyst"));
        assertTrue(IdLeakCheck.find(Map.of("pages/layout/analyst.json", exported)).isEmpty());
        assertEquals("{\"settings\":{\"themeId\":\"29\"},\"singlePointMappingListId\":\"901\"}",
                LayoutReferences.stableToIds(LayoutReferences.mappingToIds(exported, Map.of(U44, 901L)),
                        "themeId", Map.of("theme:Analyst", 29L), false));
        assertEquals(Set.of("theme:Analyst"), LayoutReferences.brokenKey(exported,"themeId",Map.of(),Set.of()));
    }

    private static final String U44 = "00000000-0000-4000-8000-000000000003";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    /** A layout as stored: columnConfigs is a JSON string inside the layout. */
    private static String layout(String listId) throws Exception {
        String columns = MAPPER.writeValueAsString(java.util.List.of(
                Map.of("field", "salutation", "mappingListId", listId)));
        return MAPPER.writeValueAsString(Map.of("containers", java.util.List.of(
                Map.of("components", java.util.List.of(
                        Map.of("properties", Map.of("columnConfigs", columns, "mappingListId", listId)))))));
    }

    @Test
    @DisplayName("Out as uuid, in as the local id - at every nesting level")
    void roundTrip() throws Exception {
        String local = layout("44");
        String exported = LayoutReferences.mappingToUuids(local, Map.of(44L, U44));
        assertFalse(exported.contains("\"44\""), exported);
        assertEquals(2, exported.split(U44, -1).length - 1, "plain and nested reference both translated");
        // the nested string still parses
        String nested = MAPPER.readTree(MAPPER.readTree(exported).at("/containers/0/components/0/properties/columnConfigs").asText())
                .get(0).get("mappingListId").asText();
        assertEquals(U44, nested);

        String imported = LayoutReferences.mappingToIds(exported, Map.of(U44, 7L));
        assertEquals(layout("7"), imported);
    }

    @Test
    @DisplayName("Twice escaped, as in the repository file")
    void doubleEscaped() throws Exception {
        String file = MAPPER.writeValueAsString(Map.of("layout", layout("44")));
        String out = LayoutReferences.mappingToUuids(file, Map.of(44L, U44));
        assertTrue(out.contains(U44));
        assertEquals(U44, MAPPER.readTree(MAPPER.readTree(MAPPER.readTree(out).get("layout").asText())
                .at("/containers/0/components/0/properties/columnConfigs").asText()).get(0).get("mappingListId").asText());
    }

    @Test
    @DisplayName("Unknown ids and uuids stay as they are, and are reported")
    void unknown() throws Exception {
        String local = layout("2");
        assertEquals(local, LayoutReferences.mappingToUuids(local, Map.of(44L, U44)));
        assertEquals(Set.of("2"), LayoutReferences.brokenMappings(local, Map.of(U44, 44L), Set.of(44L)));
        String foreign = layout("aaaaaaaa-0000-0000-0000-000000000000");
        assertEquals(foreign, LayoutReferences.mappingToIds(foreign, Map.of(U44, 44L)));
        assertEquals(Set.of("aaaaaaaa-0000-0000-0000-000000000000"),
                LayoutReferences.brokenMappings(foreign, Map.of(U44, 44L), Set.of(44L)));
        assertTrue(LayoutReferences.brokenMappings(layout("44"), Map.of(U44, 44L), Set.of(44L)).isEmpty());
    }

    @Test
    @DisplayName("An older export with numbers is not reinterpreted on import")
    void legacyNumbersStay() throws Exception {
        String old = layout("44");
        assertEquals(old, LayoutReferences.mappingToIds(old, Map.of(U44, 7L)));
    }

    private static final String COUNTRY = "00000000-0000-4000-8000-000000000011";
    private static final String CURRENCY = "00000000-0000-4000-8000-000000000012";

    /** The actual Builder shape: fields is JSON text, not a nested JSON array. */
    private static String recordLayout(String country, String currency, String legacy) throws Exception {
        String fields = MAPPER.writeValueAsString(java.util.List.of(
                Map.of("field", "action", "mappingListId", legacy),
                Map.of("field", "amount", "suffixField", "currency", "suffixMappingListId", currency)));
        return MAPPER.writeValueAsString(Map.of("containers", java.util.List.of(
                Map.of("components", java.util.List.of(
                        Map.of("type", "countrycontext", "properties", Map.of("referenceListId", country)),
                        Map.of("type", "recordsummary", "properties", Map.of("fields", fields,
                                "mappingListId", legacy, "limit", 74)))))));
    }

    @Test
    @DisplayName("country, currency suffix and legacy mapping references travel to different target IDs")
    void recordReferencesRoundTrip() throws Exception {
        String local = recordLayout("74", "23", "44");
        String exported = LayoutReferences.mappingToUuids(local, Map.of(74L, COUNTRY, 23L, CURRENCY, 44L, U44));
        assertTrue(IdLeakCheck.find(Map.of("pages/layout/record.json", exported)).isEmpty(), exported);
        assertTrue(LayoutReferences.brokenMappings(exported,
                Map.of(COUNTRY, 901L, CURRENCY, 902L, U44, 903L), Set.of(901L, 902L, 903L)).isEmpty());
        String target = LayoutReferences.mappingToIds(exported, Map.of(COUNTRY, 901L, CURRENCY, 902L, U44, 903L));
        assertEquals(recordLayout("901", "902", "903"), target);
        var components = MAPPER.readTree(target).at("/containers/0/components");
        assertEquals("901", components.get(0).at("/properties/referenceListId").asText());
        var fields = MAPPER.readTree(components.get(1).at("/properties/fields").asText());
        assertEquals("902", fields.get(1).get("suffixMappingListId").asText());
        assertEquals(74, components.get(1).at("/properties/limit").asInt(), "business numbers do not remap");
    }

    @Test
    @DisplayName("a cross-environment layout copy preserves escaped fields JSON and shared list identity")
    void recordReferencesInsideRepositoryEnvelope() throws Exception {
        String source = MAPPER.writeValueAsString(Map.of("layout", recordLayout("74", "23", "44")));
        String exported = LayoutReferences.mappingToUuids(source, Map.of(74L, COUNTRY, 23L, CURRENCY, 44L, U44));
        String imported = LayoutReferences.mappingToIds(exported, Map.of(COUNTRY, 174L, CURRENCY, 123L, U44, 144L));
        assertEquals(recordLayout("174", "123", "144"), MAPPER.readTree(imported).get("layout").asText());
        // A same-environment copy does not invent different list IDs.
        assertEquals(source, LayoutReferences.mappingToIds(exported,
                Map.of(COUNTRY, 74L, CURRENCY, 23L, U44, 44L)));
    }

    @Test
    @DisplayName("dependency scan reports missing new references without choosing another list")
    void recordReferenceDependencies() throws Exception {
        String local = recordLayout("74", "23", "44");
        assertEquals(Set.of("74", "23"), LayoutReferences.brokenMappings(local, Map.of(U44, 44L), Set.of(44L)));
        String exported = LayoutReferences.mappingToUuids(local, Map.of(74L, COUNTRY, 23L, CURRENCY, 44L, U44));
        assertEquals(Set.of(COUNTRY, CURRENCY), LayoutReferences.brokenMappings(exported, Map.of(U44, 44L), Set.of(44L)));
        assertEquals(exported, LayoutReferences.mappingToIds(exported, Map.of()));
    }

    @Test
    @DisplayName("new keys accept numeric literals and preserve old numeric exports on import")
    void numericRecordReferencesAndLegacy() throws Exception {
        String local = "{\"referenceListId\":74,\"suffixMappingListId\":23,\"mappingListId\":44,"
                + "\"unrelatedMappingListId\":74}";
        String exported = LayoutReferences.mappingToUuids(local, Map.of(74L, COUNTRY, 23L, CURRENCY, 44L, U44));
        assertEquals("{\"referenceListId\":\"" + COUNTRY + "\",\"suffixMappingListId\":\"" + CURRENCY
                + "\",\"mappingListId\":\"" + U44 + "\",\"unrelatedMappingListId\":74}", exported);
        assertEquals(local, LayoutReferences.mappingToIds(local, Map.of(COUNTRY, 901L, CURRENCY, 902L, U44, 903L)));
    }
}
