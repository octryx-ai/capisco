package ai.octryx.capisco.tenant.alias;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface TenantAliasRepository extends JpaRepository<TenantAlias, Long> {

    List<TenantAlias> findByTenantIdOrderByAliasKeyAsc(Long tenantId);

    Optional<TenantAlias> findByAliasKey(String aliasKey);

    boolean existsByAliasKey(String aliasKey);

    long countByTenantId(Long tenantId);
}
