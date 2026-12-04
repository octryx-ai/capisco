package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Answers the one question that comes before every tenant condition: how does THIS table reach its
 * tenant?
 */
@Service
public class TenantBindingResolver {

    private static final Logger log = LoggerFactory.getLogger(TenantBindingResolver.class);

    private final DirectQueryService direct;
    private final TenantTableRuleRepository rules;

    /** Cached catalog answers per datasource/table/column. */
    private final Map<String, Boolean> columnCache = new ConcurrentHashMap<>();

    /** The same for the question whether the column allows {@code NULL}. */
    private final Map<String, Boolean> nullableCache = new ConcurrentHashMap<>();

    /** Cached rules per datasource, table name in lower case. */
    private final Map<Long, Map<String, TenantTableRule>> ruleCache = new ConcurrentHashMap<>();

    /**
     * Tables that ran through unresolved - per datasource. The counterpart to the warning in the
     * log: a line that rushes past once at startup is not a work list.
     */
    private final Map<Long, Map<String, String>> unresolved = new ConcurrentHashMap<>();

    /**
     * Tables that ran WITH a tenant condition on a column of their own, without "empty column means
     * global" being configured - per datasource, table name in lower case mapped to the column that
     * was used.
     */
    private final Map<Long, Map<String, String>> filteredTables = new ConcurrentHashMap<>();

    /**
     * The path used in operation. Explicitly annotated because there is a second
     * constructor - without the annotation Spring looks for a no-arg one and
     * finds none.
     */
    @org.springframework.beans.factory.annotation.Autowired
    public TenantBindingResolver(DirectQueryService direct, TenantTableRuleRepository rules) {
        this.direct = direct;
        this.rules = rules;
    }

    /** Without the rule set: the catalog alone decides (for narrow tests). */
    public TenantBindingResolver(DirectQueryService direct) {
        this(direct, null);
    }

    // ------------------------------------------------------------- Binding

    /** How this table reaches its tenant. The order is deliberate: the rule first , then the catalog. */
    public TenantBinding bindingFor(DataSource source, String table, String defaultColumn) {
        // Subquery at the top level: the catalog does not know which tables lie underneath.
        if (table == null || table.isBlank()) {
            return TenantBinding.ownColumn(defaultColumn);
        }
        String shortName = shortName(table);
        if (shortName == null) {
            return TenantBinding.ownColumn(defaultColumn);
        }

        TenantTableRule rule = rule(source, shortName).orElse(null);
        if (rule != null) {
            return switch (rule.getBindingKind()) {
                case NO_TENANT -> TenantBinding.withoutTenant(rule);
                case PARENT_ROW -> isComplete(rule)
                        ? TenantBinding.parentRow(rule)
                        // Half a rule: a parent path without a parent table or
                        // without a key cannot be built. Do NOT let it through
                        // silently - that would be the same gap under a new name.
                        : TenantBinding.unresolved();
                case OWN_COLUMN -> {
                    String column = rule.getLocalColumn() != null
                            ? rule.getLocalColumn() : defaultColumn;
                    // Only if the rule does not already say "global" - otherwise
                    // there is nothing to report.
                    if (!rule.isGlobalRows()) {
                        rememberFiltered(source, shortName, column);
                    }
                    yield TenantBinding.ownColumn(column, rule);
                }
                case UNRESOLVED -> TenantBinding.unresolved();
            };
        }

        // No rule: the catalog decides as before.
        Boolean hasIt = hasColumn(source, shortName, defaultColumn);
        if (Boolean.FALSE.equals(hasIt)) {
            rememberUnresolved(source, shortName, defaultColumn);
            return TenantBinding.unresolved();
        }
        rememberFiltered(source, shortName, defaultColumn);
        return TenantBinding.ownColumn(defaultColumn);
    }

    /**
     * This table ran with a tenant condition on a column of its own - pure
     * bookkeeping in memory, no database round.
     */
    private void rememberFiltered(DataSource source, String shortName, String column) {
        if (source == null || source.getId() == null || column == null || column.isBlank()) {
            return;
        }
        filteredTables.computeIfAbsent(source.getId(), id -> new ConcurrentHashMap<>())
                .putIfAbsent(shortName.toLowerCase(), column);
    }

