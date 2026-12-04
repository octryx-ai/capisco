package ai.octryx.capisco.tenant;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The "own tenant" marker in the visible tenant list. The user interface preselects its tenant
 * picker with the user's own tenant.
 */
class VisibleTenantDTOTest {

    private static Tenant tenant(Long id, String name, String externalKey, Long parentId) {
        Tenant t = new Tenant();
        t.setId(id);
        t.setName(name);
        t.setExternalKey(externalKey);
        t.setParentId(parentId);
        return t;
    }

    @Test
    @DisplayName("Exactly the own tenant carries the marker")
    void yourOwnTenantIsMarked() {
        Tenant ownTenant = tenant(2L, "Regional", "20", 1L);
        Tenant kind = tenant(3L, "North", "21", 2L);

        assertTrue(VisibleTenantDTO.of(ownTenant, 2L).own());
        assertFalse(VisibleTenantDTO.of(kind, 2L).own());
    }

    @Test
    @DisplayName("An ADMIN without an own tenant: no entry is marked")
    void adminWithoutTenantHasNoneOfHisOwn() {
        Tenant host = tenant(1L, "Root", "0", null);

        assertFalse(VisibleTenantDTO.of(host, null).own());
    }

    @Test
    @DisplayName("externalKey stays the value from the business data")
    void theExternalKeyIsPassedThrough() {
        Tenant ownTenant = tenant(102L, "Partner Co", "T2", 1L);

        VisibleTenantDTO dto = VisibleTenantDTO.of(ownTenant, 102L);
        assertEquals("T2", dto.externalKey());
        assertEquals("Partner Co", dto.name());
    }
}
