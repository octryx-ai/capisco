package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.OntologyNames;
import ai.octryx.capisco.ontology.model.*;

import java.util.*;
import java.util.concurrent.CancellationException;
import java.util.regex.Pattern;

/**
 * Suggests taxonomies: self-referencing tables become concept trees, small code-and-label tables that other tables
 * point at become flat taxonomies, and text columns with few distinct values in a bounded sample become value lists.
 * Columns that point at a taxonomy are bound to it, so their objects get classified.
 */
public class TaxonomyDetection {

    public record Result(List<Taxonomy> taxonomies, Map<String, String> bindings) {
        /** The taxonomy bound to a column of a table, by "table|column" in lower case. */
        public String bindingOf(SchemaSnapshot.Table table, String column) {
            return bindings.get(id(table, column));
        }
    }

    static final int MAX_CONCEPTS = 2000;
    /** A flat lookup is small; a bigger table of codes and names holds objects. */
    static final int MAX_LOOKUP_CONCEPTS = 200;
    static final int MAX_VALUES = 30;
    static final int MIN_ROWS = 20;
    static final int MAX_VALUE_COLUMNS = 40;
    private static final int LOOKUP_MAX_OTHER_COLUMNS = 2;
    private static final Pattern PARENT = Pattern.compile("parent(_id|_code|_key)?|parentid|parent_.*_id", Pattern.CASE_INSENSITIVE);
    private static final Pattern CLASSIFYING = Pattern.compile(".*(class|category|type|kind|segment|group|level|tier|grade"
            + "|risk|status|state|region|channel|family|line).*", Pattern.CASE_INSENSITIVE);
    /** Free text, references and people: their values name no class of things. */
    private static final Pattern FREE_TEXT = Pattern.compile(".*(name|email|description|note|comment|address|title|url"
            + "|phone|text|message|label|_id|_key|_ref|_no|_number|_by|approver|owner|user|author|assignee)$", Pattern.CASE_INSENSITIVE);

    private final String dataSourceName;
    private final SourceQueries queries;
    private final int sampleSize;
    private final Set<String> hiddenColumns;

    /** {@code queries} null reads no data; {@code sampleSize} 0 switches the value lists off. */
    public TaxonomyDetection(String dataSourceName, SourceQueries queries, int sampleSize, Set<String> hiddenColumns) {
        this.dataSourceName = dataSourceName;
        this.queries = queries;
        this.sampleSize = sampleSize;
        this.hiddenColumns = hiddenColumns;
    }

    public Result detect(SchemaSnapshot snapshot, Map<SchemaSnapshot.Table, String> keys, List<TableReference> references) {
        List<Taxonomy> out = new ArrayList<>();
        Map<String, String> bindings = new HashMap<>();
        Set<String> taken = new HashSet<>();
        Set<SchemaSnapshot.Table> used = new HashSet<>();
        for (var entry : keys.entrySet()) {
            SchemaSnapshot.Table table = entry.getKey();
            String key = entry.getValue();
            Optional<String> parent = parentColumn(snapshot, table, key);
            boolean lookup = parent.isEmpty() && isLookup(table, key, references);
            if (parent.isEmpty() && !lookup) continue;
            String title = ColumnMeaning.title(table, key);
            if (lookup && title.equalsIgnoreCase(key)) continue;
            List<Concept> concepts = concepts(table, key, title, parent.orElse(null));
            if (concepts.isEmpty() || (lookup && concepts.size() > MAX_LOOKUP_CONCEPTS)) continue;
            String singular = OntologyNames.singular(table.name());
            String taxonomyKey = free(OntologyNames.slug(singular), taken);
            boolean declared = snapshot.foreignKeys().stream().anyMatch(f -> f.source().equals(table) && f.target().equals(table));
            Provenance provenance = parent.isPresent()
                    ? signal(declared ? "self-reference" : "parent-column", declared ? 0.9 : 0.7)
                    : signal("lookup-table", 0.7);
            out.add(new Taxonomy(taxonomyKey, OntologyNames.label(OntologyNames.plural(singular)), null, concepts,
                    new TaxonomySource(parent.isPresent() ? TaxonomySource.Kind.TREE : TaxonomySource.Kind.LOOKUP,
                            dataSourceName, table.ref(), key, title, parent.orElse(null)),
                    SuggestionStatus.SUGGESTED, provenance));
            used.add(table);
            for (TableReference r : references) {
                if (r.target().equals(table) && !r.source().equals(table) && r.targetColumn().equalsIgnoreCase(key)) {
                    bindings.put(id(r.source(), r.sourceColumn()), taxonomyKey);
                }
            }
        }
        if (queries != null && sampleSize > 0) valueLists(keys, used, references, out, bindings, taken);
        return new Result(out, bindings);
    }

    private Optional<String> parentColumn(SchemaSnapshot snapshot, SchemaSnapshot.Table table, String key) {
        for (SchemaSnapshot.ForeignKey fk : snapshot.foreignKeys()) {
            if (fk.source().equals(table) && fk.target().equals(table) && fk.targetColumn().equalsIgnoreCase(key)) {
                return Optional.of(fk.sourceColumn());
            }
        }
        return table.columns().stream().filter(c -> PARENT.matcher(c.name()).matches() && !c.name().equalsIgnoreCase(key))
                .map(SchemaSnapshot.Column::name).findFirst();
    }

