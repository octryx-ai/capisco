package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import ai.octryx.capisco.workspace.ownership.WorkspaceRuleViolation;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** A workspace owner imports only their workspace's own objects, and nothing that names another workspace's. */
class WorkspaceOwnerImportTest {

    private static final String PAGE = "11111111-1111-1111-1111-111111111111";
    private static final String STRAY_PAGE = "22222222-2222-2222-2222-222222222222";

    private OwnershipTestDb db;
    private WorkspaceOwnerImport ownerImport;
    private long shop;
    private long plant;

    @BeforeEach
    void setUp() {
        db = new OwnershipTestDb();
        ownerImport = new WorkspaceOwnerImport(db.jdbc, db.references);
        shop = db.workspace("shop");
        plant = db.workspace("plant");
        db.application("Plant board", plant);
        long shopSource = db.datasource("Shop DB");
        db.ownership.assign(OwnedKind.DATA_SOURCE, String.valueOf(shopSource), shop, "admin");
        db.datasource("Plant DB");
    }

    @Test
    @DisplayName("Platform settings, Global objects (also the Global ontology) and entries of foreign applications are left out")
    void onlyTheWorkspacesOwnObjectsTravel() {
        Map<String, String> bundle = new TreeMap<>(Map.of(
                "manifest.json", "{}",
                "workspaces/shop.json", "{\"key\":\"shop\",\"applications\":[\"Shop board\"]}",
                "workspaces/plant.json", "{\"key\":\"plant\"}",
                "roles/ADMIN.json", "{\"name\":\"ADMIN\"}",
                "datasources/Plant_DB.json", "{\"name\":\"Plant DB\"}",
                "applications/Shop_board.json", "{\"name\":\"Shop board\"}",
                "pages/" + PAGE + ".json", "{\"applicationName\":\"Shop board\",\"uuid\":\"" + PAGE + "\"}",
                "pages/" + STRAY_PAGE + ".json", "{\"applicationName\":\"Other\",\"uuid\":\"" + STRAY_PAGE + "\"}",
                "pages/layout/" + STRAY_PAGE + ".json", "{\"layout\":\"{}\"}",
                "datasets/Orders.json", "{\"name\":\"Orders\",\"ownerWorkspace\":\"shop\"}"));
        bundle.put("datasets/Shared.json", "{\"name\":\"Shared\",\"ownerWorkspace\":null}");
        bundle.put("ontology/shop.json", "{\"workspace\":\"shop\",\"ownerWorkspace\":\"shop\",\"model\":{}}");
        bundle.put("ontology/_global.json", "{\"workspace\":\"_global\",\"ownerWorkspace\":null,\"model\":{}}");
        List<String> notes = new ArrayList<>();

        Map<String, String> kept = ownerImport.restrict(bundle, "shop", notes);

        assertEquals(Set.of("manifest.json", "workspaces/shop.json", "applications/Shop_board.json",
                "pages/" + PAGE + ".json", "datasets/Orders.json", "ontology/shop.json"), kept.keySet());
        assertTrue(notes.stream().anyMatch(n -> n.contains("roles")), String.valueOf(notes));
        assertTrue(notes.stream().anyMatch(n -> n.contains("Global datasets")), String.valueOf(notes));
        assertTrue(notes.stream().anyMatch(n -> n.contains("the Global ontology")), String.valueOf(notes));
    }

    @Test
    @DisplayName("An application of another workspace in the file refuses the owner's import")
    void foreignApplicationIsRefused() {
        Map<String, String> bundle = Map.of("applications/Plant_board.json", "{\"name\":\"Plant board\"}");

        WorkspaceRuleViolation refused = assertThrows(WorkspaceRuleViolation.class,
                () -> ownerImport.restrict(bundle, "shop", new ArrayList<>()));
        assertEquals("foreignApplication", refused.code());
        assertTrue(refused.getMessage().contains("PLANT"), refused.getMessage());
    }

    @Test
    @DisplayName("Imported objects may name only the workspace's objects and Global ones assigned to it")
    void foreignReferencesAreRefusedBeforeAnythingIsWritten() {
        long foreignFlow = db.workflow("Close case", plant, "[]");
        String foreignUuid = db.jdbc.queryForObject("SELECT uuid FROM workflows WHERE id = ?", String.class, foreignFlow);

        assertThrows(WorkspaceRuleViolation.class, () -> ownerImport.requireAllowedReferences(plan(Map.of(
                "datasets/Orders.json", "{\"name\":\"Orders\",\"datasourceName\":\"Plant DB\"}"))),
                "an unassigned Global data source by name");
        assertThrows(WorkspaceRuleViolation.class, () -> ownerImport.requireAllowedReferences(plan(Map.of(
                "pages/layout/" + PAGE + ".json", "{\"layout\":\"{\\\"workflowId\\\":\\\"" + foreignUuid + "\\\"}\"}"))),
                "another workspace's workflow by uuid");
        assertDoesNotThrow(() -> ownerImport.requireAllowedReferences(plan(Map.of(
                "datasets/Orders.json", "{\"name\":\"Orders\",\"datasourceName\":\"Shop DB\"}",
                "pages/layout/" + PAGE + ".json", "{\"layout\":\"{\\\"dataset\\\":\\\"Orders\\\"}\"}"))));
    }

    private WorkspaceImportPlan plan(Map<String, String> files) {
        return new WorkspaceImportPlan(shop, "shop", false, files, null, List.of(), List.of());
    }
}
