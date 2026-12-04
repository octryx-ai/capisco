package ai.octryx.capisco.workflow;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import ai.octryx.capisco.workflow.service.UpsertNodeService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** Upsert inserts only when the update hit nothing, and values always travel as parameters, never in the SQL text. */
class UpsertNodeServiceTest {

    private final List<String> executedSql = new ArrayList<>();
    private final List<Object[]> passedParameters = new ArrayList<>();

    private UpsertNodeService service(int updateHits) {
        DataSourceRepository repo = (DataSourceRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{DataSourceRepository.class},
                (p, m, args) -> {
                    if ("findById".equals(m.getName())) {
                        DataSource ds = new DataSource();
                        ds.setId(1L);
                        ds.setName("test");
                        // Declared tenant-free, so the write guard lets restricted callers through.
                        ds.setTenantKeyKind(ai.octryx.capisco.tenant.TenantFilterService.TENANT_FREE);
                        return Optional.of(ds);
                    }
                    Class<?> rt = m.getReturnType();
                    if (rt == Optional.class) return Optional.empty();
                    if (Collection.class.isAssignableFrom(rt)) return List.of();
                    if (rt == boolean.class) return false;
                    return null;
                });

        DirectQueryService query = new DirectQueryService(null, null) {
            @Override
            public int update(DataSource ds, String sql, Object... parameter) {
                executedSql.add(sql);
                passedParameters.add(parameter);
                return sql.startsWith("UPDATE") ? updateHits : 1;
            }
        };
        // A tenant-free source: the write guard passes statements unchanged and needs no dependencies.
        return new UpsertNodeService(repo, query,
                new ai.octryx.capisco.tenant.TenantWriteGuard(null, null, null));
    }

    private Map<String, Object> configuration() {
        Map<String, Object> cfg = new LinkedHashMap<>();
        cfg.put("dataSourceId", 1);
        cfg.put("table", "customer");
        cfg.put("keyColumns", List.of("id"));
        Map<String, Object> values = new LinkedHashMap<>();
        values.put("id", "${customerId}");
        values.put("name", "${name}");
        cfg.put("values", values);
        return cfg;
    }

    @Test
    @DisplayName("When the update hits a row, nothing is inserted")
    void updatesAnExistingRow() {
        Map<String, Object> result = service(1).execute(configuration(),
                Map.of("customerId", 42, "name", "Taylor"));

        assertEquals(true, result.get("success"));
        assertEquals("update", result.get("operation"));
        assertEquals(1, executedSql.size(), "only one statement needed");
        assertTrue(executedSql.get(0).startsWith("UPDATE"));
    }

    @Test
    @DisplayName("When the update hits no row, an insert follows")
    void createsANewRow() {
        Map<String, Object> result = service(0).execute(configuration(),
                Map.of("customerId", 43, "name", "Schmidt"));

        assertEquals("insert", result.get("operation"));
        assertEquals(2, executedSql.size(), "update first, then insert");
        assertTrue(executedSql.get(1).startsWith("INSERT INTO customer"));
    }

    @Test
    @DisplayName("Values are passed as parameters, not built into the SQL text")
    void valuesDoNotEndUpInTheSqlText() {
        Map<String, Object> result = service(1).execute(configuration(),
                Map.of("customerId", 44, "name", "O'Brien"));

        assertEquals(true, result.get("success"));
        assertFalse(executedSql.get(0).contains("O'Brien"),
                "the name must not appear in the SQL: " + executedSql.get(0));
        assertTrue(Arrays.asList(passedParameters.get(0)).contains("O'Brien"),
                "the name has to arrive as a parameter");
    }

    @Test
    @DisplayName("Without key columns there is a clear error message instead of a guess")
    void anErrorWithoutAKey() {
        Map<String, Object> cfg = configuration();
        cfg.remove("keyColumns");
        Map<String, Object> result = service(1).execute(cfg, Map.of());

        assertEquals(false, result.get("success"));
        assertTrue(String.valueOf(result.get("error")).contains("keyColumns"));
    }
}
