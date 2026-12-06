package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.ObjectProperty;
import ai.octryx.capisco.ontology.model.ObjectType;
import ai.octryx.capisco.ontology.runtime.ObjectViewModel.SearchHit;
import ai.octryx.capisco.ontology.runtime.ObjectViewModel.TypeInfo;
import ai.octryx.capisco.ontology.runtime.SearchTargets.ConceptFilter;
import ai.octryx.capisco.ontology.runtime.SearchTargets.Target;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.*;

/**
 * Searches objects across the visible types of a workspace by title and key, narrowed by type (a super type covers
 * its subtypes) and by concepts. With a type or a concept the term may be empty, which lists objects by title.
 */
@Service
public class ObjectSearch {

    static final int HITS_PER_TYPE = 10;
    static final int HITS_ONE_TYPE = 50;
    static final int MAX_TERM = 100;
    private static final Logger log = LoggerFactory.getLogger(ObjectSearch.class);

    private final OntologyRuntime runtime;
    private final ObjectRows rows;

    public ObjectSearch(OntologyRuntime runtime, ObjectRows rows) {
        this.runtime = runtime;
        this.rows = rows;
    }

    public List<TypeInfo> types(String workspace) {
        VisibleOntology ontology = runtime.visible(workspace);
        TypeHierarchy hierarchy = ontology.hierarchy();
        return ontology.types().stream().map(t -> TypeInfo.of(t, hierarchy)).toList();
    }

    public List<SearchHit> search(String workspace, String query, String onlyType, List<String> concepts) {
        String term = query == null ? "" : query.trim();
        if (term.length() > MAX_TERM) term = term.substring(0, MAX_TERM);
        List<ConceptFilter> filters = ConceptFilter.parse(concepts);
        boolean browse = (onlyType != null && !onlyType.isBlank()) || !filters.isEmpty();
        if (term.length() < 2 && !browse) return List.of();
        return search(runtime.visible(workspace), term, onlyType, filters);
    }

    List<SearchHit> search(VisibleOntology ontology, String term, String onlyType) {
        return search(ontology, term, onlyType, List.of());
    }

    List<SearchHit> search(VisibleOntology ontology, String term, String onlyType, List<ConceptFilter> concepts) {
        TypeHierarchy hierarchy = ontology.hierarchy();
        List<Target> targets = SearchTargets.of(ontology, hierarchy, onlyType);
        int limit = targets.size() == 1 ? HITS_ONE_TYPE : HITS_PER_TYPE;
        List<SearchHit> hits = new ArrayList<>();
        for (Target target : targets) {
            try {
                hits.addAll(searchOne(ontology, hierarchy, target, term, concepts, limit));
            } catch (RuntimeException unavailable) {
                // One type that cannot be read (its source refuses the tenant condition, say) must not hide the rest.
                log.debug("Object search skipped type {}: {}", target.type().key(), unavailable.getMessage());
            }
        }
        return hits;
    }

    private List<SearchHit> searchOne(VisibleOntology ontology, TypeHierarchy hierarchy, Target target, String term,
                                      List<ConceptFilter> concepts, int limit) {
        DatasetRef dataset = ontology.dataset(target.source().datasetKey());
        List<ObjectSql.Filter> filters = SearchTargets.filters(ontology, hierarchy, target, dataset, concepts);
        if (filters == null) return List.of();
        List<ObjectProperty> shown = KeyProperties.of(hierarchy, target.source(), dataset);
        List<String> extra = shown.stream().map(ObjectProperty::column).toList();
        List<Map<String, Object>> found = rows.read(dataset.id(), ObjectSql.search(dataset, target.source().keyColumn(),
                target.titleColumn(), term, filters, extra), limit);
        if (target.narrowTo() != null) found = keep(ontology, target.narrowTo(), found);
        Map<String, ObjectType> specific = refine(ontology, hierarchy, target, found);
        List<SearchHit> out = new ArrayList<>();
        for (Map<String, Object> row : found) {
            String id = ObjectViewModel.text(row.get("object_id"));
            ObjectType type = specific.getOrDefault(id, target.type());
            out.add(new SearchHit(TypeInfo.of(type, hierarchy), id, ObjectViewModel.text(row.get("object_title")),
                    KeyProperties.values(ontology, shown, row)));
        }
        return out;
    }

    /** Only the rows whose key the narrower type's dataset has. */
    private List<Map<String, Object>> keep(VisibleOntology ontology, ObjectType narrow, List<Map<String, Object>> found) {
        Set<String> ids = ids(ontology, narrow, found);
        return found.stream().filter(r -> ids.contains(ObjectViewModel.text(r.get("object_id")))).toList();
    }

    /** Hits of a concrete type that are also one of its subtypes are shown as that subtype. */
    private Map<String, ObjectType> refine(VisibleOntology ontology, TypeHierarchy hierarchy, Target target,
                                           List<Map<String, Object>> found) {
        Map<String, ObjectType> out = new HashMap<>();
        if (found.isEmpty() || target.narrowTo() != null) return out;
        for (ObjectType sub : hierarchy.specializations(target.type().key())) {
            try {
                ids(ontology, sub, found).forEach(id -> out.putIfAbsent(id, sub));
            } catch (RuntimeException unavailable) {
                log.debug("Subtype {} not checked: {}", sub.key(), unavailable.getMessage());
            }
        }
        return out;
    }

    private Set<String> ids(VisibleOntology ontology, ObjectType type, List<Map<String, Object>> found) {
        List<Object> keys = found.stream().map(r -> r.get("object_id")).filter(Objects::nonNull).toList();
        if (keys.isEmpty()) return Set.of();
        DatasetRef dataset = ontology.dataset(type.datasetKey());
        Set<String> out = new HashSet<>();
        rows.read(dataset.id(), ObjectSql.whereIn(dataset, List.of(type.keyColumn()), type.keyColumn(), keys), keys.size())
                .forEach(m -> out.add(ObjectViewModel.text(m.get(type.keyColumn()))));
        return out;
    }
}
