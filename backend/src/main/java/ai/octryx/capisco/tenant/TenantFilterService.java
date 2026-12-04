package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.dataset.service.SqlLexer;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/** Appends the tenant scope of the logged-in user to a query. One place for every path. */
@Service
public class TenantFilterService {

    private static final Logger log = LoggerFactory.getLogger(TenantFilterService.class);

    /**
     * When does the tenant filter take effect? The default is the safe one: whoever sets nothing
     * gets the separation.
     */
    public enum Mode {
        /** Default. If the query runs in the name of a logged-in user, that user's tenant scope applies. */
        AUTOMATIC,
        /**
         * Always filter. Without a logged-in user the query then returns nothing instead of
         * everything - for queries that may only ever run in the name of a user.
         */
        ALWAYS,
        /** Never filter. For evaluations across all tenants that are deliberately wanted that way. */
        OFF
    }

    private final TenantContextService tenants;
    private final SQLQueryModifier modifier;
    private final TenantBindingResolver tables;
    private final TenantSqlConditions conditions;

    @org.springframework.beans.factory.annotation.Autowired
    public TenantFilterService(TenantContextService tenants, SQLQueryModifier modifier,
                                  TenantBindingResolver tables) {
        this.tenants = tenants;
        this.modifier = modifier;
        this.tables = tables;
        this.conditions = new TenantSqlConditions(modifier);
    }

    /** Without a TenantBindingResolver: every query gets the condition on its own column. */
    public TenantFilterService(TenantContextService tenants, SQLQueryModifier modifier) {
        this(tenants, modifier, null);
    }

    /**
     * The entry point for every path that sends a query against a data source: page query as well
     * as workflow node.
     */
    public String apply(String sql, DataSource source, Mode mode) {
        refuseUndeclaredSource(sql, source, mode);
        String scoped = apply(sql,
                source != null ? source.getTenantColumn() : null,
                mode,
                source != null
                        ? TenantKeyKind.from(source.getTenantKeyKind(), source.getTenantKeyProperty())
                        : TenantKeyKind.DATA_ID,
                source);
        return ownRows(scoped, source, source != null ? source.getUserColumn() : null, mode);
    }

    /**
     * Value of {@code DataSource.tenantKeyKind} with which an administrator
     * declares that a source holds NO tenant data at all (reference data, a
     * catalogue) - the only way a source without tenant and user column may be
     * read by somebody who does not reach every tenant.
     */
    public static final String TENANT_FREE = "NO_TENANT";

    /** Is the source explicitly declared tenant-free? See {@link #TENANT_FREE}. */
    public static boolean isTenantFree(DataSource source) {
        return source != null && source.getTenantKeyKind() != null
                && TENANT_FREE.equalsIgnoreCase(source.getTenantKeyKind().trim());
    }

    /**
     * Set only by server code that pins the tenant in its own statement after checking it against
     * the caller's visible tenants.
     */
    private static final ThreadLocal<Boolean> CALLER_PINNED_TENANT = new ThreadLocal<>();

    /** Runs {@code call} with the undeclared-source refusal waived, because the caller pins an authorised tenant. */
    public static <T> T withCallerPinnedTenant(java.util.function.Supplier<T> call) {
        Boolean before = CALLER_PINNED_TENANT.get();
        CALLER_PINNED_TENANT.set(Boolean.TRUE);
        try {
            return call.get();
        } finally {
            if (before == null) CALLER_PINNED_TENANT.remove(); else CALLER_PINNED_TENANT.set(before);
        }
    }

    /** Fail closed on a source that declares neither tenant column, user column nor tenant-free. */
    void refuseUndeclaredSource(String sql, DataSource source, Mode mode) {
        if (sql == null || source == null || mode == Mode.OFF || Boolean.TRUE.equals(CALLER_PINNED_TENANT.get())) {
            return;
        }
        boolean hasTenantColumn = source.getTenantColumn() != null && !source.getTenantColumn().isBlank();
        boolean hasUserColumn = source.getUserColumn() != null && !source.getUserColumn().isBlank();
        if (hasTenantColumn || hasUserColumn || isTenantFree(source)) {
            return;
        }
        if (!tenants.restrictedCaller()) {
            return;
        }
        log.info("Source '{}' declares neither a tenant column, a user column nor tenant-free - refused",
                source.getName());
        throw new UnfilterableQueryException("The data source '" + source.getName()
                + "' declares no tenant column, so its rows cannot be limited to your tenants."
                + " An administrator has to set its tenant column, a user column or declare it tenant-free ("
                + TENANT_FREE + ").");
    }

    /**
     * The rows of the signed-in user only ({@code DataSource.userColumn}), on every table of the statement that
     * carries the user column - joins, subqueries, CTEs and set operations included (see {@link OwnRowsFilter}).
     */
    String ownRows(String sql, DataSource source, String userColumn, Mode mode) {
        if (sql == null || userColumn == null || userColumn.isBlank() || mode == Mode.OFF) {
            return sql;
        }
        TenantSqlConditions.checkIdentifier("The user column", userColumn);
        String username = tenants.getCurrentUsername();
        if (username != null && tenants.isCurrentUserAdmin()) {
            return sql;
        }
        // A backslash is escaped differently by ClickHouse and PostgreSQL - such a name matches nothing.
        String condition = username == null || username.indexOf('\\') >= 0
                ? " IN (NULL)"
                : " = '" + username.replace("'", "''") + "'";
        log.debug("User filter on {}: {}", userColumn, condition);
        return new OwnRowsFilter(modifier, tables).apply(sql, source, userColumn, condition);
    }

