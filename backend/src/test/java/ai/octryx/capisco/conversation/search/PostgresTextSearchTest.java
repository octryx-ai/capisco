package ai.octryx.capisco.conversation.search;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import java.sql.DriverManager;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

/** PostgreSQL full text in its own schema of the test database; skipped when that database is not running. */
class PostgresTextSearchTest {

    final String schema = "search_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    SingleConnectionDataSource ds;
    NamedParameterJdbcTemplate jdbc;

    @BeforeEach
    void schema() throws Exception {
        String url = "jdbc:postgresql://localhost:" + System.getenv().getOrDefault("CAPISCO_DB_PORT", "5432")
                + "/capisco_test";
        boolean up;
        try (var c = DriverManager.getConnection(url, "capisco", "capisco")) {
            up = c.isValid(2);
        } catch (Exception e) {
            up = false;
        }
        assumeTrue(up, "PostgreSQL test database not running");
        ds = new SingleConnectionDataSource(url, "capisco", "capisco", true);
        jdbc = new NamedParameterJdbcTemplate(ds);
        var j = jdbc.getJdbcTemplate();
        j.execute("CREATE SCHEMA " + schema);
        j.execute("SET search_path TO " + schema);
        j.execute("CREATE TABLE conversation (id bigint PRIMARY KEY, status varchar(20), workspace_id bigint)");
        j.execute("CREATE TABLE conversation_participant (id bigint, conversation_id bigint, address varchar(320), external boolean)");
        j.execute("CREATE TABLE conversation_entry (id bigint PRIMARY KEY, conversation_id bigint, kind varchar(20), "
                + "visibility varchar(20), subject varchar(500), body_text text, created_at timestamp)");
        j.execute("INSERT INTO conversation VALUES (1, 'OPEN', 100), (2, 'OPEN', 200), (3, 'MERGED', 100)");
        j.execute("INSERT INTO conversation_participant VALUES (1, 2, 'ann@example.test', true)");
        j.execute("INSERT INTO conversation_entry VALUES "
                + "(10, 1, 'MESSAGE_IN', 'PUBLIC', 'VPN broken', 'The VPN client fails after the update', now()), "
                + "(11, 1, 'EVENT', 'INTERNAL', null, 'VPN assigned to network team', now()), "
                + "(12, 2, 'MESSAGE_IN', 'PUBLIC', 'Laptop', 'My VPN token expired', now()), "
                + "(13, 3, 'MESSAGE_IN', 'PUBLIC', 'Old', 'VPN in a merged conversation', now())");
    }

    @AfterEach
    void drop() {
        if (jdbc != null) jdbc.getJdbcTemplate().execute("DROP SCHEMA " + schema + " CASCADE");
        if (ds != null) ds.destroy();
    }

    @Test
    @DisplayName("Full text ranks and marks matches, skips history events and merged conversations, honours the scope")
    void fullText() {
        var search = new SqlTextSearch(jdbc, true);
        var all = search.find("vpn", new TextSearch.Scope(true, Set.of(), null), 50);
        assertEquals(List.of(10L, 12L), all.stream().map(TextSearch.Candidate::entryId).sorted().toList());
        assertTrue(all.stream().allMatch(c -> c.snippet().contains("«VPN»")), all.toString());
        var mine = search.find("vpn token", new TextSearch.Scope(false, Set.of(100L), "Ann@Example.test"), 50);
        assertEquals(List.of(12L), mine.stream().map(TextSearch.Candidate::entryId).toList(),
                "web search syntax: both words, found through the participant address");
        assertTrue(search.find("vpn", new TextSearch.Scope(false, Set.of(), null), 50).isEmpty());
        assertEquals(1, search.find("\"client fails\" -token", new TextSearch.Scope(true, Set.of(), null), 50).size());
    }
}
