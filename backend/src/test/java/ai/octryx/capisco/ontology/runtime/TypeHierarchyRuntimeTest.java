package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.runtime.ObjectViewModel.*;
import ai.octryx.capisco.ontology.runtime.SearchTargets.ConceptFilter;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Search and the object page work on super types: "Asset" finds machines and lines, an abstract "Fleet item" finds
 * vehicles and trailers, a subtype inherits properties, relations, events and actions, all within the tenant.
 */
class TypeHierarchyRuntimeTest {

    private final TenantRowsOnH2 db = new TenantRowsOnH2();
    private VisibleOntology ontology;

    @BeforeEach
    void setUp() {
        PlantOntology.schema(db);
        ontology = PlantOntology.visible();
        db.signInToTenant("A");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    private ObjectSearch search() {
        return new ObjectSearch(null, db.rows());
    }

    private static Map<String, String> typesById(List<SearchHit> hits) {
        return hits.stream().collect(Collectors.toMap(SearchHit::id, h -> h.type().key()));
    }

    @Test
    void searchingTheSuperTypeFindsItsSubtypesAsThemselves() {
        Map<String, String> found = typesById(search().search(ontology, "", "asset"));
        assertEquals(Map.of("1", "machine", "2", "line", "4", "machine", "5", "asset"), found, "asset 3 belongs to tenant B");
        Map<String, String> fleet = typesById(search().search(ontology, "", "fleet_item"));
        assertEquals(Map.of("10", "vehicle", "20", "trailer"), fleet);
        assertEquals(List.of("10"), search().search(ontology, "van", "fleet_item").stream().map(SearchHit::id).toList());
    }

    @Test
    void aSubtypeTitledByItsKeyIsSearchedThroughItsAncestorsTitle() {
        List<SearchHit> machines = search().search(ontology, "press", "machine");
        assertEquals(List.of("1:Press 1"), machines.stream().map(h -> h.id() + ":" + h.title()).toList());
    }

    @Test
    void theObjectPageOfASuperTypeShowsTheMostSpecificTypeWithEverythingItInherits() {
        ObjectView press = new ObjectViews(null, db.rows()).view(ontology, "asset", "1");
        assertEquals("machine", press.type().key());
        assertEquals(List.of("machine", "asset"), press.lineage().stream().map(TypeInfo::key).toList());
        assertEquals("Press 1", press.title(), "the subtype is named by its ancestor's title");
        assertEquals(List.of("power_kw", "name", "asset_class", "status"),
                press.properties().stream().map(PropertyValue::column).toList());
        RelatedObjects maintenance = press.relations().get(0);
        assertEquals("Maintenance orders", maintenance.name());
        assertEquals(List.of("100:Replace seal"), maintenance.items().stream().map(i -> i.id() + ":" + i.title()).toList());
        assertEquals(1, maintenance.total(), "order 101 belongs to tenant B");
        assertEquals(List.of("started"), press.timeline().stream().map(e -> String.valueOf(e.title())).toList());
        assertEquals(List.of("inspect"), press.actions().stream().map(ActionInfo::key).toList());
        assertEquals(List.of("Equipment", "Production"), press.concepts().get(0).path().stream().map(ConceptStep::label).toList());

        ObjectView trailer = new ObjectViews(null, db.rows()).view(ontology, "fleet_item", "20");
        assertEquals("trailer", trailer.type().key());
        assertEquals("Trailer 1", trailer.title());
        assertThrows(ObjectNotFoundException.class, () -> new ObjectViews(null, db.rows()).view(ontology, "asset", "3"));

        ObjectView order = new ObjectViews(null, db.rows()).view(ontology, "maintenance", "100");
        assertEquals(List.of("title"), order.properties().stream().map(PropertyValue::column).toList(),
                "the asset key is shown as the related asset, by its title");
        assertEquals(List.of("Press 1"), order.relations().get(0).items().stream().map(ObjectRef::title).toList());
    }

    @Test
    void aConceptFilterCoversNarrowerConceptsAndSynonyms() {
        List<ConceptFilter> production = List.of(new ConceptFilter("asset_class", "production"));
        assertEquals(List.of("1", "2"), search().search(ontology, "", "asset", production).stream().map(SearchHit::id).sorted().toList());
        List<ConceptFilter> equipment = List.of(new ConceptFilter("asset_class", "equipment"));
        assertEquals(List.of("1", "2", "4"), search().search(ontology, "", "asset", equipment).stream().map(SearchHit::id).sorted().toList());
        db.signInAsAdministrator();
        assertEquals(List.of("1", "2", "3"), search().search(ontology, "", "asset", production).stream().map(SearchHit::id).sorted().toList(),
                "asset 3 says \"Prod\", a synonym of Production");
    }

    @Test
    void facetCountsRollUpAndRespectTheTenant() {
        Facet tenantA = new ObjectFacets(null, db.rows()).facets(ontology, "", "asset", List.of(), false).get(0);
        assertEquals(Map.of("equipment", 3L, "production", 2L), totals(tenantA));
        assertEquals(1, tenantA.unmapped(), "\"unknown\" names no concept");
        assertTrue(db.executed.stream().filter(sql -> sql.contains("GROUP BY")).allMatch(sql -> sql.contains("IN ('A')")), db.executed.toString());

        db.signInAsAdministrator();
        Facet all = new ObjectFacets(null, db.rows()).facets(ontology, "", "asset", List.of(), false).get(0);
        assertEquals(Map.of("equipment", 4L, "production", 3L), totals(all));

        db.signInToTenant("A");
        Facet everything = new ObjectFacets(null, db.rows()).facets(ontology, "", null, List.of(), false).get(0);
        assertEquals(2L, totals(everything).get("transport"), "vehicles and trailers count through the abstract fleet item");
    }

    @Test
    void aSubtypeSearchedThroughItsAncestorsTitleHasFacetsOfItsOwnObjects() {
        Facet machines = new ObjectFacets(null, db.rows()).facets(ontology, "", "machine", List.of(), false).get(0);
        assertEquals(Map.of("equipment", 2L, "production", 1L), totals(machines), "machines 1 and 4; line 2 is no machine");
        assertEquals(0, machines.unmapped(), "asset 5 is no machine");
        Facet press = new ObjectFacets(null, db.rows()).facets(ontology, "press", "machine", List.of(), false).get(0);
        assertEquals(Map.of("equipment", 1L, "production", 1L), totals(press), "machine 3 is a press of tenant B");
    }

    private static Map<String, Long> totals(Facet facet) {
        return facet.nodes().stream().collect(Collectors.toMap(FacetNode::code, FacetNode::total));
    }
}
