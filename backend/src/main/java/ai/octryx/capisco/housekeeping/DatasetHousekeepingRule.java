package ai.octryx.capisco.housekeeping;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * One authored dataset rule, shown, previewed and reported like a built-in one.
 * Not a Spring bean: created per rule as the list is built, so new rules need no restart.
 */
public class DatasetHousekeepingRule implements HousekeepingRule {

    private final DatasetRetentionRule rule;
    private final DataSource dataSource;
    private final DirectQueryService queries;

    public DatasetHousekeepingRule(DatasetRetentionRule rule, DataSource dataSource,
                                   DirectQueryService queries) {
        this.rule = rule;
        this.dataSource = dataSource;
        this.queries = queries;
    }

    public DatasetRetentionRule definition() {
        return rule;
    }

    @Override
    public String id() {
        return rule.ruleId();
    }

    @Override
    public Scope scope() {
        return Scope.DATASET;
    }

    @Override
    public String title() {
        return rule.getName();
    }

    @Override
    public String explains() {
        StringBuilder text = new StringBuilder()
                .append("Rows in ").append(rule.getTableName())
                .append(" whose ").append(rule.getTimeColumn())
                .append(" is older than the set number of days");
        if (rule.getCondition() != null && !rule.getCondition().isBlank()) {
            text.append(", and where ").append(rule.getCondition());
        }
        text.append(". In ").append(dataSource == null ? "an unknown data source" : dataSource.getName())
                .append(" - a database the platform did not create.");
        return text.toString();
    }

    @Override
    public Unit unit() {
        return Unit.DAYS;
    }

    @Override
    public int defaultKeep() {
        return rule.getKeepDays();
    }

    /*
     * A month, and firmer than the system rules mean it. Somebody else's
     * production data is not a place to discover that a field was left at its
     * smallest allowed value.
     */
    @Override
    public int minimumKeep() {
        return 30;
    }

    /** The one clause count and delete are both built from, assembled from already validated parts. */
    private String where() {
        String extra = rule.getCondition();
        return " WHERE " + rule.getTimeColumn() + " < ?"
                + (extra == null || extra.isBlank() ? "" : " AND (" + extra + ")");
    }

    private Timestamp cutoff(int keep) {
        return Timestamp.from(Instant.now().minus(Duration.ofDays(keep)));
    }

    @Override
    public long wouldRemove(int keep) {
        List<Map<String, Object>> rows = queries.query(dataSource,
                "SELECT count(*) AS n FROM " + rule.getTableName() + where(), cutoff(keep));
        if (rows.isEmpty()) {
            return 0;
        }
        Object n = rows.get(0).values().iterator().next();
        return n instanceof Number number ? number.longValue() : 0;
    }

    @Override
    public long remove(int keep) {
        return queries.update(dataSource,
                "DELETE FROM " + rule.getTableName() + where(), cutoff(keep));
    }

    @Override
    public boolean enabledByDefault() {
        return rule.isEnabled();
    }

    @Override
    public boolean dryRunByDefault() {
        return rule.isDryRun();
    }

    @Override
    public boolean available() {
        return dataSource != null;
    }
}
