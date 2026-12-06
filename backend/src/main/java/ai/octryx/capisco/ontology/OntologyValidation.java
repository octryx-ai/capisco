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
            endColumn(problems, where, "source column", relation.sourceColumn(), source.get(), accepted, datasets);
            endColumn(problems, where, "target column", relation.targetColumn(), target.get(), accepted, datasets);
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
            Optional<DatasetRef> dataset = datasets.apply(event.datasetKey());
            if (dataset.isEmpty()) {
                problems.add(where + ": dataset '" + event.datasetKey() + "' not found");
                continue;
            }
            column(problems, where, "time column", event.timeColumn(), dataset.get(), true);
            column(problems, where, "object column", event.objectColumn(), dataset.get(), true);
            if (event.titleColumn() != null) column(problems, where, "title column", event.titleColumn(), dataset.get(), false);
            owner.ifPresent(o -> endColumn(problems, where, "target column", event.targetColumn(), o, accepted, datasets));
        }
        problems.addAll(TaxonomyValidation.problems(accepted, datasets));
        return problems;
    }

    /** A relation or event end on a type: the column is checked on the dataset of each concrete type it stands for. */
    private static void endColumn(List<String> problems, String where, String role, String column, ObjectType end,
                                  OntologyModel accepted, Function<String, Optional<DatasetRef>> datasets) {
        for (ObjectType type : concreteBelow(accepted, end)) {
            String at = type == end ? where : where + " (subtype '" + type.key() + "')";
            datasets.apply(type.datasetKey()).ifPresent(d -> column(problems, at, role, column, d, true));
        }
    }

    /** The type itself when concrete, else its nearest concrete subtypes, whose datasets hold its rows. */
    static List<ObjectType> concreteBelow(OntologyModel accepted, ObjectType type) {
        if (!type.abstractType()) return List.of(type);
        List<ObjectType> out = new ArrayList<>();
        Set<String> seen = new HashSet<>(Set.of(type.key()));
        List<String> queue = new ArrayList<>(List.of(type.key()));
        while (!queue.isEmpty()) {
            String parent = queue.remove(0);
            for (Specialization link : accepted.specializations()) {
                if (!link.superType().equals(parent) || !seen.add(link.subType())) continue;
                accepted.type(link.subType()).ifPresent(sub -> {
                    if (sub.abstractType()) queue.add(sub.key());
                    else out.add(sub);
                });
            }
        }
        return out;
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
