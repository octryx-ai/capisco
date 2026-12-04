package ai.octryx.capisco.help;

import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Adds the two administration screens "Banner" and "Help pages" under the System section of the menu. Why a separate
 * initializer: the menu seed in MenuItemService only runs on an EMPTY table, so existing installations would never get
 * new entries.
 */
@Component
public class HelpMenuInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(HelpMenuInitializer.class);

    /** path, title, icon (lucide name), translation key. */
    static final List<String[]> ENTRIES = List.of(
            new String[]{"/system/banners", "Banner", "Megaphone", "navigation.banners"},
            new String[]{"/system/help", "Help pages", "BookOpen", "navigation.helpPages"});

    private final MenuItemRepository menuItems;

    public HelpMenuInitializer(MenuItemRepository menuItems) {
        this.menuItems = menuItems;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Optional<MenuItem> system = menuItems.findByTypeOrderByPositionAsc("section").stream()
                .filter(item -> item.getParentId() == null && "System".equalsIgnoreCase(item.getTitle()))
                .findFirst();
        if (system.isEmpty()) {
            log.warn("No System section in the menu - banner and help administration entries not added");
            return;
        }
        Set<String> existingPaths = new HashSet<>();
        for (MenuItem item : menuItems.findAll()) if (item.getPath() != null) existingPaths.add(item.getPath());

        int position = menuItems.findMaxPositionByParentId(system.get().getId());
        for (String[] entry : ENTRIES) {
            if (existingPaths.contains(entry[0])) continue;
            position += 10;
            MenuItem item = MenuItem.builder()
                    .title(entry[1])
                    .path(entry[0])
                    .icon(entry[2])
                    .translationKey(entry[3])
                    .position(position)
                    .parentId(system.get().getId())
                    .applicationId(system.get().getApplicationId())
                    .type("item")
                    .visible(true)
                    .external(false)
                    .roles(new HashSet<>(Set.of("ADMIN")))
                    .build();
            menuItems.save(item);
            log.info("Menu entry {} added under System", entry[0]);
        }
    }
}
