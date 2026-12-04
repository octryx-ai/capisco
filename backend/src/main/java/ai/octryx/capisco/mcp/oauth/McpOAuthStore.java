package ai.octryx.capisco.mcp.oauth;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

/**
 * OAuth state of the MCP server; codes and tokens are random and stored only as SHA-256.
 * A token family is one consent; reusing a refresh token revokes the whole family.
 */
@Component
public class McpOAuthStore {

    public record Client(String clientId, String name, List<String> redirectUris) { }
    public record Code(String clientId, String username, String redirectUri, String challenge, String resource) { }
    /** {@code sessionStamp}: the user's session stamp at issue time (null for tokens from before it existed - never valid). */
    public record Token(String familyId, String clientId, String username, String kind, Instant expiresAt, boolean revoked,
                        String sessionStamp) { }
    public record Grant(String familyId, String clientName, Instant createdAt, Instant lastUsedAt) { }

    private final JdbcTemplate jdbc;
    private volatile boolean ready;

    public McpOAuthStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private void ensure() {
        if (ready) return;
        synchronized (this) {
            if (ready) return;
            jdbc.execute("""
                CREATE TABLE IF NOT EXISTS mcp_oauth_client (
                    client_id     varchar(64)  PRIMARY KEY,
                    name          varchar(120) NOT NULL,
                    redirect_uris text         NOT NULL,
                    created_at    timestamp    NOT NULL)""");
            jdbc.execute("""
                CREATE TABLE IF NOT EXISTS mcp_oauth_code (
                    code_sha256   char(64)     PRIMARY KEY,
                    client_id     varchar(64)  NOT NULL,
                    username      varchar(255) NOT NULL,
                    redirect_uri  text         NOT NULL,
                    challenge     varchar(128) NOT NULL,
                    resource      text,
                    expires_at    timestamp    NOT NULL,
                    used          boolean      NOT NULL DEFAULT false)""");
            jdbc.execute("""
                CREATE TABLE IF NOT EXISTS mcp_oauth_token (
                    token_sha256  char(64)     PRIMARY KEY,
                    family_id     varchar(64)  NOT NULL,
                    kind          varchar(16)  NOT NULL,
                    client_id     varchar(64)  NOT NULL,
                    username      varchar(255) NOT NULL,
                    expires_at    timestamp    NOT NULL,
                    revoked       boolean      NOT NULL DEFAULT false,
                    created_at    timestamp    NOT NULL,
                    last_used_at  timestamp)""");
            jdbc.execute("CREATE INDEX IF NOT EXISTS mcp_oauth_token_family ON mcp_oauth_token (family_id)");
            jdbc.execute("ALTER TABLE mcp_oauth_token ADD COLUMN IF NOT EXISTS session_stamp varchar(64)");
            jdbc.execute("""
                CREATE TABLE IF NOT EXISTS mcp_oauth_request (
                    request_id    varchar(64)  PRIMARY KEY,
                    params        text         NOT NULL,
                    expires_at    timestamp    NOT NULL)""");
            ready = true;
        }
    }

    public void saveClient(Client c) {
        ensure();
        jdbc.update("INSERT INTO mcp_oauth_client (client_id, name, redirect_uris, created_at) VALUES (?, ?, ?, ?)",
                c.clientId(), c.name(), String.join("\n", c.redirectUris()), Timestamp.from(Instant.now()));
    }

    public int clientCount() {
        ensure();
        Integer n = jdbc.queryForObject("SELECT count(*) FROM mcp_oauth_client", Integer.class);
        return n == null ? 0 : n;
    }

    /** Deletes clients registered before {@code createdBefore} that never got a token (abandoned registrations). */
    public int pruneUnusedClients(Instant createdBefore) {
        ensure();
        return jdbc.update("DELETE FROM mcp_oauth_client c WHERE c.created_at < ? AND NOT EXISTS "
                + "(SELECT 1 FROM mcp_oauth_token t WHERE t.client_id = c.client_id)", Timestamp.from(createdBefore));
    }

    public Optional<Client> client(String clientId) {
        ensure();
        return jdbc.query("SELECT client_id, name, redirect_uris FROM mcp_oauth_client WHERE client_id = ?",
                (rs, i) -> new Client(rs.getString(1), rs.getString(2), List.of(rs.getString(3).split("\n"))), clientId)
                .stream().findFirst();
    }

