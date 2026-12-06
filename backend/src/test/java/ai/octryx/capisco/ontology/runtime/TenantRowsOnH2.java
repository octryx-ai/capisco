package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.ontology.Stub;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantFilterService;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/** An H2 database read through the production tenant filter, signed in as a tenant user or as an administrator. */
final class TenantRowsOnH2 {

    final JdbcTemplate h2 = new JdbcTemplate(new DriverManagerDataSource(
            "jdbc:h2:mem:tenantrows" + System.nanoTime() + ";DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", ""));
    final List<String> executed = new ArrayList<>();
    private TenantFilterService filter;

    void signInToTenant(String dataId) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "clerk", "n/a", List.of(new SimpleGrantedAuthority("ROLE_USER"))));
        Tenant tenant = new Tenant("Tenant " + dataId, null);
        tenant.setId(1L);
        tenant.setExternalKey(dataId);
        User user = new User();
        user.setUsername("clerk");
        user.setRoles(new HashSet<>(Set.of("USER")));
        user.setGroups(new HashSet<>());
        user.setActive(true);
        user.setAssignedTenant(tenant);
        UserRepository users = Stub.of(UserRepository.class).on("findByUsername", a -> Optional.of(user)).get();
        TenantRepository tenants = Stub.of(TenantRepository.class).on("findAll", a -> List.of(tenant)).get();
        filter = new TenantFilterService(new TenantContextService(users, tenants), new SQLQueryModifier());
    }

    void signInAsAdministrator() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "root", "n/a", List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
        User admin = new User();
        admin.setUsername("root");
        admin.setRoles(new HashSet<>(Set.of("ADMIN")));
        admin.setActive(true);
        UserRepository users = Stub.of(UserRepository.class).on("findByUsername", a -> Optional.of(admin)).get();
        filter = new TenantFilterService(new TenantContextService(users, Stub.of(TenantRepository.class).get()),
                new SQLQueryModifier());
    }

    /** The production row reader's tenant step, then the statement with its bound values on H2. */
    ObjectRows rows() {
        DataSource source = new DataSource();
        source.setName("plant");
        source.setTenantColumn("tenant_id");
        return (datasetId, statement, limit) -> {
            String scoped = filter.apply(statement.sql(), source, TenantFilterService.Mode.AUTOMATIC);
            executed.add(scoped);
            return h2.queryForList(scoped + " LIMIT " + limit, statement.parameters().toArray());
        };
    }
}