    /**
     * Shared reference data another table points at: a key with a label and at most a code or description beside it,
     * and no tenant or user column (rows that belong to someone are objects, not concepts).
     */
    private boolean isLookup(SchemaSnapshot.Table table, String key, List<TableReference> references) {
        boolean owned = table.columns().stream().anyMatch(c -> hiddenColumns.contains(c.name().toLowerCase(Locale.ROOT)));
        long others = table.columns().stream().filter(c -> !c.name().equalsIgnoreCase(key) && !ColumnMeaning.hidden(c.name()) && !c.isTime()).count();
        boolean pointedAt = references.stream().anyMatch(r -> r.target().equals(table) && !r.source().equals(table));
        return !owned && others <= LOOKUP_MAX_OTHER_COLUMNS && pointedAt;
    }

    private List<Concept> concepts(SchemaSnapshot.Table table, String key, String title, String parent) {
        if (queries == null) return List.of();
        StringBuilder sql = new StringBuilder("SELECT " + SourceQueries.quote(key) + " AS \"c\", "
                + SourceQueries.quote(title) + " AS \"l\"");
        if (parent != null) sql.append(", ").append(SourceQueries.quote(parent)).append(" AS \"p\"");
        sql.append(" FROM ").append(SourceQueries.quoteTable(table)).append(" LIMIT ").append(MAX_CONCEPTS + 1);
        List<Map<String, Object>> rows;
        try {
            rows = queries.rowsWithheld(sql.toString());
        } catch (CancellationException cancelled) {
            throw cancelled;
        } catch (RuntimeException unreadable) {
            return List.of();
        }
        if (rows.size() > MAX_CONCEPTS) return List.of();
        List<Concept> out = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            if (row.get("c") == null) continue;
            String code = String.valueOf(row.get("c"));
            String label = row.get("l") == null ? code : String.valueOf(row.get("l"));
            Object p = row.get("p");
            out.add(new Concept(code, label, List.of(), null, p == null ? null : String.valueOf(p)));
        }
        return out;
    }

    /** Text columns of keyed tables whose bounded sample holds few distinct values. */
    private void valueLists(Map<SchemaSnapshot.Table, String> keys, Set<SchemaSnapshot.Table> used,
                            List<TableReference> references, List<Taxonomy> out, Map<String, String> bindings,
                            Set<String> taken) {
        List<Map.Entry<SchemaSnapshot.Table, SchemaSnapshot.Column>> candidates = new ArrayList<>();
        for (var entry : keys.entrySet()) {
            if (used.contains(entry.getKey())) continue;
            String title = ColumnMeaning.title(entry.getKey(), entry.getValue());
            for (SchemaSnapshot.Column c : entry.getKey().columns()) {
                boolean referenceColumn = references.stream().anyMatch(r -> r.source().equals(entry.getKey())
                        && r.sourceColumn().equalsIgnoreCase(c.name()));
                if (!c.isText() || c.name().equalsIgnoreCase(entry.getValue()) || c.name().equalsIgnoreCase(title)
                        || hidden(c.name()) || referenceColumn || FREE_TEXT.matcher(c.name()).matches()
                        || ColumnMeaning.kind(c, false) == PropertyKind.COUNTRY) continue;
                candidates.add(Map.entry(entry.getKey(), c));
            }
        }
        candidates.sort(Comparator.comparing(e -> CLASSIFYING.matcher(e.getValue().name()).matches() ? 0 : 1));
        for (var candidate : candidates.subList(0, Math.min(MAX_VALUE_COLUMNS, candidates.size()))) {
            SchemaSnapshot.Table table = candidate.getKey();
            String column = candidate.getValue().name();
            List<Object> sample;
            try {
                sample = queries.valuesWithheld("SELECT " + SourceQueries.quote(column) + " FROM "
                        + SourceQueries.quoteTable(table) + " WHERE " + SourceQueries.quote(column) + " IS NOT NULL LIMIT " + sampleSize);
            } catch (CancellationException cancelled) {
                throw cancelled;
            } catch (RuntimeException unreadable) {
                continue;
            }
            Set<String> distinct = new TreeSet<>();
            sample.forEach(v -> distinct.add(String.valueOf(v).trim()));
            distinct.remove("");
            if (sample.size() < MIN_ROWS || distinct.size() < 2 || distinct.size() > MAX_VALUES || distinct.size() * 5 > sample.size()) continue;
            String named = valueListName(table, column);
            String taxonomyKey = free(OntologyNames.slug(named), taken);
            boolean hinted = CLASSIFYING.matcher(column).matches();
            out.add(new Taxonomy(taxonomyKey, OntologyNames.label(named), null,
                    distinct.stream().map(v -> new Concept(v, v, List.of(), null, null)).toList(),
                    new TaxonomySource(TaxonomySource.Kind.VALUES, dataSourceName, table.ref(), column, column, null),
                    SuggestionStatus.SUGGESTED, signal(hinted ? "few-values" : "few-values-unnamed", hinted ? 0.6 : 0.4)));
            bindings.put(id(table, column), taxonomyKey);
        }
    }

    /** "asset_class" stays as it is; "status" of assets becomes "asset_status", so value lists of tables differ. */
    static String valueListName(SchemaSnapshot.Table table, String column) {
        String singular = OntologyNames.singular(table.name());
        return column.toLowerCase(Locale.ROOT).startsWith(singular) ? column : singular + "_" + column;
    }

    private boolean hidden(String column) {
        return ColumnMeaning.hidden(column) || hiddenColumns.contains(column.toLowerCase(Locale.ROOT));
    }

    static String id(SchemaSnapshot.Table table, String column) {
        return (table.ref() + "|" + column).toLowerCase(Locale.ROOT);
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
