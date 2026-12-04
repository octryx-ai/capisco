package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.dataset.service.SqlLexer;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * The user condition ({@code DataSource.userColumn}) on every table of a statement that carries the user column: the
 * top-level target through its WHERE, every other table (joins, subqueries, CTE bodies, set-operation branches) wrapped
 * in a filtered subquery. A statement that cannot be read, or where no table takes the condition, is refused.
 */
final class OwnRowsFilter {

    static final String INNER_ALIAS = "capisco_us_";

    private final SQLQueryModifier modifier;
    private final TenantBindingResolver tables;

    OwnRowsFilter(SQLQueryModifier modifier, TenantBindingResolver tables) {
        this.modifier = modifier;
        this.tables = tables;
    }

    /** {@code condition} is the comparison that follows the qualified column, e.g. {@code = 'name'}. */
    String apply(String sql, DataSource source, String userColumn, String condition) {
        SqlTableRefs.Result read;
        try {
            read = SqlTableRefs.read(sql, source != null
                    && SqlLexer.backslashDialect(source.getDriverClass(), source.getConnectionUrl()));
        } catch (SqlLexer.UnreadableSqlException unreadable) {
            throw new UnfilterableQueryException("This query cannot be read completely (" + unreadable.getMessage()
                    + "), so the user condition cannot be placed on every table.");
        }
        SQLQueryModifier.TenantTarget target = read.topLevelSetOperation() ? null : modifier.target(sql);
        boolean onTop = target != null && carries(source, target.table(), userColumn);
        List<SqlTableRefs.Ref> wrapped = new ArrayList<>();
        boolean topSeen = false;
        for (SqlTableRefs.Ref ref : read.refs()) {
            if (ref.function()) {
                if (!TenantFilterService.HARMLESS_FUNCTIONS.contains(ref.name().toLowerCase(Locale.ROOT))) {
                    throw new UnfilterableQueryException("The table function '" + ref.name()
                            + "' cannot be limited to your own rows, so this query is not run.");
                }
                continue;
            }
            if (ref.cte()) continue;
            if (!topSeen && target != null && ref.depth() == 0 && ref.name().equals(target.table())) {
                topSeen = true;
                continue;
            }
            if (carries(source, ref.name(), userColumn)) wrapped.add(ref);
        }
        if (!onTop && wrapped.isEmpty()) {
            throw new UnfilterableQueryException("No table of this query carries the user column '" + userColumn
                    + "', so the user condition cannot be placed - and a query that cannot be filtered is not run.");
        }
        String out = TenantRefWrapper.wrapEach(sql, wrapped, INNER_ALIAS, (ref, prefix) -> prefix + userColumn + condition);
        return onTop ? modifier.injectRlsClauses(out, List.of(modifier.tablePrefix(out) + userColumn + condition)) : out;
    }

    /** Does the table carry the user column? Unknown counts as yes: a wrong guess fails the query instead of leaking. */
    private boolean carries(DataSource source, String table, String userColumn) {
        return tables == null || !Boolean.FALSE.equals(tables.hasColumn(source, table, userColumn));
    }
}
