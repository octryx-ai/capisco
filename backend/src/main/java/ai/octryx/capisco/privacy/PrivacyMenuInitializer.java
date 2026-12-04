package ai.octryx.capisco.privacy;

import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.Set;

/**
 * Adds the administration screen "Personal data" (per-field masking decisions and masking policies) under the
 * System section of the menu, like HelpMenuInitializer: only when the path is missing, so an entry an
 * administrator moved or renamed stays as it is.
 */
@Component
public class PrivacyMenuInitializer implements ApplicationRunner {

    static final String PATH = "/system/personal-data";
    private static final Logger log = LoggerFactory.getLogger(PrivacyMenuInitializer.class);

    private final MenuItemRepository menuItems;

    public PrivacyMenuInitializer(MenuItemRepository menuItems) {
        this.menuItems = menuItems;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        var system = menuItems.findByTypeOrderByPositionAsc("section").stream()
                .filter(item -> item.getParentId() == null && "System".equalsIgnoreCase(item.getTitle()))
                .findFirst();
        if (system.isEmpty()) {
            log.warn("No System section in the menu - personal data administration entry not added");
            return;
        }
        for (MenuItem item : menuItems.findAll()) {
            if (PATH.equals(item.getPath())) {
                return;
            }
        }
        menuItems.save(MenuItem.builder()
                .title("Personal data")
                .path(PATH)
                .icon("ShieldCheck")
                .translationKey("navigation.personalData")
                .position(menuItems.findMaxPositionByParentId(system.get().getId()) + 10)
                .parentId(system.get().getId())
                .applicationId(system.get().getApplicationId())
                .type("item")
                .visible(true)
                .external(false)
                .roles(new HashSet<>(Set.of("ADMIN")))
                .build());
        log.info("Menu entry {} added under System", PATH);
    }
}
