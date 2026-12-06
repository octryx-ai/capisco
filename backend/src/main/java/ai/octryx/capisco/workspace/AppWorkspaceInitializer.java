package ai.octryx.capisco.workspace;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Seeds the administration workspace once; never touches it again after an admin changed it. */
@Component
@org.springframework.core.annotation.Order(100)
public class AppWorkspaceInitializer implements ApplicationRunner {
    private final AppWorkspaceRepository workspaces;
    public AppWorkspaceInitializer(AppWorkspaceRepository workspaces) { this.workspaces = workspaces; }

    @Override @Transactional
    public void run(ApplicationArguments args) {
        if (workspaces.existsByBuiltInTrue() || workspaces.findByKey(AppWorkspaceRules.ADMIN_KEY).isPresent()) return;
        AppWorkspace admin = new AppWorkspace();
        admin.setKey(AppWorkspaceRules.ADMIN_KEY);
        admin.setName("Administration");
        admin.setDescription("Access, build tools and platform settings");
        admin.setIcon("Settings");
        admin.setColor(AppWorkspaceRules.COLORS.get(6));
        admin.setSortOrder(10000);
        admin.setBuiltIn(true);
        workspaces.save(admin);
    }
}
