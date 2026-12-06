package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.OntologyNames;
import ai.octryx.capisco.ontology.model.*;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Turns a schema snapshot into suggestions: keyed tables become object types, references between them relations,
 * two-key link tables many-to-many relations and keyless tables with a time column and a reference time events.
 */
public class SuggestionBuilder {

    private final String dataSourceName;
    private final NameMatchedReferences named;
    private final Set<String> hiddenColumns;
    private TaxonomyDetection taxonomies;

    public SuggestionBuilder(String dataSourceName, ValueOverlap overlap, int maxNameCandidates) {
        this(dataSourceName, overlap, maxNameCandidates, Set.of());
    }

    /** {@code hiddenColumns} start invisible on every type: the source's tenant and user columns, say. */
    public SuggestionBuilder(String dataSourceName, ValueOverlap overlap, int maxNameCandidates, Set<String> hiddenColumns) {
        this.dataSourceName = dataSourceName;
        this.named = new NameMatchedReferences(overlap, maxNameCandidates);
        this.hiddenColumns = hiddenColumns.stream().map(c -> c.toLowerCase(Locale.ROOT)).collect(java.util.stream.Collectors.toSet());
    }

    /** Also suggests taxonomies and binds the columns that point at them. */
    public SuggestionBuilder withTaxonomies(TaxonomyDetection detection) {
        this.taxonomies = detection;
        return this;
    }

    public Set<String> hiddenColumns() {
        return hiddenColumns;
    }

    public OntologyModel build(SchemaSnapshot snapshot) {
        Map<SchemaSnapshot.Table, String> keys = keyColumns(snapshot);
        List<TableReference> declared = snapshot.foreignKeys().stream()
                .map(fk -> new TableReference(fk.source(), fk.sourceColumn(), fk.target(), fk.targetColumn(),
                        signal("foreign-key", 1.0))).toList();
        Set<SchemaSnapshot.Table> links = linkTables(snapshot, keys, declared);
        links.forEach(keys::remove);
        List<TableReference> references = new ArrayList<>(declared);
        references.addAll(named.find(snapshot.tables(), keys, declared));

        Map<SchemaSnapshot.Table, ObjectType> types = new LinkedHashMap<>();
        Set<String> typeKeys = new HashSet<>();
        keys.forEach((table, key) -> types.put(table, objectType(table, key, typeKeys, snapshot.declaresKeys())));
        HierarchyDetection.Result hierarchy = HierarchyDetection.detect(references, types, dataSourceName, hiddenColumns);
        TaxonomyDetection.Result classified = taxonomies == null ? new TaxonomyDetection.Result(List.of(), Map.of())
                : taxonomies.detect(snapshot, keys, references);
        types.replaceAll((table, type) -> type.withProperties(type.properties().stream().map(p ->
                new ObjectProperty(p.column(), p.label(), p.kind(), p.visible(), p.dataType(),
                        classified.bindingOf(table, p.column()))).toList()));

        List<RelationType> relations = new ArrayList<>();
        Set<String> relationKeys = new HashSet<>();
        for (TableReference r : references) {
            ObjectType source = types.get(r.source());
            ObjectType target = types.get(r.target());
            if (source == null || target == null || links.contains(r.source()) || hierarchy.isSharedKey(r)) continue;
            if (!r.targetColumn().equalsIgnoreCase(target.keyColumn()) && !r.target().isUnique(r.targetColumn())) continue;
            String noun = Optional.ofNullable(NamePatterns.referencedNoun(r.sourceColumn())).orElse(target.key());
            Cardinality cardinality = r.source().isUnique(r.sourceColumn()) ? Cardinality.ONE_TO_ONE : Cardinality.MANY_TO_ONE;
            String backward = source.plural() + (NamePatterns.names(noun, r.target().name()) ? "" : " (" + OntologyNames.label(noun) + ")");
            relations.add(new RelationType(free(source.key() + "_" + OntologyNames.slug(noun), relationKeys),
                    source.key(), target.key(), r.sourceColumn(), r.targetColumn(), cardinality, null, null, null, null,
                    OntologyNames.label(noun), backward, SuggestionStatus.SUGGESTED, r.provenance()));
        }
        for (SchemaSnapshot.Table link : links) {
            List<TableReference> ends = references.stream().filter(r -> r.source().equals(link)).toList();
            ObjectType a = types.get(ends.get(0).target());
            ObjectType b = types.get(ends.get(1).target());
            if (a == null || b == null) continue;
            relations.add(new RelationType(free(a.key() + "_" + OntologyNames.slug(b.plural()), relationKeys),
                    a.key(), b.key(), ends.get(0).targetColumn(), ends.get(1).targetColumn(), Cardinality.MANY_TO_MANY,
                    null, link.ref(), ends.get(0).sourceColumn(), ends.get(1).sourceColumn(), b.plural(), a.plural(),
                    SuggestionStatus.SUGGESTED, signal("link-table", 0.9)));
        }
        List<ObjectType> all = new ArrayList<>(types.values());
        all.addAll(hierarchy.abstractTypes());
        relations = SharedRelations.lift(relations, hierarchy.abstractTypes(), hierarchy.links(), relationKeys);
        return new OntologyModel(all, relations, timeEvents(snapshot, types, links, references),
                classified.taxonomies(), hierarchy.links());
    }