    /** A parent rule without table, key or own column does not carry. */
    private static boolean isComplete(TenantTableRule rule) {
        return rule.getParentTable() != null
                && rule.getParentKeyColumn() != null
                && rule.getLocalColumn() != null;
    }

    private Optional<TenantTableRule> rule(DataSource source, String shortName) {
        if (rules == null || source == null || source.getId() == null) {
            return Optional.empty();
        }
        Map<String, TenantTableRule> perTable = ruleCache.computeIfAbsent(source.getId(),
                id -> {
                    Map<String, TenantTableRule> loaded = new ConcurrentHashMap<>();
                    for (TenantTableRule r : rules.findByDatasourceIdOrderByTableNameAsc(id)) {
                        if (r.getTableName() != null) {
                            loaded.put(r.getTableName().toLowerCase(), r);
                        }
                    }
                    return loaded;
                });
        return Optional.ofNullable(perTable.get(shortName.toLowerCase()));
    }

    /** Forgets everything cached for a datasource. Called when the rules are maintained. */
    public void forget(Long datasourceId) {
        if (datasourceId == null) {
            ruleCache.clear();
            unresolved.clear();
            filteredTables.clear();
            columnCache.clear();
            nullableCache.clear();
            return;
        }
        ruleCache.remove(datasourceId);
        unresolved.remove(datasourceId);
        filteredTables.remove(datasourceId);
        columnCache.keySet().removeIf(key -> key.startsWith(datasourceId + "|"));
        nullableCache.keySet().removeIf(key -> key.startsWith(datasourceId + "|"));
    }

    /**
     * The tables of this datasource that ran through unresolved - table name
     * mapped to the column that was missing.
     */
    public Map<String, String> unresolvedTables(Long datasourceId) {
        if (datasourceId == null) {
            return Map.of();
        }
        return Map.copyOf(unresolved.getOrDefault(datasourceId, Map.of()));
    }

    /** A table whose empty tenant rows are currently dropping out of the filter. */
    public record GlobalRowCandidate(String table, String column, long rows) { }

    /**
     * Which of the tables that were read have rows with an empty tenant. This is the answer to "who
     * tells me WHERE global rows are".
     */
    public List<GlobalRowCandidate> globalRowCandidates(DataSource source) {
        if (source == null || source.getId() == null) {
            return List.of();
        }
        Map<String, String> perSource = filteredTables.get(source.getId());
        if (perSource == null || perSource.isEmpty()) {
            return List.of();
        }

        List<GlobalRowCandidate> hits = new java.util.ArrayList<>();
        for (Map.Entry<String, String> entry : perSource.entrySet()) {
            String table = entry.getKey();
            String column = entry.getValue();

            // NOT NULL: an empty tenant row is structurally impossible there.
            // The catalog answers that from the cache, without a second round.
            if (Boolean.FALSE.equals(isNullable(source, table, column))) {
                continue;
            }
            countEmptyRows(source, table, column)
                    .filter(number -> number > 0)
                    .ifPresent(number -> hits.add(new GlobalRowCandidate(table, column, number)));
        }
        // The biggest first - that is where the decision is most urgent.
        hits.sort(java.util.Comparator
                .comparingLong(GlobalRowCandidate::rows).reversed()
                .thenComparing(GlobalRowCandidate::table));
        return List.copyOf(hits);
    }

    /** How many rows of this table leave the tenant column empty. */
    private Optional<Long> countEmptyRows(DataSource source, String table, String column) {
        if (!table.matches(TenantTableRule.IDENTIFIER)
                || !column.matches(TenantTableRule.IDENTIFIER)) {
            log.debug("Table '{}' or column '{}' does not fit the name pattern - not counted",
                    table, column);
            return Optional.empty();
        }
        try {
            List<Map<String, Object>> rows = direct.query(source,
                    "SELECT count(*) AS n FROM " + table + " WHERE " + column + " IS NULL");
            Object count = rows != null && !rows.isEmpty()
                    ? rows.get(0).values().iterator().next() : null;
            return count instanceof Number number ? Optional.of(number.longValue()) : Optional.empty();
        } catch (Exception notReadable) {
            // A table that happens to be unreadable must not prevent the answer
            // about the others.
            log.debug("Empty tenant rows in '{}' of data source {} not countable: {}",
                    table, source.getId(), notReadable.getMessage());
            return Optional.empty();
        }
    }

