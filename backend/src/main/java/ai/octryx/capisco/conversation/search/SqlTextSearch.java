package ai.octryx.capisco.conversation.search;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import java.util.Locale;

/**
 * Text search in SQL: PostgreSQL full text ({@code simple} configuration, so no language's stemming is assumed, with
 * ranked excerpts), and on other databases a case-insensitive contains search on every word.
 */
public class SqlTextSearch implements TextSearch {

    static final String DOCUMENT = "coalesce(e.subject, '') || ' ' || coalesce(e.body_text, '')";
    private static final String HEADLINE = "StartSel=«, StopSel=», MaxWords=30, MinWords=12, MaxFragments=1";

    private final NamedParameterJdbcTemplate jdbc;
    private final boolean postgres;

    public SqlTextSearch(NamedParameterJdbcTemplate jdbc, boolean postgres) {
        this.jdbc = jdbc;
        this.postgres = postgres;
    }

    boolean postgres() {
        return postgres;
    }

    NamedParameterJdbcTemplate jdbc() {
        return jdbc;
    }

    @Override
    public List<Candidate> find(String query, Scope scope, int limit) {
        MapSqlParameterSource params = new MapSqlParameterSource().addValue("limit", limit);
        String where = scopeClause(scope, params);
        String sql;
        if (postgres) {
            params.addValue("q", query).addValue("headline", HEADLINE);
            sql = "SELECT e.conversation_id, e.id, e.kind, e.visibility, e.created_at, "
                    + "ts_rank(to_tsvector('simple', " + DOCUMENT + "), q) AS rank, "
                    + "ts_headline('simple', coalesce(e.body_text, e.subject, ''), q, :headline) AS snippet "
                    + "FROM conversation_entry e JOIN conversation c ON c.id = e.conversation_id, "
                    + "websearch_to_tsquery('simple', :q) q "
                    + "WHERE c.status = 'OPEN' AND e.kind <> 'EVENT' AND to_tsvector('simple', " + DOCUMENT + ") @@ q"
                    + where + " ORDER BY rank DESC, e.created_at DESC LIMIT :limit";
        } else {
            StringBuilder words = new StringBuilder();
            int i = 0;
            for (String word : query.toLowerCase(Locale.ROOT).split("\\s+")) {
                if (word.isBlank() || i >= 8) continue;
                params.addValue("w" + i, "%" + word.replace("%", "\\%").replace("_", "\\_") + "%");
                words.append(" AND lower(").append(DOCUMENT).append(") LIKE :w").append(i++);
            }
            if (i == 0) return List.of();
            sql = "SELECT e.conversation_id, e.id, e.kind, e.visibility, e.created_at, 0 AS rank, "
                    + "coalesce(e.body_text, e.subject, '') AS snippet FROM conversation_entry e "
                    + "JOIN conversation c ON c.id = e.conversation_id WHERE c.status = 'OPEN' AND e.kind <> 'EVENT'"
                    + words + where + " ORDER BY e.created_at DESC LIMIT :limit";
        }
        return jdbc.query(sql, params, (rs, n) -> candidate(rs, postgres ? null : query));
    }

    private static String scopeClause(Scope scope, MapSqlParameterSource params) {
        if (scope.everywhere()) return "";
        StringBuilder out = new StringBuilder(" AND (");
        boolean any = false;
        if (!scope.workspaces().isEmpty()) {
            params.addValue("workspaces", scope.workspaces());
            out.append("c.workspace_id IN (:workspaces)");
            any = true;
        }
        if (scope.participantAddress() != null) {
            params.addValue("address", scope.participantAddress().toLowerCase(Locale.ROOT));
            out.append(any ? " OR " : "").append("EXISTS (SELECT 1 FROM conversation_participant p ")
                    .append("WHERE p.conversation_id = c.id AND p.external = TRUE AND p.address = :address)");
            any = true;
        }
        return any ? out.append(")").toString() : " AND 1 = 0";
    }

    private static Candidate candidate(ResultSet rs, String plainQuery) throws SQLException {
        Timestamp at = rs.getTimestamp("created_at");
        String snippet = rs.getString("snippet");
        return new Candidate(rs.getLong("conversation_id"), rs.getLong("id"), rs.getString("kind"),
                rs.getString("visibility"), at == null ? null : at.toInstant(), rs.getDouble("rank"),
                plainQuery == null ? snippet : excerpt(snippet, plainQuery));
    }

    /** About 200 characters around the first word found, the word marked. */
    static String excerpt(String text, String query) {
        String flat = text == null ? "" : text.replaceAll("\\s+", " ").strip();
        String first = query.strip().split("\\s+")[0];
        int at = flat.toLowerCase(Locale.ROOT).indexOf(first.toLowerCase(Locale.ROOT));
        if (at < 0) return flat.length() > 200 ? flat.substring(0, 200) + "…" : flat;
        int from = Math.max(0, at - 80);
        int to = Math.min(flat.length(), at + first.length() + 120);
        return (from > 0 ? "…" : "") + flat.substring(from, at) + "«" + flat.substring(at, at + first.length()) + "»"
                + flat.substring(at + first.length(), to) + (to < flat.length() ? "…" : "");
    }
}
