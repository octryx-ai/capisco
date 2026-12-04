package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.regex.Pattern;

/** Builds and appends the tenant conditions for {@link TenantFilterService}. */
final class TenantSqlConditions {

    private static final Logger log = LoggerFactory.getLogger(TenantFilterService.class);

    private final SQLQueryModifier modifier;

    TenantSqlConditions(SQLQueryModifier modifier) {
        this.modifier = modifier;
    }

    /** Builds the condition that fits the case of the table and appends it. */
    String buildCondition(String sql, SQLQueryModifier.TenantTarget target,
                                  TenantBinding bindingFor, String defaultColumn, String values,
                                  boolean globalRows) {
        String prefix = bindingFor.bindingKind() == TenantBindingKind.PARENT_ROW
                ? target.prefix() : modifier.tablePrefix(sql);
        String condition = conditionFor(bindingFor, prefix, defaultColumn, values, globalRows);
        log.debug("Tenant filter: {}", condition);
        return modifier.injectRlsClauses(sql, List.of(condition));
    }

    /** The tenant condition for one table reached under {@code prefix} (an alias with its dot). */
    static String conditionFor(TenantBinding bindingFor, String prefix, String defaultColumn, String values,
                               boolean globalRows) {
        if (bindingFor.bindingKind() == TenantBindingKind.PARENT_ROW) {
            return parentCondition(prefix, bindingFor.rule(), defaultColumn, values, globalRows);
        }
        checkColumnName(bindingFor.column());
        return tenantComparison(prefix + bindingFor.column(), values, globalRows);
    }

    /** Alias of the parent record in the generated condition. */
    private static final String PARENT_ALIAS = "tenantref_";

    /** The tenant condition over the parent record, as EXISTS so the row count of the query stays unchanged. */
    private static String parentCondition(String prefix, TenantTableRule rule, String defaultColumn,
                                          String values, boolean globalRows) {
        String own = rule.getLocalColumn();
        String parentTable = rule.getParentTable();
        String parentKey = rule.getParentKeyColumn();
        // Without its own setting the parent record carries the tenant the way
        // the data source says - the normal case, because the parent table is
        // precisely the one that has the column.
        String parentTenantColumn = rule.getParentTenantColumn() != null
                ? rule.getParentTenantColumn() : defaultColumn;
        checkIdentifier("The column pointing at the parent record", own);
        checkIdentifier("The parent table", parentTable);
        checkIdentifier("The key of the parent record", parentKey);
        checkIdentifier("The tenant column of the parent record", parentTenantColumn);

        // The tenant comparison ON THE PARENT RECORD.
        String comparison = tenantComparison(PARENT_ALIAS + "." + parentTenantColumn, values, globalRows);
        StringBuilder condition = new StringBuilder("EXISTS (SELECT 1 FROM ")
                .append(parentTable).append(" ").append(PARENT_ALIAS)
                .append(" WHERE ").append(PARENT_ALIAS).append(".").append(parentKey)
                .append(" = ").append(prefix).append(own)
                .append(" AND ").append(comparison);
        if (rule.getParentFilterColumn() != null && rule.getParentFilterValue() != null) {
            checkIdentifier("The extra condition of the parent record", rule.getParentFilterColumn());
            condition.append(" AND ").append(PARENT_ALIAS).append(".")
                    .append(rule.getParentFilterColumn())
                    .append(" = '").append(rule.getParentFilterValue().replace("'", "''"))
                    .append("'");
        }
        condition.append(")");
        return condition.toString();
    }

    /** What passes as a column name - everything else would be part of the statement. */
    private static final Pattern COLUMN_NAME = Pattern.compile("[A-Za-z_][A-Za-z0-9_$]*");

    /** Column names are inlined into the statement (they cannot be parameters), so they must be plain identifiers. */
    static void checkColumnName(String column) {
        checkIdentifier("The tenant column", column);
    }

    /** The same for the names out of a table rule. */
    static void checkIdentifier(String previous, String value) {
        if (value == null || !COLUMN_NAME.matcher(value).matches()) {
            throw new IllegalStateException(previous + " '" + value
                    + "' is not a valid identifier - please correct it on the data source.");
        }
    }

    /** The comparison on the tenant column; the parentheses keep an OR with global rows from leaking past AND. */
    private static String tenantComparison(String expression, String values, boolean globalRows) {
        String inClause = expression + " IN (" + values + ")";
        return globalRows ? "(" + expression + " IS NULL OR " + inClause + ")" : inClause;
    }
}
