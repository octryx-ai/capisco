package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.*;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Applies what the review editor sends to the stored draft. Origin, status and provenance always come from the stored
 * draft, so a client can neither forge who confirmed an element nor accept one past the dataset check; only elements
 * made by hand may be added or removed.
 */
public final class OntologyDraftEdits {

    private OntologyDraftEdits() {
    }

    public static OntologyModel apply(OntologyModel stored, OntologyModel edited, String user, String now) {
        List<ObjectType> types = types(stored, edited, user, now);
        Set<String> typeKeys = new HashSet<>();
        types.forEach(t -> typeKeys.add(t.key()));
        List<Specialization> links = OntologyTaxonomyEdits.specializations(stored.specializations(),
                edited.specializations(), typeKeys, user, now);
        return new OntologyModel(types, relations(stored, edited, user, now), timeEvents(stored, edited, links),
                OntologyTaxonomyEdits.apply(stored.taxonomies(), edited.taxonomies(), user, now), links);
    }

    private static List<ObjectType> types(OntologyModel stored, OntologyModel edited, String user, String now) {
        List<ObjectType> out = new ArrayList<>();
        Set<String> keys = new HashSet<>();
        for (ObjectType kept : stored.objectTypes()) {
            ObjectType change = edited.type(kept.key()).orElse(null);
            if (change == null && manual(kept.provenance()) && kept.abstractType()) continue;
            keys.add(kept.key());
            if (change == null) {
                out.add(kept);
                continue;
            }
            Map<String, ObjectProperty> wanted = new LinkedHashMap<>();
            change.properties().forEach(p -> wanted.put(p.column().toLowerCase(), p));
            List<ObjectProperty> properties = kept.abstractType() ? sharedColumns(change.properties())
                    : kept.properties().stream().map(p -> {
                        ObjectProperty w = wanted.get(p.column().toLowerCase());
                        return w == null ? p : new ObjectProperty(p.column(), text(w.label(), p.label()), w.kind(),
                                w.visible(), p.dataType(), w.taxonomy());
                    }).toList();
            String title = kept.abstractType() ? text(change.titleColumn(), kept.titleColumn())
                    : kept.hasColumn(change.titleColumn()) ? change.titleColumn() : kept.titleColumn();
            String keyColumn = kept.abstractType() ? text(change.keyColumn(), kept.keyColumn()) : kept.keyColumn();
            out.add(new ObjectType(kept.key(), text(change.name(), kept.name()), text(change.plural(), kept.plural()),
                    text(change.icon(), kept.icon()), kept.datasetKey(), kept.dataSourceName(), kept.table(),
                    keyColumn, title, page(change.page()), properties, kept.status(), kept.provenance(),
                    kept.abstractType(), actions(change.actions()))
                    .withFields(OntologyFieldEdits.apply(kept.fields(), change.fields()), text(change.fieldsWorkflow(), null)));
        }
        for (ObjectType added : edited.objectTypes()) {
            if (!added.abstractType() || keys.contains(added.key())) continue;
            String key = free(OntologyNames.slug(text(added.key(), added.name())), keys);
            out.add(new ObjectType(key, text(added.name(), OntologyNames.label(key)), text(added.plural(), added.name()),
                    text(added.icon(), "box"), null, null, null, text(added.keyColumn(), "id"),
                    text(added.titleColumn(), text(added.keyColumn(), "id")), page(added.page()),
                    sharedColumns(added.properties()), SuggestionStatus.ACCEPTED, Provenance.manual(user, now), true,
                    actions(added.actions())).withFields(OntologyFieldEdits.apply(List.of(), added.fields()),
                    text(added.fieldsWorkflow(), null)));
        }
        return out;
    }

    /** An abstract type's properties are plain column names its subtypes share. */
    private static List<ObjectProperty> sharedColumns(List<ObjectProperty> wanted) {
        return wanted.stream().filter(p -> OntologyNames.isColumn(p.column()))
                .map(p -> new ObjectProperty(p.column(), text(p.label(), OntologyNames.label(p.column())), p.kind(),
                        p.visible(), p.dataType(), p.taxonomy())).toList();
    }

