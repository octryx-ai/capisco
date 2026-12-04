package ai.octryx.capisco.application.service;

import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Registers the applications and their menus of all module descriptors (plugin JARs) at startup, keyed by module id. */
@Service
public class ModuleRegistry {

    private static final Logger log = LoggerFactory.getLogger(ModuleRegistry.class);

    private final List<CapiscoModuleDescriptor> descriptors;
    private final ApplicationRepository applicationRepository;
    private final ModuleMenuSync menus;

    public ModuleRegistry(List<CapiscoModuleDescriptor> descriptors,
                          ApplicationRepository applicationRepository,
                          MenuItemRepository menuItemRepository) {
        this.descriptors = descriptors;
        this.applicationRepository = applicationRepository;
        this.menus = new ModuleMenuSync(menuItemRepository);
    }

    public List<CapiscoModuleDescriptor> getDescriptors() {
        return descriptors;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void registerModules() {
        for (CapiscoModuleDescriptor module : descriptors) {
            try {
                registerModule(module);
            } catch (Exception e) {
                log.error("Module {} could not be registered", module.getId(), e);
            }
        }
    }

    private void registerModule(CapiscoModuleDescriptor module) {
        Application app = applicationRepository.findAll().stream()
            .filter(a -> module.getId().equals(a.getModuleId()))
            .findFirst()
            // Adopt applications of the same name created earlier by hand or by a seed
            .orElseGet(() -> applicationRepository.findAll().stream()
                .filter(a -> module.getName().equals(a.getName()))
                .findFirst()
                .orElseGet(Application::new));

        final boolean newlyCreated = app.getId() == null;
        app.setModuleId(module.getId());
        app.setName(module.getName());
        app.setDescription(module.getDescription());
        app.setIcon(module.getIcon());
        app.setColor(module.getColor());
        app.setType("MODULE");
        app.setStartPath(module.getStartPath());
        // New module applications go to the end of the tile list (the default 0 would put them first).
        if (newlyCreated && (app.getSortOrder() == null || app.getSortOrder() == 0)) {
            app.setSortOrder(100);
        }
        if (app.getActive() == null) {
            app.setActive(true);
        }
        // Set once only: a module somebody switched off stays off across restarts.
        if (app.getModuleEnabled() == null) {
            app.setModuleEnabled(true);
        }
        applyDefaultRoles(app, module);
        app = applicationRepository.save(app);

        menus.sync(module, app.getId());

        log.info("Module registered: {} {} -> application #{}", module.getId(), module.getVersion(), app.getId());
    }

    /**
     * The identity of a module's menu rows, the same in every installation, derived from module id and path.
     * Staging imports thus update the target's own rows in place instead of adding a second menu.
     */
    public static String sectionUuid(String moduleId) {
        return java.util.UUID.nameUUIDFromBytes(("module-menu-section:" + moduleId)
            .getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString();
    }

    public static String itemUuid(String moduleId, String path) {
        return java.util.UUID.nameUUIDFromBytes(("module-menu-item:" + moduleId + ":" + path)
            .getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString();
    }

    /**
     * Writes the audience a module ships with onto its application once: afterwards who gets in is the
     * installation's decision. The mark is only set when something was written, so a later default still arrives.
     */
    private void applyDefaultRoles(Application app, CapiscoModuleDescriptor module) {
        if (Boolean.TRUE.equals(app.getModuleRolesApplied())) {
            return;
        }
        List<String> declared = module.getDefaultRoles();
        if (declared == null || declared.isEmpty()) {
            return;
        }
        app.setRoles(new java.util.HashSet<>(declared));
        app.setModuleRolesApplied(true);
        log.info("Module {} ships a role default; application restricted to {}", module.getId(), declared);
    }
}
