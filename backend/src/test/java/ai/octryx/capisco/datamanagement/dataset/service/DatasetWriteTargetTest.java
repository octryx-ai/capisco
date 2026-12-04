package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.appbuilder.service.ApprovalPolicyService;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetACLRepository;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.group.Group;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

import java.lang.reflect.Proxy;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Audit finding 6: POST /api/datasets/{id}/write was open to any USER for any table on a "local-" source. Now only
 * administrators or READ_WRITE groups write, and only to the dataset's own table.
 */
class DatasetWriteTargetTest {

    private static Dataset dataset(String table) {
        DataSource source = new DataSource();
        source.setId(3L);
        source.setName("local-anything");
        source.setHost("localhost");
        Dataset d = new Dataset();
        d.setId(7L);
        d.setName("orders");
        d.setTableName(table);
        d.setDataSource(source);
        return d;
    }

    private static DatasetWriteService service(Dataset dataset, boolean admin) {
        DatasetRepository repository = (DatasetRepository) Proxy.newProxyInstance(DatasetWriteTargetTest.class.getClassLoader(),
                new Class<?>[]{DatasetRepository.class},
                (p, m, a) -> "findById".equals(m.getName()) ? Optional.of(dataset) : null);
        DatasetACLRepository acl = (DatasetACLRepository) Proxy.newProxyInstance(DatasetWriteTargetTest.class.getClassLoader(),
                new Class<?>[]{DatasetACLRepository.class}, (p, m, a) -> List.of());
        DatasetWriteService service = new DatasetWriteService(repository, new ApprovalPolicyService(null) {
            @Override public void enforce(ai.octryx.capisco.appbuilder.model.ApprovalPolicy.TargetType type, Long id, String name) { }
        }, null, null);
        service.setAccessGuard(new DatasetAccessGuard(acl, new UserContextService(null) {
            @Override public boolean isCurrentUserAdmin() { return admin; }
            @Override public Set<Group> getCurrentUserGroups() { return Set.of(); }
        }));
        return service;
    }

    @Test
    @DisplayName("A user without READ_WRITE on the dataset cannot write, even to a 'local-' source on localhost")
    void writingNeedsAnExplicitGrant() {
        assertThrows(AccessDeniedException.class, () -> service(dataset("orders"), false)
                .write(7L, "UPDATE", "users", Map.of("role", "ADMIN"), Map.of("username", "me")));
    }

    @Test
    @DisplayName("Only the dataset's own table can be written; a dataset without a table cannot be written at all")
    void onlyTheOwnTable() {
        IllegalArgumentException other = assertThrows(IllegalArgumentException.class, () -> service(dataset("orders"), true)
                .write(7L, "UPDATE", "users", Map.of("role", "ADMIN"), Map.of("username", "me")));
        assertTrue(other.getMessage().contains("own table"), other.getMessage());
        assertThrows(IllegalArgumentException.class, () -> service(dataset(null), true)
                .write(7L, "DELETE", null, null, Map.of("id", 1)));
        assertEquals("orders", DatasetWriteService.ownTable(dataset("orders"), null));
        assertEquals("demo.orders", DatasetWriteService.ownTable(dataset("demo.orders"), "DEMO.ORDERS"));
        assertThrows(IllegalArgumentException.class, () -> DatasetWriteService.ownTable(dataset("orders; DROP TABLE x"), null));
    }
}
