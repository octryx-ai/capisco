package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.ontology.runtime.ObjectRows;
import ai.octryx.capisco.ontology.runtime.ObjectSql;
import org.springframework.stereotype.Service;

import java.util.*;

/**
 * Which values of a classified property name a concept and which do not, with how many objects hold each, so the
 * editor can add the unmapped ones as synonyms or concepts. Read in the editor's name under the dataset's rules.
 */
@Service
public class ClassificationReview {

    static final int MAX_VALUES = 1000;

    public record Value(String value, long count, String concept, String conceptLabel, String via) { }

    public record Review(String taxonomy, String column, List<Value> mapped, List<Value> unmapped) { }

    private final OntologyVersionService versions;
    private final OntologyDatasets datasets;
    private final ObjectRows rows;

    public ClassificationReview(OntologyVersionService versions, OntologyDatasets datasets, ObjectRows rows) {
        this.versions = versions;
        this.datasets = datasets;
        this.rows = rows;
    }

    public Review review(OntologyScope scope, String typeKey, String column) {
        versions.owners().requireView(scope);
        OntologyModel model = versions.draft(scope).map(v -> OntologyJson.read(v.getModel())).orElse(versions.published(scope));
        ObjectType type = model.type(typeKey).orElseThrow(() -> new IllegalArgumentException("No object type '" + typeKey + "'."));
        ObjectProperty property = type.properties().stream().filter(p -> p.column().equalsIgnoreCase(column)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("No property '" + column + "'."));
        Taxonomy taxonomy = Optional.ofNullable(property.taxonomy()).flatMap(model::taxonomy)
                .orElseThrow(() -> new IllegalArgumentException("The property is bound to no taxonomy."));
        DatasetRef dataset = datasets.find(type.datasetKey(), scope.workspaceId())
                .orElseThrow(() -> new IllegalArgumentException("Accept the type first, so it has a dataset."));
        return classify(taxonomy, property.column(), rows.read(dataset.id(), ObjectSql.facet(dataset, property.column(),
                type.keyColumn(), type.keyColumn(), "", List.of()), MAX_VALUES));
    }

    /** Pure: grouped rows ({@code facet_value}, {@code facet_count}) split into mapped and unmapped values. */
    static Review classify(Taxonomy taxonomy, String column, List<Map<String, Object>> grouped) {
        List<Value> mapped = new ArrayList<>();
        List<Value> unmapped = new ArrayList<>();
        for (Map<String, Object> row : grouped) {
            Object raw = row.get("facet_value");
            if (raw == null) continue;
            String value = String.valueOf(raw);
            long count = row.get("facet_count") instanceof Number n ? n.longValue() : 0;
            Optional<Concept> concept = taxonomy.conceptFor(value);
            if (concept.isEmpty()) {
                unmapped.add(new Value(value, count, null, null, null));
                continue;
            }
            Concept c = concept.get();
            String via = c.code().trim().equalsIgnoreCase(value.trim()) ? "code"
                    : c.label() != null && c.label().trim().equalsIgnoreCase(value.trim()) ? "label" : "synonym";
            mapped.add(new Value(value, count, c.code(), c.label(), via));
        }
        Comparator<Value> byCount = Comparator.comparingLong(Value::count).reversed();
        mapped.sort(byCount);
        unmapped.sort(byCount);
        return new Review(taxonomy.key(), column, mapped, unmapped);
    }
}
