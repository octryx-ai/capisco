package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.appbuilder.icons.IconAsset;
import ai.octryx.capisco.appbuilder.icons.IconAssetRepository;
import ai.octryx.capisco.appbuilder.icons.IconFiles;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;

import static ai.octryx.capisco.staging.service.ExportKinds.MAPPER;
import static org.junit.jupiter.api.Assertions.*;

/** Uploaded icons travel with an export, are checked again on import, and join a scoped export when a page names them. */
class StagingIconsTest {

    private static final String SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path d=\"M2 2h20\"/></svg>";

    /** An icon repository over a map (findByIconKey, findAllByOrderByIconKeyAsc, save). */
    private static IconAssetRepository repository(Map<String, IconAsset> store) {
        return (IconAssetRepository) Proxy.newProxyInstance(IconAssetRepository.class.getClassLoader(),
                new Class<?>[]{IconAssetRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "findByIconKey" -> Optional.ofNullable(store.get((String) args[0]));
                    case "findAllByOrderByIconKeyAsc" -> new ArrayList<>(new TreeMap<>(store).values());
                    case "save" -> {
                        IconAsset icon = (IconAsset) args[0];
                        if (icon.getId() == null) icon.setId((long) store.size() + 1);
                        store.put(icon.getIconKey(), icon);
                        yield icon;
                    }
                    case "hashCode" -> System.identityHashCode(proxy);
                    case "equals" -> proxy == args[0];
                    default -> throw new UnsupportedOperationException(method.getName());
                });
    }

    private static IconAsset icon(String key, String svg) {
        IconAsset icon = new IconAsset();
        icon.setId(1L);
        icon.setIconKey(key);
        icon.setLabel("Kiln");
        icon.setContentType("image/svg+xml");
        icon.setBytes(svg.getBytes(StandardCharsets.UTF_8));
        icon.setSizeBytes(svg.length());
        icon.setSha256(IconFiles.sha256(svg.getBytes(StandardCharsets.UTF_8)));
        icon.setUpdatedAt(Instant.EPOCH);
        return icon;
    }

    @Test
    @DisplayName("An export carries every uploaded icon; importing it elsewhere creates it, a second time changes nothing")
    void roundTrip() throws Exception {
        Map<String, IconAsset> source = new TreeMap<>(Map.of("kiln", icon("kiln", SVG)));
        Map<String, String> files = new TreeMap<>();
        Set<String> failed = new HashSet<>();
        new StagingIcons(repository(source)).collect(files, failed);
        assertTrue(failed.isEmpty());
        JsonNode file = MAPPER.readTree(files.get("icons/kiln.json"));
        assertEquals("kiln", file.path("key").asText());
        assertEquals(SVG, new String(Base64.getDecoder().decode(file.path("data").asText()), StandardCharsets.UTF_8));

        Map<String, IconAsset> target = new TreeMap<>();
        StagingIcons importer = new StagingIcons(repository(target));
        assertEquals("new", importer.compare(file).verdict());
        List<String> hints = new ArrayList<>();
        assertEquals("created", importer.apply(file, hints));
        assertEquals("Kiln", target.get("kiln").getLabel());
        assertEquals("unchanged", importer.apply(file, hints));
        assertEquals("unchanged", importer.compare(file).verdict());
        assertTrue(hints.isEmpty());
    }

    @Test
    @DisplayName("An imported SVG is cleaned like an upload: a script inside never reaches the library")
    void importedSvgIsCleaned() throws Exception {
        String hostile = "<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script><path d=\"M2 2h20\" onload=\"alert(2)\"/></svg>";
        JsonNode file = MAPPER.readTree(MAPPER.writeValueAsString(Map.of("key", "kiln", "label", "Kiln",
                "data", Base64.getEncoder().encodeToString(hostile.getBytes(StandardCharsets.UTF_8)))));
        Map<String, IconAsset> target = new TreeMap<>();
        new StagingIcons(repository(target)).apply(file, new ArrayList<>());
        String stored = new String(target.get("kiln").getBytes(), StandardCharsets.UTF_8).toLowerCase();
        assertFalse(stored.contains("<script"), stored);
        assertFalse(stored.contains("onload"), stored);
    }

    @Test
    @DisplayName("A file that is no picture or has a bad key is skipped with a hint")
    void rejectsBadFiles() throws Exception {
        Map<String, IconAsset> target = new TreeMap<>();
        StagingIcons importer = new StagingIcons(repository(target));
        List<String> hints = new ArrayList<>();
        JsonNode text = MAPPER.readTree("{\"key\":\"note\",\"data\":\"" + Base64.getEncoder().encodeToString("hello".getBytes()) + "\"}");
        JsonNode badKey = MAPPER.readTree("{\"key\":\"../x\",\"data\":\"" + Base64.getEncoder().encodeToString(SVG.getBytes()) + "\"}");
        assertEquals("skipped", importer.apply(text, hints));
        assertEquals("skipped", importer.apply(badKey, hints));
        assertEquals(2, hints.size());
        assertTrue(target.isEmpty());
    }

    @Test
    @DisplayName("A workspace export brings the uploaded icons its pages name, not the others")
    void scopedExportBringsNamedIcons() throws Exception {
        String page = "11111111-1111-1111-1111-111111111111";
        String layout = MAPPER.writeValueAsString(Map.of("containers", List.of(Map.of("components", List.of(
                Map.of("properties", Map.of("typeIcons", "{\"Site\":\"kiln\"}")))))));
        Map<String, String> files = new TreeMap<>();
        files.put("applications/Plant.json", MAPPER.writeValueAsString(Map.of("name", "Plant", "slug", "plant")));
        files.put("pages/" + page + ".json", MAPPER.writeValueAsString(Map.of("uuid", page, "name", "Overview", "applicationName", "Plant")));
        files.put("pages/layout/" + page + ".json", MAPPER.writeValueAsString(Map.of("pageUuid", page, "layout", layout)));
        files.put("workspaces/ops.json", MAPPER.writeValueAsString(Map.of("key", "ops", "name", "Ops", "applications", List.of("Plant"))));
        files.put("icons/kiln.json", MAPPER.writeValueAsString(Map.of("key", "kiln", "data", "")));
        files.put("icons/press.json", MAPPER.writeValueAsString(Map.of("key", "press", "data", "")));
        files.put("manifest.json", "{}");

        Map<String, String> scoped = StagingScope.select(files, new StagingScope.Request(Set.of(), "ops"));

        assertTrue(scoped.containsKey("icons/kiln.json"));
        assertFalse(scoped.containsKey("icons/press.json"));
    }
}
