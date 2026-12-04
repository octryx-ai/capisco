package ai.octryx.capisco.tenant;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.BiFunction;
import java.util.function.Function;

/**
 * Replaces table references by filtered subqueries: {@code orders o} becomes
 * {@code (SELECT * FROM orders AS capisco_ts_1 WHERE capisco_ts_1.tenant_id IN (...)) o}. The alias stays, so the
 * rest of the statement reads the same columns.
 */
final class TenantRefWrapper {

    static final String INNER_ALIAS = "capisco_ts_";

    private record Edit(int start, int end, String text) { }

    private TenantRefWrapper() {
    }

    static String wrap(String sql, Map<SqlTableRefs.Ref, TenantBinding> refs,
                       Function<TenantBinding, TenantFilterService.Visible> visible, String defaultColumn) {
        return wrapEach(sql, refs.keySet(), INNER_ALIAS, (ref, prefix) -> {
            TenantBinding binding = refs.get(ref);
            TenantFilterService.Visible v = visible.apply(binding);
            return TenantSqlConditions.conditionFor(binding, prefix, defaultColumn, v.values(),
                    v.global() && binding.globalRows());
        });
    }

    /** Wraps every reference with the condition built for it; the condition gets the inner alias plus a dot. */
    static String wrapEach(String sql, Collection<SqlTableRefs.Ref> refs, String innerAlias,
                           BiFunction<SqlTableRefs.Ref, String, String> condition) {
        if (refs.isEmpty()) return sql;
        List<Edit> edits = new ArrayList<>();
        int n = 0;
        for (SqlTableRefs.Ref ref : refs) {
            String inner = innerAlias + (++n);
            String text = "(SELECT * FROM " + ref.name() + " AS " + inner + (ref.fin() ? " FINAL" : "")
                    + " WHERE " + condition.apply(ref, inner + ".") + ")" + (ref.alias() == null ? " " + ref.bareName() : "");
            edits.add(new Edit(ref.start(), ref.replaceEnd(), text));
            if (ref.laterFinal() != null) {
                edits.add(new Edit(ref.laterFinal()[0], ref.laterFinal()[1], ""));
            }
        }
        edits.sort(Comparator.comparingInt(Edit::start).reversed());
        StringBuilder out = new StringBuilder(sql);
        for (Edit edit : edits) {
            out.replace(edit.start(), edit.end(), edit.text());
        }
        return out.toString();
    }
}