    private List<TimeEvent> timeEvents(SchemaSnapshot snapshot, Map<SchemaSnapshot.Table, ObjectType> types,
                                       Set<SchemaSnapshot.Table> links, List<TableReference> references) {
        List<TimeEvent> events = new ArrayList<>();
        Set<String> eventKeys = new HashSet<>();
        for (SchemaSnapshot.Table table : snapshot.tables()) {
            if (types.containsKey(table) || links.contains(table)) continue;
            Optional<String> time = ColumnMeaning.eventTime(table);
            if (time.isEmpty()) continue;
            for (TableReference r : references) {
                ObjectType owner = types.get(r.target());
                if (!r.source().equals(table) || owner == null) continue;
                List<String> signals = new ArrayList<>(List.of("no-key", "time-column"));
                signals.addAll(r.provenance().signals());
                String name = OntologyNames.label(table.name());
                events.add(new TimeEvent(free(OntologyNames.slug(table.name()), eventKeys), name, null, dataSourceName,
                        table.ref(), time.get(), owner.key(), r.sourceColumn(), r.targetColumn(),
                        ColumnMeaning.eventTitle(table), SuggestionStatus.SUGGESTED,
                        new Provenance(signals, Math.min(0.9, r.provenance().score()), r.provenance().matchRate(), null, null)));
            }
        }
        return events;
    }

    /** One key column per table: a one-column primary key, else a one-column unique index, else (ClickHouse) a name. */
    private static Map<SchemaSnapshot.Table, String> keyColumns(SchemaSnapshot snapshot) {
        Map<SchemaSnapshot.Table, String> keys = new LinkedHashMap<>();
        for (SchemaSnapshot.Table t : snapshot.tables()) {
            if (t.primaryKey().size() == 1) keys.put(t, t.primaryKey().get(0));
            else if (t.primaryKey().isEmpty()) {
                t.uniqueKeys().stream().filter(k -> k.size() == 1).findFirst().ifPresent(k -> keys.put(t, k.get(0)));
            }
            if (!snapshot.declaresKeys() && !keys.containsKey(t)) {
                String singular = OntologyNames.singular(t.name());
                for (String candidate : List.of("id", singular + "_id", t.name() + "_id")) {
                    if (t.column(candidate).isPresent()) {
                        keys.put(t, t.column(candidate).get().name());
                        break;
                    }
                }
            }
        }
        return keys;
    }

    /** Tables made of two references and nothing else that identifies them: their key is the pair, or there is none. */
    private static Set<SchemaSnapshot.Table> linkTables(SchemaSnapshot snapshot, Map<SchemaSnapshot.Table, String> keys,
                                                       List<TableReference> declared) {
        Set<SchemaSnapshot.Table> links = new HashSet<>();
        for (SchemaSnapshot.Table t : snapshot.tables()) {
            List<String> refs = declared.stream().filter(r -> r.source().equals(t))
                    .map(r -> r.sourceColumn().toLowerCase(Locale.ROOT)).distinct().toList();
            if (refs.size() != 2) continue;
            List<String> pk = t.primaryKey().stream().map(c -> c.toLowerCase(Locale.ROOT)).toList();
            boolean pairKey = pk.size() == 2 && pk.containsAll(refs);
            boolean keyless = pk.isEmpty() && !keys.containsKey(t) && ColumnMeaning.eventTime(t).isEmpty();
            if (pairKey || keyless) links.add(t);
        }
        return links;
    }

    private ObjectType objectType(SchemaSnapshot.Table table, String keyColumn, Set<String> taken, boolean declared) {
        String singular = OntologyNames.singular(table.name());
        String key = free(OntologyNames.slug(table.schema() == null ? singular : table.schema() + "_" + singular), taken);
        String name = OntologyNames.label(singular);
        List<ObjectProperty> properties = table.columns().stream().map(c -> new ObjectProperty(c.name(),
                OntologyNames.label(c.name()), ColumnMeaning.kind(c, c.name().equalsIgnoreCase(keyColumn)),
                !ColumnMeaning.hidden(c.name()) && !hiddenColumns.contains(c.name().toLowerCase(Locale.ROOT)), c.type())).toList();
        boolean primary = table.primaryKey().size() == 1;
        Provenance provenance = !declared ? (primary ? signal("sorting-key", 0.8) : signal("name-key", 0.6))
                : primary ? signal("primary-key", 1.0) : signal("unique-index", 0.8);
        return new ObjectType(key, name, OntologyNames.label(OntologyNames.plural(singular)), ColumnMeaning.icon(singular),
                null, dataSourceName, table.ref(), keyColumn, ColumnMeaning.title(table, keyColumn), null, properties,
                SuggestionStatus.SUGGESTED, provenance);
    }

    private static Provenance signal(String signal, double score) {
        return new Provenance(List.of(signal), score, null, null, null);
    }

    private static String free(String base, Set<String> taken) {
        String key = OntologyNames.slug(base);
        String candidate = key;
        for (int n = 2; !taken.add(candidate); n++) candidate = key + "_" + n;
        return candidate;
    }
}