    private void rememberUnresolved(DataSource source, String shortName, String column) {
        if (source == null || source.getId() == null) {
            return;
        }
        Map<String, String> perSource = unresolved.computeIfAbsent(source.getId(),
                id -> new ConcurrentHashMap<>());
        if (perSource.put(shortName.toLowerCase(), column) == null) {
            // Say it ONCE per table, not on every query: from here on something runs WITHOUT a
            // tenant condition.
            log.warn("Table '{}' of data source {} has no column '{}' and has no"
                            + " configured rule - accesses to it run without a tenant condition."
                            + " Please decide this on the data source.",
                    shortName, source.getName(), column);
        }
    }

    // -------------------------------------------------------------- Catalog

    /**
     * @param table table name, with or without schema ("schema.table")
     * @return {@code true}/{@code false} when the catalog says so, otherwise
     *         {@code null} for "cannot be determined"
     */
    public Boolean hasColumn(DataSource source, String table, String column) {
        if (source == null || source.getId() == null
                || table == null || table.isBlank()
                || column == null || column.isBlank()) {
            return null;
        }
        // Scylla/Cassandra has no information_schema catalog. Nothing is written
        // there anyway (DirectQueryService refuses it).
        if (direct.isScylla(source)) {
            return null;
        }

        String shortName = shortName(table);
        if (shortName == null) {
            return null;
        }

        String key = source.getId() + "|" + shortName.toLowerCase() + "|" + column.toLowerCase();
        Boolean known = columnCache.get(key);
        if (known != null) {
            return known;
        }
        try {
            // Asked without the schema on purpose: a wrongly guessed schema is more dangerous than the imprecision.
            List<Map<String, Object>> rows = direct.query(source,
                    "SELECT count(*) AS n FROM information_schema.columns"
                            + " WHERE lower(table_name) = ? AND lower(column_name) = ?",
                    shortName.toLowerCase(), column.toLowerCase());
            Object count = rows != null && !rows.isEmpty()
                    ? rows.get(0).values().iterator().next() : null;
            boolean present = count instanceof Number number && number.longValue() > 0;
            columnCache.put(key, present);
            return present;
        } catch (Exception notReadable) {
            log.debug("Catalogue of data source {} not readable ({}) - '{}' counts as unknown",
                    source.getId(), notReadable.getMessage(), shortName);
            return null;
        }
    }

    /** Does this column allow {@code NULL} at all? */
    public Boolean isNullable(DataSource source, String table, String column) {
        if (source == null || source.getId() == null
                || table == null || table.isBlank()
                || column == null || column.isBlank()
                || direct.isScylla(source)) {
            return null;
        }
        String shortName = shortName(table);
        if (shortName == null) {
            return null;
        }
        String key = source.getId() + "|" + shortName.toLowerCase() + "|" + column.toLowerCase();
        Boolean known = nullableCache.get(key);
        if (known != null) {
            return known;
        }
        try {
            List<Map<String, Object>> rows = direct.query(source,
                    "SELECT count(*) AS n FROM information_schema.columns"
                            + " WHERE lower(table_name) = ? AND lower(column_name) = ?"
                            + " AND is_nullable = 'YES'",
                    shortName.toLowerCase(), column.toLowerCase());
            Object count = rows != null && !rows.isEmpty()
                    ? rows.get(0).values().iterator().next() : null;
            boolean allowsNull = count instanceof Number number && number.longValue() > 0;
            nullableCache.put(key, allowsNull);
            return allowsNull;
        } catch (Exception notReadable) {
            log.debug("Catalogue of data source {} not readable ({}) - nullability of '{}.{}'"
                    + " counts as unknown", source.getId(), notReadable.getMessage(), shortName, column);
            return null;
        }
    }

    /** Table name without schema and quotes, or null if unusable. */
    private static String shortName(String table) {
        String unquoted = table.replace("\"", "").trim();
        int dot = unquoted.lastIndexOf('.');
        String shortName = dot >= 0 ? unquoted.substring(dot + 1) : unquoted;
        return shortName.matches(TenantTableRule.IDENTIFIER) ? shortName : null;
    }
}