    private static List<ObjectAction> actions(List<ObjectAction> wanted) {
        List<ObjectAction> out = new ArrayList<>();
        Set<String> keys = new HashSet<>();
        for (ObjectAction a : wanted) {
            if (a.workflow() == null || a.workflow().isBlank()) continue;
            String key = free(OntologyNames.slug(text(a.key(), text(a.label(), a.workflow()))), keys);
            out.add(new ObjectAction(key, text(a.label(), a.workflow()), a.workflow().trim(), text(a.icon(), null)));
        }
        return out;
    }

    private static List<RelationType> relations(OntologyModel stored, OntologyModel edited, String user, String now) {
        List<RelationType> out = new ArrayList<>();
        Set<String> keys = new HashSet<>();
        for (RelationType kept : stored.relations()) {
            RelationType change = edited.relation(kept.key()).orElse(null);
            if (change == null && manual(kept.provenance())) continue;
            keys.add(kept.key());
            if (change == null) {
                out.add(kept);
                continue;
            }
            Cardinality cardinality = kept.manyToMany() || change.manyToMany() ? kept.cardinality() : change.cardinality();
            out.add(new RelationType(kept.key(), kept.sourceType(), kept.targetType(), kept.sourceColumn(),
                    kept.targetColumn(), cardinality, kept.linkDatasetKey(), kept.linkTable(),
                    kept.linkSourceColumn(), kept.linkTargetColumn(), text(change.forwardName(), kept.forwardName()),
                    text(change.backwardName(), kept.backwardName()), kept.status(), kept.provenance()));
        }
        for (RelationType added : edited.relations()) {
            if (added.key() != null && keys.contains(added.key())) continue;
            String key = free(OntologyNames.slug(added.sourceType() + "_" + (added.forwardName() != null
                    ? added.forwardName() : added.targetType())), keys);
            out.add(new RelationType(key, added.sourceType(), added.targetType(), added.sourceColumn(),
                    added.targetColumn(), added.cardinality(), added.manyToMany() ? added.linkDatasetKey() : null,
                    null, added.manyToMany() ? added.linkSourceColumn() : null,
                    added.manyToMany() ? added.linkTargetColumn() : null, added.forwardName(), added.backwardName(),
                    SuggestionStatus.ACCEPTED, Provenance.manual(user, now)));
        }
        return out;
    }

    /** An event keeps its table and columns; it may move to a type above or below its own along is-a links. */
    private static List<TimeEvent> timeEvents(OntologyModel stored, OntologyModel edited, List<Specialization> links) {
        List<TimeEvent> out = new ArrayList<>();
        for (TimeEvent kept : stored.timeEvents()) {
            TimeEvent change = edited.timeEvents().stream().filter(e -> e.key().equals(kept.key())).findFirst()
                    .orElse(null);
            String owner = change != null && change.objectType() != null
                    && (above(kept.objectType(), change.objectType(), links) || above(change.objectType(), kept.objectType(), links))
                    ? change.objectType() : kept.objectType();
            out.add(change == null ? kept : new TimeEvent(kept.key(), text(change.name(), kept.name()),
                    kept.datasetKey(), kept.dataSourceName(), kept.table(), kept.timeColumn(), owner,
                    kept.objectColumn(), kept.targetColumn(), change.titleColumn(), kept.status(), kept.provenance()));
        }
        return out;
    }

    /** Whether {@code ancestor} is a super type of {@code type} through is-a links that are not rejected. */
    private static boolean above(String type, String ancestor, List<Specialization> links) {
        Set<String> seen = new HashSet<>();
        for (String next = type; next != null && seen.add(next); ) {
            String current = next;
            next = links.stream().filter(l -> l.subType().equals(current) && l.status() != SuggestionStatus.REJECTED)
                    .map(Specialization::superType).findFirst().orElse(null);
            if (ancestor.equals(next)) return true;
        }
        return false;
    }

    static boolean manual(Provenance p) {
        return p != null && p.signals().contains("manual");
    }

    static String free(String base, Set<String> taken) {
        String key = base;
        for (int n = 2; !taken.add(key); n++) key = base + "_" + n;
        return key;
    }

    /** Only an address inside the application counts as a custom object page. */
    static String page(String page) {
        if (page == null || page.isBlank()) return null;
        String p = page.trim();
        return p.startsWith("/") && !p.startsWith("//") && !p.contains("\\") && !p.contains(":") ? p : null;
    }

    static String text(String wanted, String fallback) {
        return wanted == null || wanted.isBlank() ? fallback : wanted.trim();
    }
}
