package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;

/** What has to hold before a draft may be published: every accepted element resolves to datasets and columns. */
public final class OntologyValidation {

    private OntologyValidation() {
    }

    public static List<String> problems(OntologyModel model, Function<String, Optional<DatasetRef>> datasets) {
        List<String> problems = new ArrayList<>();
        OntologyModel accepted = model.accepted();
        Set<String> typeKeys = new HashSet<>();
        for (ObjectType type : accepted.objectTypes()) {
            String where = "Object type '" + type.key() + "'";
            if (!OntologyNames.isKey(type.key()) || !typeKeys.add(type.key())) problems.add(where + ": invalid or duplicate key");
            if (type.abstractType()) continue;
            Optional<DatasetRef> dataset = datasets.apply(type.datasetKey());
            if (dataset.isEmpty()) {
                problems.add(where + ": dataset '" + type.datasetKey() + "' not found");
                continue;
            }
            column(problems, where, "key column", type.keyColumn(), dataset.get(), true);
            column(problems, where, "title column", type.titleColumn(), dataset.get(), true);
            type.properties().forEach(p -> column(problems, where, "property", p.column(), dataset.get(), false));
        }
        Set<String> relationKeys = new HashSet<>();
        for (RelationType relation : accepted.relations()) {
            String where = "Relation '" + relation.key() + "'";
            if (!OntologyNames.isKey(relation.key()) || !relationKeys.add(relation.key())) {
                problems.add(where + ": invalid or duplicate key");
            }
            Optional<ObjectType> source = accepted.type(relation.sourceType());
            Optional<ObjectType> target = accepted.type(relation.targetType());
            if (source.isEmpty() || target.isEmpty()) {
                problems.add(where + ": both object types have to be accepted");
                continue;
            }
            if (source.get().abstractType() || target.get().abstractType()) {
                problems.add(where + ": relations connect types with a dataset; subtypes inherit them");
                continue;
            }
            datasets.apply(source.get().datasetKey()).ifPresent(d ->
                    column(problems, where, "source column", relation.sourceColumn(), d, true));
            datasets.apply(target.get().datasetKey()).ifPresent(d ->
                    column(problems, where, "target column", relation.targetColumn(), d, true));
            if (relation.manyToMany()) {
                Optional<DatasetRef> link = datasets.apply(relation.linkDatasetKey());
                if (link.isEmpty()) {
                    problems.add(where + ": link dataset '" + relation.linkDatasetKey() + "' not found");
                } else {
                    column(problems, where, "link source column", relation.linkSourceColumn(), link.get(), true);
                    column(problems, where, "link target column", relation.linkTargetColumn(), link.get(), true);
                }
            }
        }
        for (TimeEvent event : accepted.timeEvents()) {
            String where = "Time event '" + event.key() + "'";
            Optional<ObjectType> owner = accepted.type(event.objectType());
            if (owner.isEmpty()) problems.add(where + ": object type '" + event.objectType() + "' is not accepted");
            if (owner.isPresent() && owner.get().abstractType()) problems.add(where + ": an abstract type has no rows of its own");
            Optional<DatasetRef> dataset = datasets.apply(event.datasetKey());
            if (dataset.isEmpty()) {
                problems.add(where + ": dataset '" + event.datasetKey() + "' not found");
                continue;
            }
            column(problems, where, "time column", event.timeColumn(), dataset.get(), true);
            column(problems, where, "object column", event.objectColumn(), dataset.get(), true);
            if (event.titleColumn() != null) column(problems, where, "title column", event.titleColumn(), dataset.get(), false);
            owner.flatMap(o -> datasets.apply(o.datasetKey())).ifPresent(d ->
                    column(problems, where, "target column", event.targetColumn(), d, true));
        }
        problems.addAll(TaxonomyValidation.problems(accepted, datasets));
        return problems;
    }

    static void column(List<String> problems, String where, String role, String column, DatasetRef dataset,
                               boolean required) {
        if (column == null || column.isBlank()) {
            if (required) problems.add(where + ": " + role + " missing");
            return;
        }
        if (!OntologyNames.isColumn(column)) problems.add(where + ": " + role + " '" + column + "' is not a plain column name");
        else if (!dataset.knowsColumn(column)) {
            problems.add(where + ": " + role + " '" + column + "' is not a column of dataset '" + dataset.name() + "'");
        }
    }
}
