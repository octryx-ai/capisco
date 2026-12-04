package ai.octryx.capisco.housekeeping;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;

/**
 * The ordinary case: a table with a timestamp, kept for so many days.
 * Table and column names come from literals in {@link HousekeepingRules} and must never become user input; only the days are bound.
 */
public class DatedTableRule implements HousekeepingRule {

    private final String id;
    private final String title;
    private final String explains;
    private final String table;
    private final String timeColumn;
    private final int defaultDays;
    private final int minimumDays;
    private final String onlyWhere;
    private final JdbcTemplate jdbc;

    public DatedTableRule(JdbcTemplate jdbc, String id, String title, String explains,
                          String table, String timeColumn, int defaultDays, int minimumDays) {
        this(jdbc, id, title, explains, table, timeColumn, defaultDays, minimumDays, null);
    }

    /**
     * @param onlyWhere an extra condition that must also hold, or null for none. A literal
     *                  written at the call site - see the note on identifiers above; nothing
     *                  from outside ever reaches it.
     */
    public DatedTableRule(JdbcTemplate jdbc, String id, String title, String explains,
                          String table, String timeColumn, int defaultDays, int minimumDays,
                          String onlyWhere) {
        // Cheap insurance against a future caller that is less careful than the
        // present one. An identifier that is not a plain name never reaches SQL.
        if (!table.matches("[a-z_][a-z0-9_]*") || !timeColumn.matches("[a-z_][a-z0-9_]*")) {
            throw new IllegalArgumentException(
                    "Not a plain identifier: " + table + "." + timeColumn);
        }
        this.jdbc = jdbc;
        this.id = id;
        this.title = title;
        this.explains = explains;
        this.table = table;
        this.timeColumn = timeColumn;
        this.defaultDays = defaultDays;
        this.minimumDays = minimumDays;
        this.onlyWhere = onlyWhere;
    }

    /*
     * Age alone is not the rule for everything here, and getting this wrong is
     * expensive in one direction only. A workflow event still waiting to be sent
     * and an approval nobody has answered are both old and both must stay; a
     * sweep that took age as the whole condition would delete work in flight and
     * an unanswered question, and neither comes back.
     */
    private String where() {
        return " WHERE " + timeColumn + " < ?" + (onlyWhere == null ? "" : " AND (" + onlyWhere + ")");
    }

    @Override
    public String id() {
        return id;
    }

    @Override
    public String title() {
        return title;
    }

    @Override
    public String explains() {
        return explains;
    }

    @Override
    public Unit unit() {
        return Unit.DAYS;
    }

    @Override
    public int defaultKeep() {
        return defaultDays;
    }

    @Override
    public int minimumKeep() {
        return minimumDays;
    }

    private Timestamp cutoff(int days) {
        return Timestamp.from(Instant.now().minus(Duration.ofDays(days)));
    }

    @Override
    public long wouldRemove(int keep) {
        Long count = jdbc.queryForObject(
                "SELECT count(*) FROM " + table + where(), Long.class, cutoff(keep));
        return count == null ? 0 : count;
    }

    /*
     * Its own transaction, so one table's failure - a lock, a foreign key still
     * pointing at a row - does not roll back the tables cleaned before it in
     * the same nightly pass.
     */
    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public long remove(int keep) {
        return jdbc.update("DELETE FROM " + table + where(), cutoff(keep));
    }

    /**
     * Whether this installation has the table at all.
     *
     * <p>A module's tables are absent when the module is not deployed, and a
     * rule for one has to say "not here" rather than fail every night and
     * fill the log with something nobody can act on.
     */
    @Override
    public boolean available() {
        Integer found = jdbc.queryForObject(
                "SELECT count(*) FROM information_schema.tables WHERE table_name = ?",
                Integer.class, table);
        return found != null && found > 0;
    }
}
