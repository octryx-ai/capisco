package ai.octryx.capisco.housekeeping;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Authoring retention rules for external databases; everything dangerous is checked when a rule is saved.
 * Identifiers must be plain, the condition is validated as a query, and the clause is counted once before storing.
 */
@Service
public class DatasetRetentionService {

    private static final java.util.regex.Pattern PLAIN_IDENTIFIER =
            java.util.regex.Pattern.compile("[A-Za-z_][A-Za-z0-9_]*(\\.[A-Za-z_][A-Za-z0-9_]*)?");

    private final DatasetRetentionRepository rules;
    private final DataSourceRepository dataSources;
    private final DirectQueryService queries;
    private final DatasetQueryService barrier;

    public DatasetRetentionService(DatasetRetentionRepository rules,
                                   DataSourceRepository dataSources,
                                   DirectQueryService queries,
                                   DatasetQueryService barrier) {
        this.rules = rules;
        this.dataSources = dataSources;
        this.queries = queries;
        this.barrier = barrier;
    }

    /** Every authored rule, as a housekeeping rule the runner can treat like any other. */
    @Transactional(readOnly = true)
    public List<HousekeepingRule> asRules() {
        List<HousekeepingRule> out = new ArrayList<>();
        for (DatasetRetentionRule rule : rules.findAllByOrderByNameAsc()) {
            DataSource ds = dataSources.findById(rule.getDataSourceId()).orElse(null);
            out.add(new DatasetHousekeepingRule(rule, ds, queries));
        }
        return out;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> list() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (DatasetRetentionRule rule : rules.findAllByOrderByNameAsc()) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("uuid", rule.getUuid());
            row.put("name", rule.getName());
            row.put("description", rule.getDescription());
            row.put("dataSourceId", rule.getDataSourceId());
            row.put("dataSourceName", dataSources.findById(rule.getDataSourceId())
                    .map(DataSource::getName).orElse(null));
            row.put("tableName", rule.getTableName());
            row.put("timeColumn", rule.getTimeColumn());
            row.put("keepDays", rule.getKeepDays());
            row.put("condition", rule.getCondition());
            row.put("enabled", rule.isEnabled());
            row.put("dryRun", rule.isDryRun());
            row.put("updatedAt", rule.getUpdatedAt());
            row.put("updatedBy", rule.getUpdatedBy());
            out.add(row);
        }
        return out;
    }

    /**
     * Create or update, refusing anything that cannot be shown to work first.
     */
    @Transactional
    public Map<String, Object> save(Map<String, Object> body, String actor) {
        String uuid = text(body.get("uuid"));
        DatasetRetentionRule rule = uuid == null ? null : rules.findByUuid(uuid).orElse(null);

        String name = required(body.get("name"), "name");
        Long dataSourceId = number(body.get("dataSourceId"), "dataSourceId");
        String table = identifier(required(body.get("tableName"), "tableName"), "table");
        String column = identifier(required(body.get("timeColumn"), "timeColumn"), "column");
        int keepDays = (int) number(body.get("keepDays"), "keepDays");
        String condition = text(body.get("condition"));

        if (keepDays < 30) {
            throw new IllegalArgumentException(
                    "A dataset rule keeps at least 30 days. This deletes from a database the"
                            + " platform did not create, and " + keepDays
                            + " days is not a period somebody meant to type.");
        }
        DataSource ds = dataSources.findById(dataSourceId).orElseThrow(
                () -> new IllegalArgumentException("No data source with id " + dataSourceId + "."));

        /*
         * Before the condition is composed into anything. The wrapping brackets
         * around it are not containment on their own - a condition that closes
         * a bracket it did not open reaches the text around it and turns "older
         * than N days" into "everything".
         */
        SqlCondition.mustBeSelfContained(condition);

        String where = " WHERE " + column + " < CURRENT_TIMESTAMP"
                + (condition == null || condition.isBlank() ? "" : " AND (" + condition + ")");
        String probe = "SELECT count(*) AS n FROM " + table + where;

        // Rejects a second statement, a keyword hidden in a comment, and
        // anything that is not a condition at all.
        barrier.validateQuery(probe);

        // Run it once: only the database can say whether the column exists and the condition compiles.
        try {
            queries.query(ds, probe);
        } catch (RuntimeException e) {
            throw new IllegalArgumentException(
                    "The database refused this rule: " + e.getMessage()
                            + " - nothing was saved.");
        }

        if (rule == null) {
            rule = new DatasetRetentionRule(UUID.randomUUID().toString(), name, dataSourceId,
                    table, column, keepDays);
        } else {
            rule.setName(name);
            rule.setDataSourceId(dataSourceId);
            rule.setTableName(table);
            rule.setTimeColumn(column);
            rule.setKeepDays(keepDays);
        }
        rule.setDescription(text(body.get("description")));
        rule.setCondition(condition);
        if (body.get("enabled") instanceof Boolean on) {
            rule.setEnabled(on);
        }
        if (body.get("dryRun") instanceof Boolean dry) {
            rule.setDryRun(dry);
        }
        rule.setUpdatedAt(LocalDateTime.now());
        rule.setUpdatedBy(actor);
        rules.save(rule);

        return Map.of("uuid", rule.getUuid(), "name", rule.getName(),
                "ruleId", rule.ruleId(), "dryRun", rule.isDryRun());
    }

    @Transactional
    public void delete(String uuid) {
        rules.findByUuid(uuid).ifPresent(rules::delete);
    }

    @Transactional
    public void decide(String uuid, Integer keepDays, Boolean enabled, Boolean dryRun,
                       String actor) {
        DatasetRetentionRule rule = rules.findByUuid(uuid).orElseThrow(
                () -> new IllegalArgumentException("No dataset rule " + uuid + "."));
        if (keepDays != null) {
            if (keepDays < 30) {
                throw new IllegalArgumentException("A dataset rule keeps at least 30 days.");
            }
            rule.setKeepDays(keepDays);
        }
        if (enabled != null) {
            rule.setEnabled(enabled);
        }
        if (dryRun != null) {
            rule.setDryRun(dryRun);
        }
        rule.setUpdatedAt(LocalDateTime.now());
        rule.setUpdatedBy(actor);
        rules.save(rule);
    }

    /* ------------------------------------------------------------- helpers */

    private static String text(Object value) {
        if (value == null) {
            return null;
        }
        String s = value.toString().trim();
        return s.isEmpty() ? null : s;
    }

    private static String required(Object value, String field) {
        String s = text(value);
        if (s == null) {
            throw new IllegalArgumentException("'" + field + "' is required.");
        }
        return s;
    }

    private static long number(Object value, String field) {
        if (value instanceof Number n) {
            return n.longValue();
        }
        try {
            return Long.parseLong(required(value, field));
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("'" + field + "' must be a number.");
        }
    }

    /*
     * A table or column name cannot be a bind parameter, so it is the one place
     * text from a form reaches the statement directly. Schema-qualified names
     * are allowed because real tables live in schemas; nothing else is.
     */
    private static String identifier(String value, String what) {
        if (!PLAIN_IDENTIFIER.matcher(value).matches()) {
            throw new IllegalArgumentException(
                    "'" + value + "' is not a plain " + what + " name. Letters, digits and"
                            + " underscores, optionally schema-qualified.");
        }
        return value;
    }
}
