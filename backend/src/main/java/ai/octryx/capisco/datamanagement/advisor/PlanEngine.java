package ai.octryx.capisco.datamanagement.advisor;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;

import java.util.Locale;

/**
 * Which engine a data source is, as far as asking it for a plan goes. Every engine spells EXPLAIN
 * differently.
 */
public enum PlanEngine {
    POSTGRES("PostgreSQL", true),
    CLICKHOUSE("ClickHouse", false),
    TRINO("Trino", true),
    OTHER(null, false);

    private static final java.util.regex.Pattern LEADING_EXPLAIN =
            java.util.regex.Pattern.compile("^EXPLAIN\\b", java.util.regex.Pattern.CASE_INSENSITIVE);

    private final String label;
    private final boolean measurable;

    PlanEngine(String label, boolean measurable) {
        this.label = label;
        this.measurable = measurable;
    }

    public static PlanEngine of(DataSource source) {
        String driver = source == null || source.getDriverClass() == null ? ""
                : source.getDriverClass().toLowerCase(Locale.ROOT);
        if (driver.contains("clickhouse")) return CLICKHOUSE;
        if (driver.contains("trino")) return TRINO;
        // No driver at all is how the older Postgres sources were stored.
        if (driver.contains("postgres") || driver.isEmpty()) return POSTGRES;
        return OTHER;
    }

    /** Shown to the administrator, e.g. "ClickHouse"; {@code null} for {@link #OTHER}. */
    public String label() {
        return label;
    }

    /**
     * Whether a measured plan (one that runs the statement) exists here.
     * ClickHouse has no EXPLAIN ANALYZE; its EXPLAIN only plans.
     */
    public boolean measurable() {
        return measurable;
    }

    /**
     * The statement that asks this engine for a readable, line-by-line plan.
     *
     * @throws IllegalArgumentException when the engine has no plan, or no
     *         measured plan was asked of an engine that cannot measure - with a
     *         sentence the administrator can act on
     */
    public String planStatement(String sql, boolean analyse, String sourceName) {
        if (this == OTHER) {
            throw new IllegalArgumentException(noPlan(sourceName));
        }
        if (analyse && !measurable) {
            throw new IllegalArgumentException(cannotMeasure(sourceName));
        }
        String body = sql == null ? "" : sql.trim();
        // A trailing semicolon ends the statement in a client; behind EXPLAIN it is noise
        // some drivers reject.
        while (body.endsWith(";")) {
            body = body.substring(0, body.length() - 1).trim();
        }
        if (body.isEmpty()) {
            throw new IllegalArgumentException("There is no statement to plan.");
        }
        if (LEADING_EXPLAIN.matcher(body).find()) {
            throw new IllegalArgumentException("This is already an EXPLAIN. Ask for the plan of"
                    + " the statement itself - the right EXPLAIN for " + label + " is added here.");
        }
        return switch (this) {
            case POSTGRES -> "EXPLAIN " + (analyse ? "(ANALYZE, BUFFERS, VERBOSE) " : "") + body;
            // indexes = 1 is what shows whether the sorting key narrowed the read.
            case CLICKHOUSE -> "EXPLAIN PLAN indexes = 1 " + body;
            case TRINO -> (analyse ? "EXPLAIN ANALYZE " : "EXPLAIN ") + body;
            case OTHER -> throw new IllegalArgumentException(noPlan(sourceName));
        };
    }

    /** Whether this engine can show a plan at all. */
    public boolean plannable() {
        return this != OTHER;
    }

    String cannotMeasure(String sourceName) {
        return "\"" + sourceName + "\" is " + label + ". " + label + " has no measured plan"
                + " (no EXPLAIN ANALYZE) - its plan shows what will be read, not how long it took.";
    }

    static String noPlan(String sourceName) {
        return "\"" + sourceName + "\" is not a SQL database that can show a query plan."
                + " Plans exist for PostgreSQL, ClickHouse and Trino sources.";
    }
}