    public String apply(String sql, String tenantColumn) {
        return apply(sql, tenantColumn, Mode.AUTOMATIC);
    }

    public String apply(String sql, String tenantColumn, Mode mode) {
        return apply(sql, tenantColumn, mode, TenantKeyKind.DATA_ID);
    }

    /**
     * @param tenantColumn the column that carries the tenant in this data
     *        source; empty means the data source has no TenantBindingKind and
     *        is not filtered
     * @param keyKind in which number this column carries the tenant
     */
    public String apply(String sql, String tenantColumn, Mode mode, TenantKeyKind keyKind) {
        return apply(sql, tenantColumn, mode, keyKind, null);
    }

    /**
     * The condition goes on every table the statement reads: the top-level target through its WHERE as before, every
     * other table (joins, subqueries, CTE bodies, set-operation branches) wrapped in a filtered subquery. A statement
     * that cannot be read completely is refused for a restricted caller.
     */
    private String apply(String sql, String tenantColumn, Mode mode, TenantKeyKind keyKind,
                            DataSource source) {
        if (sql == null || tenantColumn == null || tenantColumn.isBlank() || mode == Mode.OFF) {
            return sql;
        }
        TenantSqlConditions.checkColumnName(tenantColumn);
        boolean strict = mode == Mode.ALWAYS || tenants.restrictedCaller();
        SqlTableRefs.Result read;
        try {
            read = SqlTableRefs.read(sql, source != null
                    && SqlLexer.backslashDialect(source.getDriverClass(), source.getConnectionUrl()));
        } catch (SqlLexer.UnreadableSqlException unreadable) {
            if (!strict && tenants.dataAccess() == TenantContextService.DataAccess.ALL) return sql;
            throw new UnfilterableQueryException("This query cannot be read completely ("
                    + unreadable.getMessage() + "), so the tenant condition cannot be placed on every table.");
        }
        // A set operation on the top level has no single WHERE: every branch's tables are wrapped instead.
        SQLQueryModifier.TenantTarget target = read.topLevelSetOperation() ? null : modifier.target(sql);
        if (target == null && read.refs().isEmpty()) {
            // No table at all, so there is nowhere to hang the condition.
            if (tenants.dataAccess() == TenantContextService.DataAccess.ALL) {
                log.debug("Query without a table - unrestricted caller, unchanged");
                return sql;
            }
            throw new UnfilterableQueryException(
                    "This query reads no table on its top level, so the tenant condition"
                    + " cannot be placed - and a query that cannot be filtered is not run."
                    + " Put the table into the top-level FROM instead of into a subquery.");
        }
        TenantBinding top = target == null ? null : decided(bindingFor(source, target.table(), tenantColumn), target.table(), strict);
        java.util.Map<SqlTableRefs.Ref, TenantBinding> wrapped = new java.util.LinkedHashMap<>();
        boolean topSeen = false;
        for (SqlTableRefs.Ref ref : read.refs()) {
            if (ref.function()) {
                if (strict && !HARMLESS_FUNCTIONS.contains(ref.name().toLowerCase(java.util.Locale.ROOT))) {
                    throw new UnfilterableQueryException("The table function '" + ref.name() + "' cannot be limited"
                            + " to your tenants, so this query is not run.");
                }
                continue;
            }
            if (ref.cte()) continue;
            if (!topSeen && target != null && ref.depth() == 0 && ref.name().equals(target.table())) {
                topSeen = true;   // the top-level target keeps its WHERE condition
                continue;
            }
            TenantBinding binding = decided(bindingFor(source, ref.name(), tenantColumn), ref.name(), strict);
            if (binding != null) wrapped.put(ref, binding);
        }
        if (top == null && wrapped.isEmpty()) return sql;

        java.util.Map<TenantKeyKind, Visible> visible = new java.util.HashMap<>();
        java.util.List<TenantBinding> all = new java.util.ArrayList<>(wrapped.values());
        if (top != null) all.add(top);
        for (TenantBinding b : all) {
            TenantKeyKind kind = effectiveKind(b, keyKind);
            if (!visible.containsKey(kind)) visible.put(kind, visible(kind, mode));
            if (visible.get(kind) == null) return sql;   // admin without a tenant, or no user outside ALWAYS
        }
        String out = TenantRefWrapper.wrap(sql, wrapped, b -> visible.get(effectiveKind(b, keyKind)), tenantColumn);
        if (top == null) return out;
        Visible v = visible.get(effectiveKind(top, keyKind));
        return conditions.buildCondition(out, modifier.target(out), top, tenantColumn, v.values(),
                v.global() && top.globalRows());
    }

