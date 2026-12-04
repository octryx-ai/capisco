package ai.octryx.capisco.privacy;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** The masks of a statement's result columns: its lineage over the source decisions, then the page's declarations. */
final class LineageColumnMasks implements PersonalDataMasking.ColumnMasks {

    private final SqlLineage.Result lineage;
    private final PageDeclarations page;
    /** Every decided column name of the sources: its type, or empty for "not personal" (BY_KEY looks keys up here). */
    private final Map<String, Optional<MaskType>> byName = new HashMap<>();

    LineageColumnMasks(SqlLineage.Result lineage, PageDeclarations page, List<SqlLineage.Classified> decided) {
        this.lineage = lineage;
        this.page = page == null ? PageDeclarations.none() : page;
        for (SqlLineage.Classified c : decided) {
            String n = SqlLineage.normal(c.column());
            Optional<MaskType> t = Optional.ofNullable(c.type());
            byName.merge(n, t, (a, b) -> a.isEmpty() ? b : b.isEmpty() || a.equals(b) ? a : Optional.of(MaskType.FULL));
        }
    }

    @Override
    public MaskType typeOf(String column) {
        String n = SqlLineage.normal(column);
        MaskType t = lineage.byName().get(n);
        if (t != null) {
            if (!lineage.computed().contains(n)) {
                return t; // a direct reference: the source decision stands
            }
            if (page.notPersonal().contains(n)) {
                return null;
            }
            return page.byKey().containsKey(n) ? MaskType.FULL : page.masked().getOrDefault(n, t);
        }
        if (lineage.maskUnnamed() && !lineage.named().contains(n)) {
            return page.notPersonal().contains(n) ? null : page.masked().getOrDefault(n, MaskType.FULL);
        }
        return page.masked().get(n);
    }

    @Override
    public boolean perRow(String column) {
        String n = SqlLineage.normal(column);
        // only where the lineage would mask the column fully: a "value" of another statement stays as it is
        return page.byKey().containsKey(n) && !page.notPersonal().contains(n)
                && (lineage.computed().contains(n)
                || (!lineage.byName().containsKey(n) && lineage.maskUnnamed() && !lineage.named().contains(n)));
    }

    @Override
    public MaskType typeOf(String column, Map<String, Object> row) {
        if (!perRow(column)) {
            return typeOf(column);
        }
        PageDeclarations.ByKey k = page.byKey().get(SqlLineage.normal(column));
        Object key = row == null ? null : row.get(k.keyColumn());
        if (key == null) {
            for (Map.Entry<String, Object> e : row == null ? Map.<String, Object>of().entrySet() : row.entrySet()) {
                if (SqlLineage.normal(e.getKey()).equals(k.keyColumn())) {
                    key = e.getValue();
                }
            }
        }
        if (key == null) {
            return MaskType.FULL;
        }
        String name = SqlLineage.normal(String.valueOf(key));
        Optional<MaskType> t = byName.get(SqlLineage.normal(k.keyPrefix() + name));
        if (t == null) {
            t = byName.get(name);
        }
        return t == null ? MaskType.FULL : t.orElse(null); // nobody decided on this key: masked fully
    }
}
