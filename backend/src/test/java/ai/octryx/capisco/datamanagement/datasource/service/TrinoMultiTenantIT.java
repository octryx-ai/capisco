package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import ai.octryx.capisco.security.AllowedDirectory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Tenant separation done by Trino: Capisco signs in with a service token file and asks as the
 * signed-in user; Trino's access rules filter TENANT_ users to their rows.
 */
@EnabledIfEnvironmentVariable(named = "TRINO_MT_URL", matches = ".+")
class TrinoMultiTenantIT {

    private static final String TENANTS = "SELECT DISTINCT tenant_id FROM delta.demo.events";

    private PooledDataSourceProvider pools;
    private DataSource ds;
    private String url;
    private Path tokenDirectory;

    @BeforeEach
    void setUp() throws Exception {
        pools = new PooledDataSourceProvider(new EnvironmentVariableService(null));
        // One connection only: every user goes over the SAME pooled connection,
        // which is where a session user left behind would show.
        ReflectionTestUtils.setField(pools, "maximum", 1);
        ReflectionTestUtils.setField(pools, "minimumIdle", 1);
        ReflectionTestUtils.setField(pools, "idleMs", 600_000L);
        ReflectionTestUtils.setField(pools, "waitTimeMs", 15_000L);
        url = System.getenv("TRINO_MT_URL");
        ds = new DataSource();
        ds.setId(9_999L);
        ds.setName("trino-mt-test");
        ds.setDriverClass("io.trino.jdbc.TrinoDriver");
        tokenDirectory = Files.createTempDirectory("trino-tokens");
        Path token = Files.copy(Path.of(System.getenv("TRINO_MT_TOKEN_FILE")), tokenDirectory.resolve("token"));
        TrinoAccess.allowTokenDirectory(AllowedDirectory.of(tokenDirectory.toString(), "test"));
        ds.setTokenFile(token.toString());
        ds.setImpersonateUser(true);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
        pools.purge();
    }

    private Set<Integer> tenantsSeenBy(String user) {
        if (user == null) {
            SecurityContextHolder.clearContext();
        } else {
            SecurityContextHolder.getContext().setAuthentication(
                    new TestingAuthenticationToken(user, null, "ROLE_USER"));
        }
        JdbcTemplate t = new JdbcTemplate(pools.forValue(ds, url, null, null));
        List<Integer> ids = t.queryForList(TENANTS, Integer.class);
        return new TreeSet<>(ids);
    }

    private String sessionUserOf(String user) {
        SecurityContextHolder.getContext().setAuthentication(
                new TestingAuthenticationToken(user, null, "ROLE_USER"));
        return new JdbcTemplate(pools.forValue(ds, url, null, null))
                .queryForObject("SELECT current_user", String.class);
    }

    @Test
    @DisplayName("A TENANT_ user sees only the rows of their tenant(s); internal roles see all")
    void tenantsSeeOnlyTheirRows() {
        Set<Integer> all = tenantsSeenBy("admin");
        assertTrue(all.size() > 2 && all.contains(7) && all.contains(8), "test data: " + all);

        assertEquals(Set.of(7), tenantsSeenBy("tenant7.test"));
        assertEquals(Set.of(7, 8), tenantsSeenBy("multi.test"));
        assertEquals(all, tenantsSeenBy("viewer.test"));
        assertEquals(all, tenantsSeenBy("analyst.test"));
        // Back and forth over the one pooled connection: nothing sticks.
        assertEquals(Set.of(7), tenantsSeenBy("tenant7.test"));
        assertEquals(all, tenantsSeenBy("admin"));
        assertEquals(Set.of(7), tenantsSeenBy("tenant7.test"));
    }

    @Test
    @DisplayName("The session user is the signed-in user; without one it is the token's principal")
    void sessionUser() {
        assertEquals("tenant7.test", sessionUserOf("tenant7.test"));
        SecurityContextHolder.clearContext();
        assertEquals("capisco", new JdbcTemplate(pools.forValue(ds, url, null, null))
                .queryForObject("SELECT current_user", String.class));
    }

    @Test
    @DisplayName("Fail closed: a user without a Trino group gets nothing, the principal itself only reads")
    void failClosed() {
        assertThrows(Exception.class, () -> tenantsSeenBy("nobody.test"));
        SecurityContextHolder.clearContext();
        JdbcTemplate t = new JdbcTemplate(pools.forValue(ds, url, null, null));
        Exception e = assertThrows(Exception.class,
                () -> t.execute("CREATE TABLE delta.demo.capisco_was_here AS SELECT 1 AS x"));
        assertTrue(String.valueOf(e.getMessage()).contains("Access Denied"), e.getMessage());
    }

    @Test
    @DisplayName("A VIEWER cannot write")
    void viewerIsReadOnly() {
        SecurityContextHolder.getContext().setAuthentication(
                new TestingAuthenticationToken("viewer.test", null, "ROLE_USER"));
        JdbcTemplate t = new JdbcTemplate(pools.forValue(ds, url, null, null));
        Exception e = assertThrows(Exception.class,
                () -> t.execute("CREATE TABLE delta.demo.viewer_was_here AS SELECT 1 AS x"));
        assertTrue(String.valueOf(e.getMessage()).contains("Access Denied"), e.getMessage());
    }

    @Test
    @DisplayName("The token file is read for every new connection, not once")
    void tokenFileIsReadAnew() throws Exception {
        Path file = Path.of(ds.getTokenFile());
        String good = Files.readString(file);
        Path copy = Files.createTempFile(tokenDirectory, "trino-token", "");
        try {
            Files.writeString(copy, good);
            ds.setTokenFile(copy.toString());
            assertEquals(Set.of(7), tenantsSeenBy("tenant7.test"));

            // The token file is replaced: a pool built from now on must
            // pick up what is in it now (here: garbage, so it has to fail).
            Files.writeString(copy, "not-a-jwt");
            pools.purge();
            assertThrows(Exception.class, () -> tenantsSeenBy("tenant7.test"));

            Files.writeString(copy, good);
            pools.purge();
            assertEquals(Set.of(7), tenantsSeenBy("tenant7.test"));
        } finally {
            Files.deleteIfExists(copy);
        }
    }
}
