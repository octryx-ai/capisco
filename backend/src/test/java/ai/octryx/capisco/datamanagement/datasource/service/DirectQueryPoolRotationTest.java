package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The write path follows changed credentials instead of keeping the first pool until a restart. */
class DirectQueryPoolRotationTest {

    private final PooledDataSourceProvider pools = new PooledDataSourceProvider(new EnvironmentVariableService(null));
    private final DirectQueryService direct = new DirectQueryService(null, pools);

    @AfterEach
    void closePools() {
        pools.purge();
    }

    private static DataSource h2(String password) {
        DataSource ds = new DataSource();
        ds.setId(41L);
        ds.setName("rotation");
        ds.setUseCustomUrl(true);
        ds.setConnectionUrl("jdbc:h2:mem:pool_rotation");
        ds.setDriverClass("org.h2.Driver");
        ds.setUsername("sa");
        ds.setPassword(password);
        return ds;
    }

    @Test
    @DisplayName("A changed password builds a new pool and closes the old one")
    void passwordChangeReplacesThePool() {
        ReflectionTestUtils.setField(pools, "minimumIdle", 0);
        DataSource ds = h2("first");
        javax.sql.DataSource before = direct.connectionsFor(ds);
        assertSame(before, direct.connectionsFor(ds), "unchanged settings reuse the pool");

        ds.setPassword("second");
        javax.sql.DataSource after = direct.connectionsFor(ds);

        assertNotSame(before, after);
        assertTrue(((HikariDataSource) before).isClosed(), "the replaced pool is closed");
        assertEquals(1, new JdbcTemplate(after).queryForObject("SELECT 1", Integer.class));
    }
}
