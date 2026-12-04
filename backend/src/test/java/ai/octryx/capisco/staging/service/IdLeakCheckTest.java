package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class IdLeakCheckTest {

    private static final ObjectMapper M = new ObjectMapper();

    @Test
    @DisplayName("Numbers under id keys are found, also inside JSON strings, at any depth")
    void findsLeaks() throws Exception {
        String inner = M.writeValueAsString(Map.of("linkColumns", Map.of("ts", Map.of("pageId", 53)),
                "actionButtons", List.of(Map.of("requestDialogId", 10, "workflow", "Get Order ID")),
                "queries", List.of(Map.of("datasetId", "9", "name", "kpi")),
                "dataset", "8"));
        String layout = M.writeValueAsString(Map.of("pageUuid", "u", "layout", M.writeValueAsString(Map.of("x", inner))));
        var leaks = IdLeakCheck.find(Map.of("pages/layout/u.json", layout));
        assertEquals(4, leaks.size(), leaks.toString());
        assertTrue(leaks.toString().contains("pageId=53"));
        assertTrue(leaks.toString().contains("requestDialogId=10"));
        assertTrue(leaks.toString().contains("datasetId=9"));
        assertTrue(leaks.toString().contains("dataset=8"));
    }

    @Test
    @DisplayName("Stable references, business numbers and the manifest pass")
    void passes() throws Exception {
        String tenant = M.writeValueAsString(Map.of("name", "Acme", "externalKey", "55",
                "properties", Map.of("partner_id", "1055"),
                "aliases", java.util.List.of(Map.of("aliasKey", "ACME_X", "properties", Map.of("partner_id", 2055)))));
        String layout = M.writeValueAsString(Map.of("layout", M.writeValueAsString(Map.of(
                "id", "ta-grid", "pageId", "00000000-0000-4000-8000-000000000001", "mappingListId",
                "00000000-0000-4000-8000-000000000003", "dataset", "demo_orders", "pageSize", 30))));
        assertTrue(IdLeakCheck.find(Map.of(
                "tenants/Acme.json", tenant,
                "pages/layout/a.json", layout,
                "manifest.json", "{\"datasetId\": 9}")).isEmpty());
    }

    @Test
    @DisplayName("A property key ending in _id is a business value only inside a tenant's property values")
    void propertyValuesOnlyInTenants() throws Exception {
        String elsewhere = M.writeValueAsString(Map.of("properties", Map.of("partner_id", "1055")));
        String tenantTopLevel = M.writeValueAsString(Map.of("name", "Acme", "parent_id", 4));
        var leaks = IdLeakCheck.find(Map.of("lists/a.json", elsewhere, "tenants/Acme.json", tenantTopLevel));
        assertEquals(2, leaks.size(), leaks.toString());
    }

    @Test
    @DisplayName("A menu path, start path or layout navigation that routes to a page by local id is a leak")
    void flagsPageRoutesById() throws Exception {
        String menu = M.writeValueAsString(Map.of("uuid", "m1", "type", "item", "path", "/appbuilder/91/view?tenant_id=7"));
        String edit = M.writeValueAsString(Map.of("uuid", "m2", "type", "item", "path", "/appbuilder/12/edit"));
        String app = M.writeValueAsString(Map.of("name", "A", "start_path", "/appbuilder/204/view"));
        String layout = M.writeValueAsString(Map.of("layout", M.writeValueAsString(Map.of("primaryNavigation",
                M.writeValueAsString(List.of(Map.of("path", "/appbuilder/42/view", "label", "Reports")))))));
        var leaks = IdLeakCheck.find(Map.of("menu/m1.json", menu, "menu/m2.json", edit,
                "applications/A.json", app, "pages/layout/p.json", layout));
        assertEquals(4, leaks.size(), leaks.toString());
        assertTrue(leaks.toString().contains("menu/m1.json: path=/appbuilder/91/view?tenant_id=7"), leaks.toString());
        assertTrue(leaks.toString().contains("menu/m2.json: path=/appbuilder/12/edit"), leaks.toString());
        assertTrue(leaks.toString().contains("applications/A.json: start_path=/appbuilder/204/view"), leaks.toString());
        assertTrue(leaks.toString().contains("pages/layout/p.json: path=/appbuilder/42/view"), leaks.toString());
    }

    @Test
    @DisplayName("Routes by page uuid, fixed App Builder routes and tenant_id in a layout pass; tenant_id of a row does not")
    void passesStableRoutesAndLayoutTenant() throws Exception {
        String menu = M.writeValueAsString(Map.of("uuid", "m1", "path",
                "/appbuilder/00000000-0000-4000-8000-000000000001/view?tenant_id=7"));
        String fixed = M.writeValueAsString(Map.of("uuid", "m2", "path", "/appbuilder/query-library"));
        String layout = M.writeValueAsString(Map.of("layout", M.writeValueAsString(Map.of(
                "setParams", M.writeValueAsString(Map.of("tenant_id", "7"))))));
        assertTrue(IdLeakCheck.find(Map.of("menu/m1.json", menu, "menu/m2.json", fixed,
                "pages/layout/p.json", layout)).isEmpty());
        // The same key on a row elsewhere is that database's tenant row.
        String calendar = M.writeValueAsString(Map.of("uuid", "c", "tenant_id", 7));
        assertEquals(1, IdLeakCheck.find(Map.of("calendars/c.json", calendar)).size());
    }
}
