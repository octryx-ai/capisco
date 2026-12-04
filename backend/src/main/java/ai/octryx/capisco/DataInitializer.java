package ai.octryx.capisco;

import ai.octryx.capisco.role.AppRole;
import ai.octryx.capisco.role.AppRoleRepository;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.workflow.service.WorkflowService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates the roles the application cannot be operated without, such as {@code SYSTEM}. They are created in code
 * because the schema comes from {@code ddl-auto: update}, so a fresh installation has no database script that could
 * seed them.
 */
@Component
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    @Autowired
    private AppRoleRepository appRoleRepository;

    @Override
    @Transactional // Ensure operations run within a transaction
    public void run(String... args) throws Exception {
        log.info("Checking for default application roles...");

        // Empty delivery: only the roles the application needs itself - no
        // example roles.
        createAppRoleIfNotExists("ADMIN", "Administrator with full application access", false);
        createAppRoleIfNotExists("USER", "Standard user with basic application access", false);
        // Without this role a system flow can only be started with no logged-in
        // caller: the check existed (WorkflowService.ROLE_SYSTEM), the role did
        // not. Marked as technical so that it does not look like a business role
        // in the pick lists - for whoever holds it, it lifts the tenant
        // separation.
        createAppRoleIfNotExists(WorkflowService.ROLE_SYSTEM,
                "Technical account only: may trigger system workflows, which process all tenants."
                + " Never assign to a person.", true);
        // Whose own reads and writes reach every tenant; separate from SYSTEM,
        // which only says who may start a run that walks every tenant.
        createAppRoleIfNotExists(TenantContextService.ALL_TENANTS_ROLE,
                "Technical account only: reads and writes across every tenant. Grants no"
                + " administrative permission - it only widens which tenants' rows the"
                + " account's other roles apply to. Never assign to a person.", true);

        log.info("Default application role check complete.");
    }

    private void createAppRoleIfNotExists(String roleName, String description, boolean technical) {
        AppRole present = appRoleRepository.findByRoleName(roleName).orElse(null);
        if (present == null) {
            appRoleRepository.save(new AppRole(roleName, description, technical));
            log.info("Created default application role: {}", roleName);
            return;
        }
        // Fill in a missing marker on existing installations, so a SYSTEM role is not left unmarked.
        // Only in the stricter direction: a role deliberately unmarked is not overwritten.
        if (technical && !present.isTechnical()) {
            present.setTechnical(true);
            appRoleRepository.save(present);
            log.info("Marked existing application role {} as technical", roleName);
        }
    }
}