    /** Table functions that only produce rows and read nothing; every other one is refused for a restricted caller. */
    static final Set<String> HARMLESS_FUNCTIONS = Set.of("unnest", "generate_series", "numbers", "numbers_mt",
            "zeros", "zeros_mt", "values");

    /** The values a tenant column may hold; {@code global} false where global rows never count (ALWAYS, no user). */
    record Visible(String values, boolean global) { }

    private TenantBinding bindingFor(DataSource source, String table, String tenantColumn) {
        return tables != null ? tables.bindingFor(source, table, tenantColumn) : TenantBinding.ownColumn(tenantColumn);
    }

    /** The binding that needs a condition, null when none does; an unresolved table under strict scope is refused. */
    private TenantBinding decided(TenantBinding binding, String table, boolean strict) {
        if (binding.bindingKind() == TenantBindingKind.NO_TENANT) {
            log.debug("Table {} is configured as tenant-free - no tenant condition", table);
            return null;
        }
        if (binding.bindingKind() == TenantBindingKind.UNRESOLVED) {
            if (strict) {
                throw new UnresolvedTenantBindingException("For the table '" + table
                        + "' has no configured relation to the tenant. This query may"
                        + " only run tenant-separated and is therefore refused - please add a rule"
                        + " for the table on the data source.");
            }
            log.debug("Table {} without a configured TenantBindingKind - no tenant condition", table);
            return null;
        }
        return binding;
    }

    /** The parent record can carry the tenant under a different key kind than the source's business tables. */
    private static TenantKeyKind effectiveKind(TenantBinding binding, TenantKeyKind keyKind) {
        return binding.bindingKind() == TenantBindingKind.PARENT_ROW ? parentKeyKind(binding.rule(), keyKind) : keyKind;
    }

    /** What the caller may see in that key kind; null means the statement stays unchanged. */
    private Visible visible(TenantKeyKind kind, Mode mode) {
        Optional<Set<String>> visible;
        try {
            visible = tenants.visibleTenantKeys(kind);
        } catch (NoTenantException withoutTenant) {
            // LOGGED IN, but without a tenant: that user may see nothing.
            log.info("User without a tenant - the query is refused: {}", withoutTenant.getMessage());
            throw withoutTenant;
        } catch (org.springframework.security.access.AccessDeniedException withoutUser) {
            // No logged-in user (schedule, queue, batch): ALWAYS returns nothing, AUTOMATIC everything.
            if (mode == Mode.ALWAYS) {
                log.info("No signed-in user and mode ALWAYS - the query returns nothing");
                return new Visible("NULL", false);
            }
            return null;
        }
        if (visible.isEmpty()) {
            return null;                        // ADMIN without a tenant of their own
        }
        String values = visible.get().stream()
                .map(w -> "'" + w.replace("'", "''") + "'")
                .collect(Collectors.joining(", "));
        // Not a single tenant with a stored data id: "IN (NULL)", show nothing.
        return values.isEmpty() ? new Visible("NULL", true) : new Visible(values, true);
    }

    /** The key kind of the parent record; without its own setting that of the data source. */
    private static TenantKeyKind parentKeyKind(TenantTableRule rule,
                                                     TenantKeyKind ofTheSource) {
        if (rule == null || rule.getParentKeyKind() == null) {
            return ofTheSource;
        }
        return TenantKeyKind.from(rule.getParentKeyKind(), rule.getParentKeyProperty());
    }

    /**
     * The mode that applies to the running flow - taken ONLY from the execution context the engine
     * fills ({@code _context.tenantFilter}). Never from the plain variables.
     */
    public static Mode modeFromVariables(java.util.Map<String, Object> variables) {
        if (variables == null) {
            return Mode.AUTOMATIC;
        }
        Object value = variables.get("_context") instanceof java.util.Map<?, ?> ctx
                ? ctx.get("tenantFilter") : null;
        return modeFrom(value);
    }

    /**
     * The mode for one node: the flow's mode from the context, tightened - and only tightened - by
     * a {@code tenantFilter} set in the node's stored configuration.
     */
    public static Mode modeFor(java.util.Map<String, Object> configuration,
                               java.util.Map<String, Object> variables) {
        Mode flow = modeFromVariables(variables);
        Object configured = configuration != null ? configuration.get("tenantFilter") : null;
        if (configured == null || String.valueOf(configured).isBlank()) {
            return flow;
        }
        Mode node = modeFrom(configured);
        return strictness(node) > strictness(flow) ? node : flow;
    }

    /** OFF &lt; AUTOMATIC &lt; ALWAYS - how much a mode restricts. */
    private static int strictness(Mode mode) {
        return switch (mode) {
            case OFF -> 0;
            case AUTOMATIC -> 1;
            case ALWAYS -> 2;
        };
    }

    /** Read out of the node configuration; unknown values count as the default. */
    public static Mode modeFrom(Object value) {
        if (value == null) return Mode.AUTOMATIC;
        try {
            return Mode.valueOf(String.valueOf(value).trim().toUpperCase());
        } catch (IllegalArgumentException unknown) {
            log.warn("Unknown tenant filter mode '{}' - AUTOMATIC applies", value);
            return Mode.AUTOMATIC;
        }
    }
}
