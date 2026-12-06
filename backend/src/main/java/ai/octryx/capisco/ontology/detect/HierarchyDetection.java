package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.OntologyNames;
import ai.octryx.capisco.ontology.model.*;

import java.util.*;

/**
 * Suggests is-a links: a table whose key also references another table's key (by foreign key, or by name where the
 * database declares none) extends that table's type, and tables sharing most columns under one key name get an abstract
 * common super type.
 */
public final class HierarchyDetection {

    public record Result(List<ObjectType> abstractTypes, List<Specialization> links, Set<String> sharedKeys) {
        /** True when a reference is the shared key of an is-a link, so it is no relation of its own. */
        public boolean isSharedKey(TableReference r) {
            return sharedKeys.contains(id(r.source(), r.sourceColumn(), r.target()));
        }
    }

    static final int MIN_SHARED = 3;
    /** Bookkeeping columns many unrelated tables have; they say nothing about a common kind. */
    private static final java.util.regex.Pattern BOOKKEEPING = java.util.regex.Pattern.compile(
            "(created|updated|modified|deleted)_(at|by|on)|version|row_version|etag");
    static final double MIN_SHARE = 0.6;

    private HierarchyDetection() {
    }

    /** {@code references} are foreign keys first, then references found by name, which count with a lower score. */
    public static Result detect(List<TableReference> references, Map<SchemaSnapshot.Table, ObjectType> types,
                                String dataSourceName, Set<String> hiddenColumns) {
        List<Specialization> links = new ArrayList<>();
        Set<String> sharedKeys = new HashSet<>();
        Set<String> keys = new HashSet<>();
        Set<SchemaSnapshot.Table> subtypes = new HashSet<>();
        for (TableReference r : references) {
            ObjectType sub = types.get(r.source());
            ObjectType sup = types.get(r.target());
            if (sub == null || sup == null || sub == sup || subtypes.contains(r.source())) continue;
            if (!r.sourceColumn().equalsIgnoreCase(sub.keyColumn()) || !r.targetColumn().equalsIgnoreCase(sup.keyColumn())) continue;
            boolean declared = r.provenance().signals().contains("foreign-key");
            links.add(link(sub.key(), sup.key(), keys, "shared-key", declared ? 0.9 : 0.7));
            sharedKeys.add(id(r.source(), r.sourceColumn(), r.target()));
            subtypes.add(r.source());
        }
        List<ObjectType> abstracts = new ArrayList<>();
        Set<String> typeKeys = new HashSet<>();
        types.values().forEach(t -> typeKeys.add(t.key()));
        for (List<SchemaSnapshot.Table> group : groups(types, subtypes, hiddenColumns)) {
            ObjectType first = types.get(group.get(0));
            Set<String> shared = columns(group.get(0), first.keyColumn(), hiddenColumns);
            group.forEach(t -> shared.retainAll(columns(t, types.get(t).keyColumn(), hiddenColumns)));
            String name = commonName(group);
            String key = free(OntologyNames.slug(name), typeKeys);
            boolean sameTitle = group.stream().allMatch(t -> types.get(t).titleColumn().equalsIgnoreCase(first.titleColumn()));
            List<ObjectProperty> properties = first.properties().stream()
                    .filter(p -> shared.contains(p.column().toLowerCase(Locale.ROOT))).toList();
            abstracts.add(new ObjectType(key, name, OntologyNames.label(OntologyNames.plural(name)), first.icon(), null,
                    dataSourceName, null, first.keyColumn(), sameTitle ? first.titleColumn() : first.keyColumn(), null,
                    properties, SuggestionStatus.SUGGESTED, signal("shared-columns", 0.5), true, List.of()));
            group.forEach(t -> links.add(link(types.get(t).key(), key, keys, "shared-columns", 0.5)));
        }
        return new Result(abstracts, links, sharedKeys);
    }