    /** A parked authorization request (the consent page only gets its id). */
    public void saveRequest(String id, String paramsJson, Instant expiresAt) {
        ensure();
        jdbc.update("DELETE FROM mcp_oauth_request WHERE expires_at < ?", Timestamp.from(Instant.now()));
        jdbc.update("INSERT INTO mcp_oauth_request (request_id, params, expires_at) VALUES (?, ?, ?)", id, paramsJson, Timestamp.from(expiresAt));
    }

    public Optional<String> request(String id) {
        ensure();
        return jdbc.query("SELECT params FROM mcp_oauth_request WHERE request_id = ? AND expires_at > ?",
                (rs, i) -> rs.getString(1), id, Timestamp.from(Instant.now())).stream().findFirst();
    }

    public void dropRequest(String id) {
        ensure();
        jdbc.update("DELETE FROM mcp_oauth_request WHERE request_id = ?", id);
    }

    public void saveCode(String sha, Code c, Instant expiresAt) {
        ensure();
        jdbc.update("DELETE FROM mcp_oauth_code WHERE expires_at < ?", Timestamp.from(Instant.now()));
        jdbc.update("INSERT INTO mcp_oauth_code (code_sha256, client_id, username, redirect_uri, challenge, resource, expires_at) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?)", sha, c.clientId(), c.username(), c.redirectUri(), c.challenge(), c.resource(),
                Timestamp.from(expiresAt));
    }

    /** Takes a code exactly once: a second use (or an expired code) finds nothing. */
    public Optional<Code> takeCode(String sha) {
        ensure();
        int taken = jdbc.update("UPDATE mcp_oauth_code SET used = true WHERE code_sha256 = ? AND used = false AND expires_at > ?",
                sha, Timestamp.from(Instant.now()));
        if (taken != 1) return Optional.empty();
        return jdbc.query("SELECT client_id, username, redirect_uri, challenge, resource FROM mcp_oauth_code WHERE code_sha256 = ?",
                (rs, i) -> new Code(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5)), sha)
                .stream().findFirst();
    }

    public void saveToken(String sha, String familyId, String kind, String clientId, String username, Instant expiresAt,
                          String sessionStamp) {
        ensure();
        jdbc.update("INSERT INTO mcp_oauth_token (token_sha256, family_id, kind, client_id, username, expires_at, created_at, session_stamp) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?)", sha, familyId, kind, clientId, username, Timestamp.from(expiresAt),
                Timestamp.from(Instant.now()), sessionStamp);
    }

    public Optional<Token> token(String sha) {
        ensure();
        return jdbc.query("SELECT family_id, client_id, username, kind, expires_at, revoked, session_stamp FROM mcp_oauth_token WHERE token_sha256 = ?",
                (rs, i) -> new Token(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
                        rs.getTimestamp(5).toInstant(), rs.getBoolean(6), rs.getString(7)), sha).stream().findFirst();
    }

    public void touch(String sha) {
        ensure();
        jdbc.update("UPDATE mcp_oauth_token SET last_used_at = ? WHERE token_sha256 = ?", Timestamp.from(Instant.now()), sha);
    }

    public void revokeToken(String sha) {
        ensure();
        jdbc.update("UPDATE mcp_oauth_token SET revoked = true WHERE token_sha256 = ?", sha);
    }

    public void revokeFamily(String familyId) {
        ensure();
        jdbc.update("UPDATE mcp_oauth_token SET revoked = true WHERE family_id = ?", familyId);
    }

    /** The consents of one user that still have a live token. */
    public List<Grant> grants(String username) {
        ensure();
        return jdbc.query("""
                SELECT t.family_id, max(c.name), min(t.created_at), max(t.last_used_at)
                FROM mcp_oauth_token t JOIN mcp_oauth_client c ON c.client_id = t.client_id
                WHERE t.username = ? GROUP BY t.family_id
                HAVING bool_or(NOT t.revoked AND t.expires_at > ?) ORDER BY min(t.created_at) DESC""",
                (rs, i) -> new Grant(rs.getString(1), rs.getString(2), rs.getTimestamp(3).toInstant(),
                        rs.getTimestamp(4) != null ? rs.getTimestamp(4).toInstant() : null),
                username, Timestamp.from(Instant.now()));
    }

    public boolean familyOf(String familyId, String username) {
        ensure();
        Integer n = jdbc.queryForObject("SELECT count(*) FROM mcp_oauth_token WHERE family_id = ? AND username = ?",
                Integer.class, familyId, username);
        return n != null && n > 0;
    }
}
