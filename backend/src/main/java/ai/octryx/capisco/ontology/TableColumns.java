package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.*;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * The columns a dataset created for one table must list: those every element of the model on that table reads, so
 * two time events on one table (by different objects) can share the dataset the first one creates.
 */
final class TableColumns {

    private TableColumns() {
    }

    /** {@code own} first, then the columns of the model's other types, time events and link tables on the table. */
    static List<ObjectProperty> needed(OntologyModel model, String dataSource, String table, List<ObjectProperty> own) {
        Map<String, ObjectProperty> out = new LinkedHashMap<>();
        own.forEach(p -> add(out, p));
        if (table == null) return List.copyOf(out.values());
        for (ObjectType t : model.objectTypes())
            if (same(t.dataSourceName(), t.table(), dataSource, table)) t.properties().forEach(p -> add(out, p));
        for (TimeEvent e : model.timeEvents())
            if (same(e.dataSourceName(), e.table(), dataSource, table))
                of(e.timeColumn(), e.objectColumn(), e.titleColumn()).forEach(p -> add(out, p));
        for (RelationType r : model.relations()) {
            String source = model.type(r.sourceType()).map(ObjectType::dataSourceName).orElse(null);
            if (r.manyToMany() && same(source, r.linkTable(), dataSource, table))
                of(r.linkSourceColumn(), r.linkTargetColumn()).forEach(p -> add(out, p));
        }
        return List.copyOf(out.values());
    }

    /** Plain text columns by name, blanks left out. */
    static List<ObjectProperty> of(String... names) {
        List<ObjectProperty> out = new ArrayList<>();
        Arrays.stream(names).filter(n -> n != null && !n.isBlank())
                .forEach(n -> out.add(new ObjectProperty(n, OntologyNames.label(n), PropertyKind.TEXT, true, null)));
        return out;
    }

    private static boolean same(String source, String table, String wantedSource, String wantedTable) {
        return table != null && table.equalsIgnoreCase(wantedTable)
                && (source == null || wantedSource == null || source.equals(wantedSource));
    }

    private static void add(Map<String, ObjectProperty> out, ObjectProperty p) {
        if (p != null && p.column() != null) out.putIfAbsent(p.column().toLowerCase(Locale.ROOT), p);
    }
}
