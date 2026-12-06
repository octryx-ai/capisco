package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.ontology.OntologyFixtures;
import ai.octryx.capisco.ontology.OntologyJson;
import ai.octryx.capisco.ontology.OntologyScope;
import ai.octryx.capisco.ontology.OntologyTestDb;
import ai.octryx.capisco.ontology.OntologyVersion;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import static org.junit.jupiter.api.Assertions.*;

/**
 * A workspace's published ontology, taxonomies and is-a links included, travels by workspace key with datasets by
 * name and arrives as a new published version; a workspace import puts it into the target workspace.
 */
class StagingOntologyTest {

    private OntologyTestDb source;

    @BeforeEach
    void setUp() {
        source = new OntologyTestDb();
        source.db.workspace("ops");
        OwnershipTestDb.signIn("root", "ADMIN");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    /** The shop with a category taxonomy bound to products and an abstract "Item" over products and tags. */
    static OntologyModel classifiedShop() {
        OntologyModel shop = OntologyFixtures.shop();
        Provenance manual = Provenance.manual("root", "t0");
        Taxonomy categories = new Taxonomy("category", "Categories", null, List.of(
                new Concept("1", "Home", List.of(), null, null),
                new Concept("2", "Lamps", List.of("Lighting"), null, "1")), null, SuggestionStatus.ACCEPTED, manual);
        List<ObjectType> types = shop.objectTypes().stream().map(t -> !t.key().equals("product") ? t
                : t.withProperties(List.of(new ObjectProperty("title", "Title", PropertyKind.TEXT, true, null, "category")))).toList();
        List<ObjectType> all = new ArrayList<>(types);
        all.add(new ObjectType("item", "Item", "Items", "box", null, null, null, "id", "id", null, List.of(),
                SuggestionStatus.ACCEPTED, manual, true, List.of()));
        return new OntologyModel(all, shop.relations(), shop.timeEvents(), List.of(categories),
                List.of(new Specialization("product_is_item", "product", "item", SuggestionStatus.ACCEPTED, manual)));
    }

    private Map<String, String> exported() {
        var versions = source.service();
        versions.saveDraft(source.scope("ops"), classifiedShop());
        versions.publish(source.scope("ops"));
        Map<String, String> files = new TreeMap<>();
        new StagingOntology(source.versions.repository(), source.owners, source.datasets, source.db.jdbc).collect(files, new HashSet<>());
        return files;
    }

    @Test
    void exportAndImportCarryTaxonomiesAndTheTypeHierarchy() throws Exception {
        String file = exported().get("ontology/ops.json");
        assertNotNull(file);
        assertTrue(file.contains("\"datasetKey\" : \"customers\""), file);
        assertTrue(file.contains("\"ownerWorkspace\" : \"ops\""), "a workspace export picks the file up by its owner");
        assertFalse(file.matches("(?s).*\"(id|datasetId|ontologyId)\" : \\d+.*"), "no database ids travel");

        OntologyTestDb target = new OntologyTestDb();
        target.db.workspace("ops");
        target.datasetsByWorkspace.get(null).remove("tags");
        StagingOntology importer = new StagingOntology(target.versions.repository(), target.owners, target.datasets, target.db.jdbc);
        List<String> hints = new ArrayList<>();
        assertEquals("new", importer.compare(ExportKinds.MAPPER.readTree(file)).verdict());
        assertEquals("created", importer.apply(ExportKinds.MAPPER.readTree(file), hints, null));
        OntologyVersion saved = target.versions.rows.get(0);
        assertEquals(OntologyVersion.State.PUBLISHED, saved.getState());
        assertEquals(target.scope("ops").ontologyId(), saved.getOntologyId());
        OntologyModel arrived = OntologyJson.read(saved.getModel());
        assertEquals(classifiedShop(), arrived);
        assertEquals(List.of("Lighting"), arrived.taxonomy("category").orElseThrow().concept("2").orElseThrow().altLabels());
        assertEquals("item", arrived.specializations().get(0).superType());
        assertEquals(List.of("ontology/ops.json: dataset 'tags' is not available in OPS"), hints);
        assertEquals("unchanged", importer.apply(ExportKinds.MAPPER.readTree(file), new ArrayList<>(), null));
        assertEquals("unchanged", importer.compare(ExportKinds.MAPPER.readTree(file)).verdict());
    }

    @Test
    void aWorkspaceImportPutsTheOntologyIntoTheTargetWorkspace() throws Exception {
        String file = exported().get("ontology/ops.json");
        OntologyTestDb target = new OntologyTestDb();
        long sales = target.db.workspace("sales");
        StagingOntology importer = new StagingOntology(target.versions.repository(), target.owners, target.datasets, target.db.jdbc);
        assertEquals("created", importer.apply(ExportKinds.MAPPER.readTree(file), new ArrayList<>(), sales));
        assertEquals(target.scope("sales").ontologyId(), target.versions.rows.get(0).getOntologyId());

        List<String> hints = new ArrayList<>();
        assertEquals("skipped", importer.apply(ExportKinds.MAPPER.readTree(file), hints, null), "no workspace 'ops' here");
        assertEquals(List.of("ontology/ops.json: workspace 'ops' is not here"), hints);
    }

    @Test
    void theGlobalOntologyTravelsUnderItsOwnName() {
        var versions = source.service();
        versions.saveDraft(source.scope(OntologyScope.GLOBAL_KEY), OntologyFixtures.shop());
        versions.publish(source.scope(OntologyScope.GLOBAL_KEY));
        Map<String, String> files = new TreeMap<>();
        new StagingOntology(source.versions.repository(), source.owners, source.datasets, source.db.jdbc).collect(files, new HashSet<>());
        assertTrue(files.containsKey("ontology/_global.json"), files.keySet().toString());
    }

    @Test
    void aScopedWorkspaceExportFollowsTheDatasetsTheOntologyNames() {
        Map<String, String> files = new TreeMap<>(exported());
        files.put("workspaces/ops.json", "{\"key\":\"ops\",\"name\":\"Ops\",\"applications\":[]}");
        files.put("datasets/customers.json", "{\"name\":\"customers\",\"ownerWorkspace\":null}");
        files.put("datasets/elsewhere.json", "{\"name\":\"elsewhere\",\"ownerWorkspace\":null}");
        Map<String, String> scoped = StagingScope.select(files, new StagingScope.Request(java.util.Set.of(), "ops"));
        assertTrue(scoped.containsKey("ontology/ops.json"));
        assertTrue(scoped.containsKey("datasets/customers.json"), scoped.keySet().toString());
        assertFalse(scoped.containsKey("datasets/elsewhere.json"));
    }

    @Test
    void theOntologyFolderIsKnownAndImportedAfterDatasetsAndWorkspaces() {
        assertTrue(ExportKinds.FURTHER_KINDS.contains("ontology"));
        assertTrue(ImportKinds.rank("ontology/ops.json") > ImportKinds.rank("datasets/x.json"));
        assertTrue(ImportKinds.rank("ontology/ops.json") > ImportKinds.rank("workspaces/ops.json"));
    }
}
