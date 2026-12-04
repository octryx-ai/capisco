package ai.octryx.capisco.application.service;

import ai.octryx.capisco.moduleapi.ModuleTenantKeyKind;
import ai.octryx.capisco.tenant.NoTenantException;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantKeyKind;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** The module's key kind reaches the host unchanged - a property kind keeps its key. */
class ModuleTenantScopeServiceTest {

    @Test
    @DisplayName("PLATFORM_ID asks for the data id, a property kind for that property")
    void theKindIsPassedThrough() {
        TenantContextService host = new TenantContextService(null, null) {
            @Override
            public Optional<Set<String>> visibleTenantKeys(TenantKeyKind kind) {
                return Optional.of(Set.of(kind.toString()));
            }
        };
        ModuleTenantScopeService scope = new ModuleTenantScopeService(host);

        assertEquals(Set.of("DATA_ID"), scope.visibleTenantKeys(ModuleTenantKeyKind.PLATFORM_ID).orElseThrow());
        assertEquals(Set.of("PROPERTY:partner_id"),
                scope.visibleTenantKeys(ModuleTenantKeyKind.property("partner_id")).orElseThrow());
    }

    @Test
    @DisplayName("A user without a tenant gets the empty set, not 'no restriction'")
    void withoutATenantNothing() {
        TenantContextService host = new TenantContextService(null, null) {
            @Override
            public Optional<Set<String>> visibleTenantKeys(TenantKeyKind kind) {
                throw new NoTenantException("no tenant", "k");
            }
        };

        assertEquals(Optional.of(Set.of()), new ModuleTenantScopeService(host)
                .visibleTenantKeys(ModuleTenantKeyKind.property("partner_id")));
    }

    @Test
    @DisplayName("A malformed property key is refused when the kind is built")
    void aMalformedKeyIsRefused() {
        assertThrows(IllegalArgumentException.class, () -> ModuleTenantKeyKind.property("Partner Id"));
    }
}
