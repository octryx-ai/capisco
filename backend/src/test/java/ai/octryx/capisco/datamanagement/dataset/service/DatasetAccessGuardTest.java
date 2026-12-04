package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.model.DatasetACL;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetACLRepository;
import ai.octryx.capisco.group.Group;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import java.lang.reflect.Proxy;

/** The dataset access list decides whether a dataset may be read or written at all. */
class DatasetAccessGuardTest {

    private static DatasetACLRepository.ReadAccess entry(long group, DatasetACL.AccessType type) {
        return new DatasetACLRepository.ReadAccess() {
            public Long getGroupId() { return group; }
            public DatasetACL.AccessType getAccessType() { return type; }
        };
    }

    private static Group group(long id) {
        Group g = new Group();
        g.setId(id);
        return g;
    }

    private static DatasetAccessGuard guard(List<DatasetACLRepository.ReadAccess> entries, boolean admin, Set<Group> groups) {
        DatasetACLRepository acl = (DatasetACLRepository) Proxy.newProxyInstance(DatasetAccessGuardTest.class.getClassLoader(),
                new Class<?>[]{DatasetACLRepository.class},
                (proxy, method, args) -> "findReadAccessByDatasetId".equals(method.getName()) && Long.valueOf(7L).equals(args[0])
                        ? entries : List.of());
        UserContextService users = new UserContextService(null) {
            @Override public boolean isCurrentUserAdmin() { return admin; }
            @Override public Set<Group> getCurrentUserGroups() { return groups; }
        };
        return new DatasetAccessGuard(acl, users);
    }

    @Test
    @DisplayName("A dataset without entries is for administrators only (fail closed)")
    void noEntriesIsAdminsOnly() {
        DatasetAccessGuard g = guard(List.of(), false, Set.of());
        assertFalse(g.allowed(7L, DatasetAccessGuard.Need.READ));
        assertFalse(g.allowed(7L, DatasetAccessGuard.Need.WRITE));
        assertTrue(guard(List.of(), true, Set.of()).allowed(7L, DatasetAccessGuard.Need.WRITE));
    }

    @Test
    @DisplayName("A published page's own read covers a dataset without entries; writing and listed datasets do not change")
    void publishedPageReadsADatasetWithoutEntries() {
        DatasetAccessGuard open = guard(List.of(), false, Set.of());
        assertTrue(DatasetAccessGuard.forPublishedPage(() -> open.allowed(7L, DatasetAccessGuard.Need.READ)));
        assertFalse(DatasetAccessGuard.forPublishedPage(() -> open.allowed(7L, DatasetAccessGuard.Need.WRITE)));
        var listed = guard(List.of(entry(1, DatasetACL.AccessType.READ)), false, Set.of(group(9)));
        assertFalse(DatasetAccessGuard.forPublishedPage(() -> listed.allowed(7L, DatasetAccessGuard.Need.READ)));
        assertFalse(open.allowed(7L, DatasetAccessGuard.Need.READ), "the page scope ends with the call");
    }

    @Test
    @DisplayName("With entries only listed groups read; writing needs READ_WRITE")
    void entriesRestrictReadAndWrite() {
        var entries = List.of(entry(1, DatasetACL.AccessType.READ), entry(2, DatasetACL.AccessType.READ_WRITE));
        assertFalse(guard(entries, false, Set.of(group(9))).allowed(7L, DatasetAccessGuard.Need.READ), "not listed");
        assertTrue(guard(entries, false, Set.of(group(1))).allowed(7L, DatasetAccessGuard.Need.READ));
        assertFalse(guard(entries, false, Set.of(group(1))).allowed(7L, DatasetAccessGuard.Need.WRITE), "READ is not write");
        assertTrue(guard(entries, false, Set.of(group(2))).allowed(7L, DatasetAccessGuard.Need.WRITE));
        assertThrows(AccessDeniedException.class, () -> guard(entries, false, Set.of()).require(7L, DatasetAccessGuard.Need.READ));
    }

    @Test
    @DisplayName("Administrators reach every dataset")
    void adminBypasses() {
        var entries = List.of(entry(1, DatasetACL.AccessType.READ));
        assertTrue(guard(entries, true, Set.of()).allowed(7L, DatasetAccessGuard.Need.WRITE));
    }
}
