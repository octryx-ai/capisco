package ai.octryx.capisco.staging;

import ai.octryx.capisco.moduleapi.ModuleConfiguration;
import ai.octryx.capisco.staging.service.StagingImportService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.lang.reflect.Proxy;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * A module's open environment values (ModuleConfiguration.needsAttention) stand in the platform's needs-attention
 * list with the connections, so one page says everything this environment still needs; a module that fails to answer
 * is left out, not the page.
 */
class StagingModuleNeedsAttentionTest {

    private static ModuleConfiguration module(String folder, List<Map<String, Object>> open, boolean fail) {
        return new ModuleConfiguration() {
            @Override public String configurationFolder() { return folder; }
            @Override public Map<String, Map<String, Object>> exportConfiguration() { return Map.of(); }
            @Override public String applyConfiguration(String path, Map<String, Object> content, String actor,
                                                       boolean publish) { return "skipped"; }
            @Override public List<Map<String, Object>> needsAttention() {
                if (fail) throw new IllegalStateException("store not ready");
                return open;
            }
        };
    }

    @Test
    @SuppressWarnings("unchecked")
    void moduleValuesStandWithTheConnections() throws Exception {
        ModuleConfiguration pm = module("inventory", List.of(Map.of("id", "r-1", "name", "processor / profiles",
                "missing", List.of("settings.connection"), "link", "/inventory/servers/s-1")), false);
        ModuleConfiguration broken = module("other", List.of(), true);
        ModuleConfiguration quiet = new ModuleConfiguration() {
            @Override public String configurationFolder() { return "quiet"; }
            @Override public Map<String, Map<String, Object>> exportConfiguration() { return Map.of(); }
            @Override public String applyConfiguration(String p, Map<String, Object> c, String a, boolean x) { return "skipped"; }
        };
        StagingImportService service = new StagingImportService(null, List.of(pm, broken, quiet));
        // No platform tables in this test: every platform query fails and reports nothing.
        Field em = StagingImportService.class.getDeclaredField("entityManager");
        em.setAccessible(true);
        em.set(service, Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{EntityManager.class},
                (p, m, a) -> { throw new IllegalStateException("no database"); }));

        Map<String, Object> open = service.openValues();
        List<Map<String, Object>> connections = (List<Map<String, Object>>) open.get("connections");
        assertEquals(1, connections.size());
        Map<String, Object> entry = connections.get(0);
        assertEquals("modules/inventory", entry.get("kind"), "the module's folder when it names no kind");
        assertEquals("inventory", entry.get("module"));
        assertEquals("processor / profiles", entry.get("name"));
        assertEquals(List.of("settings.connection"), entry.get("missing"));
        assertEquals("/inventory/servers/s-1", entry.get("link"));
        assertEquals(connections, open.get("modules"));
        assertEquals(1, open.get("total"));
    }
}
