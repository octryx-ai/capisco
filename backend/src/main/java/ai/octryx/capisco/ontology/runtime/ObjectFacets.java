package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.Concept;
import ai.octryx.capisco.ontology.model.ObjectType;
import ai.octryx.capisco.ontology.model.Taxonomy;
import ai.octryx.capisco.ontology.runtime.ObjectViewModel.Facet;
import ai.octryx.capisco.ontology.runtime.ObjectViewModel.FacetNode;
import ai.octryx.capisco.ontology.runtime.SearchTargets.ConceptFilter;
import ai.octryx.capisco.ontology.runtime.SearchTargets.Target;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.*;

/**
 * Tree facets: per taxonomy, how many objects of the searched types sit at each concept and at or below it. Counts
 * are grouped by the database through the dataset query path, so tenant and row filters apply as on any page.
 */
@Service
public class ObjectFacets {

    static final int MAX_GROUPS = 5000;
    private static final Logger log = LoggerFactory.getLogger(ObjectFacets.class);

    private final OntologyRuntime runtime;
    private final ObjectRows rows;

    public ObjectFacets(OntologyRuntime runtime, ObjectRows rows) {
        this.runtime = runtime;
        this.rows = rows;
    }

    /** One facet per taxonomy bound on the searched types; another taxonomy's filter narrows the counts. */
    public List<Facet> facets(String workspace, String term, String type, List<String> concepts) {
        return facets(runtime.visible(workspace), term, type, ConceptFilter.parse(concepts), false);
    }

    /** One taxonomy with every concept, counted over all visible types it classifies. */
    public Optional<Facet> taxonomy(String workspace, String taxonomy) {
        VisibleOntology ontology = runtime.visible(workspace);
        if (ontology.taxonomy(taxonomy).isEmpty()) return Optional.empty();
        return facets(ontology, "", null, List.of(), true).stream().filter(f -> f.taxonomy().equals(taxonomy)).findFirst()
                .or(() -> Optional.of(facet(ontology.taxonomy(taxonomy).get(), Map.of(), 0, true)));
    }

    List<Facet> facets(VisibleOntology ontology, String term, String type, List<ConceptFilter> concepts, boolean allNodes) {
        TypeHierarchy hierarchy = ontology.hierarchy();
        List<Target> targets = SearchTargets.of(ontology, hierarchy, type);
        List<Facet> out = new ArrayList<>();
        for (Taxonomy taxonomy : ontology.taxonomies()) {
            List<ConceptFilter> others = concepts.stream().filter(c -> !c.taxonomy().equals(taxonomy.key())).toList();
            Map<String, Long> byValue = new HashMap<>();
            boolean bound = false;
            for (Target target : targets) {
                try {
                    DatasetRef dataset = ontology.dataset(target.source().datasetKey());
                    List<String> columns = SearchTargets.boundColumns(hierarchy, target, dataset, taxonomy.key());
                    List<ObjectSql.Filter> filters = SearchTargets.filters(ontology, hierarchy, target, dataset, others);
                    if (columns.isEmpty() || filters == null) continue;
                    if (target.narrowTo() != null) {
                        Optional<ObjectSql.Filter> narrow = narrowing(ontology, target);
                        if (narrow.isEmpty()) continue;
                        filters = new ArrayList<>(filters);
                        filters.add(narrow.get());
                    }
                    bound = true;
                    for (Map<String, Object> row : rows.read(dataset.id(), ObjectSql.facet(dataset, columns.get(0),
                            target.source().keyColumn(), target.titleColumn(), term, filters), MAX_GROUPS)) {
                        Object n = row.get("facet_count");
                        byValue.merge(String.valueOf(row.get("facet_value")), n instanceof Number num ? num.longValue() : 0L, Long::sum);
                    }
                } catch (RuntimeException unavailable) {
                    log.debug("Facet {} skipped type {}: {}", taxonomy.key(), target.type().key(), unavailable.getMessage());
                }
            }
            if (!bound) continue;
            Map<String, Long> byConcept = new HashMap<>();
            long unmapped = 0;
            for (var e : byValue.entrySet()) {
                Optional<Concept> concept = "null".equals(e.getKey()) ? Optional.empty() : taxonomy.conceptFor(e.getKey());
                if (concept.isPresent()) byConcept.merge(concept.get().code(), e.getValue(), Long::sum);
                else unmapped += e.getValue();
            }
            out.add(facet(taxonomy, byConcept, unmapped, allNodes));
        }
        return out;
    }

    /**
     * Keeps a subtype searched through its ancestor's rows to its own keys, read from its dataset; empty when it has
     * more than {@link #MAX_GROUPS} objects, which would make the key list unbounded.
     */
    private Optional<ObjectSql.Filter> narrowing(VisibleOntology ontology, Target target) {
        ObjectType narrow = target.narrowTo();
        DatasetRef own = ontology.dataset(narrow.datasetKey());
        List<Object> keys = new ArrayList<>();
        for (Map<String, Object> row : rows.read(own.id(), ObjectSql.keys(own, narrow.keyColumn()), MAX_GROUPS + 1)) {
            Object key = row.get(narrow.keyColumn());
            if (key != null) keys.add(key);
        }
        if (keys.size() > MAX_GROUPS) {
            log.debug("Facets skip subtype {}: more than {} objects", narrow.key(), MAX_GROUPS);
            return Optional.empty();
        }
        return Optional.of(new ObjectSql.Filter(target.source().keyColumn(), keys));
    }

    /** Counts rolled up the tree: a concept's total is its own count plus every narrower concept's. */
    static Facet facet(Taxonomy taxonomy, Map<String, Long> byConcept, long unmapped, boolean allNodes) {
        Map<String, Long> totals = new HashMap<>();
        byConcept.forEach((code, n) -> taxonomy.path(code).forEach(c -> totals.merge(c.code(), n, Long::sum)));
        List<FacetNode> nodes = new ArrayList<>();
        for (Concept c : taxonomy.concepts()) {
            long total = totals.getOrDefault(c.code(), 0L);
            if (allNodes || total > 0) nodes.add(new FacetNode(c.code(), c.label(), c.parent(), byConcept.getOrDefault(c.code(), 0L), total));
        }
        return new Facet(taxonomy.key(), taxonomy.name(), nodes, unmapped);
    }
}
