package ai.octryx.capisco.housekeeping;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Page versions: keep the published ones ({@code minor_version = 0}), drop the draft trail behind them.
 * Never removes a page's newest version, and counts published and draft versions separately.
 */
@Component
public class PageVersionRule implements HousekeepingRule {

    private final JdbcTemplate jdbc;

    public PageVersionRule(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public String id() {
        return "page-versions";
    }

    @Override
    public String title() {
        return "App Builder page versions";
    }

    @Override
    public String explains() {
        return "Keeps the newest published versions of every page, and separately the newest"
                + " drafts. The current version of a page is never removed. Every save stores"
                + " the whole layout again, which is why this is the largest table there is.";
    }

    @Override
    public Unit unit() {
        return Unit.VERSIONS;
    }

    @Override
    public int defaultKeep() {
        return 5;
    }

    /*
     * Numbered within a page AND within published/draft, newest first. The
     * partition by is_published is the whole point: published and draft
     * versions are two histories that happen to share a table, and ranking them
     * together would let an afternoon of drafts push out the release somebody
     * needs to roll back to.
     */
    private static final String RANKED = """
            SELECT id FROM (
              SELECT id,
                     row_number() OVER (PARTITION BY page_id, is_published
                                        ORDER BY version DESC, id DESC) AS rn,
                     row_number() OVER (PARTITION BY page_id
                                        ORDER BY id DESC) AS newest
              FROM appbuilder_page_version
            ) ranked
            WHERE rn > ? AND newest > 1
            """;

    @Override
    public long wouldRemove(int keep) {
        Long count = jdbc.queryForObject(
                "SELECT count(*) FROM (" + RANKED + ") doomed", Long.class, keep);
        return count == null ? 0 : count;
    }

    @Override
    @Transactional
    public long remove(int keep) {
        return jdbc.update(
                "DELETE FROM appbuilder_page_version WHERE id IN (" + RANKED + ")", keep);
    }

    @Override
    public boolean available() {
        Integer found = jdbc.queryForObject(
                "SELECT count(*) FROM information_schema.tables"
                        + " WHERE table_name = 'appbuilder_page_version'", Integer.class);
        return found != null && found > 0;
    }
}