    /** Tables under the same key name whose non-key columns mostly agree, grouped transitively. */
    private static List<List<SchemaSnapshot.Table>> groups(Map<SchemaSnapshot.Table, ObjectType> types,
                                                           Set<SchemaSnapshot.Table> subtypes, Set<String> hidden) {
        List<SchemaSnapshot.Table> tables = types.keySet().stream().filter(t -> !subtypes.contains(t)).toList();
        Map<SchemaSnapshot.Table, SchemaSnapshot.Table> root = new LinkedHashMap<>();
        tables.forEach(t -> root.put(t, t));
        for (int i = 0; i < tables.size(); i++) {
            for (int j = i + 1; j < tables.size(); j++) {
                SchemaSnapshot.Table a = tables.get(i), b = tables.get(j);
                if (!types.get(a).keyColumn().equalsIgnoreCase(types.get(b).keyColumn())) continue;
                Set<String> ca = columns(a, types.get(a).keyColumn(), hidden);
                Set<String> cb = columns(b, types.get(b).keyColumn(), hidden);
                Set<String> both = new HashSet<>(ca);
                both.retainAll(cb);
                if (both.size() >= MIN_SHARED && both.size() >= MIN_SHARE * Math.max(ca.size(), cb.size())) {
                    root.put(find(root, b), find(root, a));
                }
            }
        }
        Map<SchemaSnapshot.Table, List<SchemaSnapshot.Table>> out = new LinkedHashMap<>();
        tables.forEach(t -> out.computeIfAbsent(find(root, t), k -> new ArrayList<>()).add(t));
        return out.values().stream().filter(g -> g.size() > 1).toList();
    }

    private static SchemaSnapshot.Table find(Map<SchemaSnapshot.Table, SchemaSnapshot.Table> root, SchemaSnapshot.Table t) {
        while (!root.get(t).equals(t)) t = root.get(t);
        return t;
    }

    private static Set<String> columns(SchemaSnapshot.Table table, String key, Set<String> hidden) {
        Set<String> out = new HashSet<>();
        table.columns().forEach(c -> {
            String n = c.name().toLowerCase(Locale.ROOT);
            if (!n.equalsIgnoreCase(key) && !hidden.contains(n) && !ColumnMeaning.hidden(n)
                    && !BOOKKEEPING.matcher(n).matches()) out.add(n);
        });
        return out;
    }

    /** A word every table name shares ("machine_assets", "line_assets": Asset), else the names joined. */
    static String commonName(List<SchemaSnapshot.Table> group) {
        List<Set<String>> words = group.stream().map(t -> {
            Set<String> w = new LinkedHashSet<>();
            for (String part : t.name().toLowerCase(Locale.ROOT).split("_")) if (part.length() > 2) w.add(OntologyNames.singular(part));
            return w;
        }).toList();
        Set<String> common = new LinkedHashSet<>(words.get(0));
        words.forEach(common::retainAll);
        if (!common.isEmpty()) return OntologyNames.label(common.iterator().next());
        return String.join(" and ", group.stream().limit(3).map(t -> OntologyNames.label(OntologyNames.singular(t.name()))).toList());
    }

    private static Specialization link(String sub, String sup, Set<String> keys, String signal, double score) {
        return new Specialization(free(OntologyNames.slug(sub + "_is_" + sup), keys), sub, sup,
                SuggestionStatus.SUGGESTED, signal(signal, score));
    }

    static String id(SchemaSnapshot.Table source, String column, SchemaSnapshot.Table target) {
        return (source.ref() + "|" + column + "|" + target.ref()).toLowerCase(Locale.ROOT);
    }

    private static Provenance signal(String signal, double score) {
        return new Provenance(List.of(signal), score, null, null, null);
    }

    private static String free(String base, Set<String> taken) {
        String key = base;
        for (int n = 2; !taken.add(key); n++) key = base + "_" + n;
        return key;
    }
}
