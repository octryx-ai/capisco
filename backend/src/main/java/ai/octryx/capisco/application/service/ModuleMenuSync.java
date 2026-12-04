package ai.octryx.capisco.application.service;

import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import ai.octryx.capisco.moduleapi.ModuleMenuItem;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.Objects;

/** Keeps a module application's menu in line with its descriptor: one section plus the declared items. */
final class ModuleMenuSync {

    private static final Logger log = LoggerFactory.getLogger(ModuleRegistry.class);

    private final MenuItemRepository menuItemRepository;

    ModuleMenuSync(MenuItemRepository menuItemRepository) {
        this.menuItemRepository = menuItemRepository;
    }

    void sync(CapiscoModuleDescriptor module, Long appId) {
        healCopies(module, appId);
        String sectionUuid = ModuleRegistry.sectionUuid(module.getId());
        MenuItem section = menuItemRepository.findAll().stream()
            .filter(m -> "section".equals(m.getType()) && Objects.equals(m.getApplicationId(), appId))
            .min(java.util.Comparator.comparing((MenuItem m) -> !sectionUuid.equals(m.getUuid())))
            .map(found -> {
                // A section without a key gets the module's section key, so its title is translated.
                if (found.getTranslationKey() == null || found.getTranslationKey().isBlank()) {
                    found.setTranslationKey(sectionKey(module.getId()));
                    return menuItemRepository.save(found);
                }
                return found;
            })
            // A section of an earlier registration under another application id is adopted, not duplicated.
            .or(() -> menuItemRepository.findAll().stream()
                .filter(m -> "section".equals(m.getType())
                    && m.getApplicationId() == null
                    && module.getName().equals(m.getTitle()))
                .findFirst()
                .map(orphan -> {
                    orphan.setApplicationId(appId);
                    orphan.setTranslationKey(sectionKey(module.getId()));
                    orphan.setVisible(true);
                    return menuItemRepository.save(orphan);
                }))
            .orElseGet(() -> {
                MenuItem s = MenuItem.builder()
                    .title(module.getName())
                    .translationKey(sectionKey(module.getId()))
                    .type("section")
                    .position(menuItemRepository.findMaxPositionForTopLevel() + 10)
                    .visible(true)
                    .external(false)
                    .applicationId(appId)
                    .uuid(sectionUuid)
                    .build();
                return menuItemRepository.save(s);
            });
        if (!sectionUuid.equals(section.getUuid())) {
            section.setUuid(sectionUuid);
            section = menuItemRepository.save(section);
        }

        int position = 10;
        for (ModuleMenuItem item : module.getMenuItems()) {
            final int pos = position;
            MenuItem existing = menuItemRepository.findAll().stream()
                .filter(m -> item.path().equals(m.getPath()))
                .findFirst()
                .orElse(null);
            java.util.Set<String> roles = item.roles() == null
                ? java.util.Set.of() : new java.util.HashSet<>(item.roles());
            if (existing == null) {
                menuItemRepository.save(MenuItem.builder()
                    .uuid(ModuleRegistry.itemUuid(module.getId(), item.path()))
                    .title(item.title())
                    .translationKey(menuKey(item.path()))
                    .path(item.path())
                    .icon(item.icon())
                    .type("item")
                    .parentId(section.getId())
                    .position(pos)
                    .visible(true)
                    .external(false)
                    .applicationId(appId)
                    .roles(roles)
                    .build());
            } else {
                existing.setTitle(item.title());
                // Only when there is none: an administrator's own key survives a restart.
                if (existing.getTranslationKey() == null || existing.getTranslationKey().isBlank()) {
                    existing.setTranslationKey(menuKey(item.path()));
                }
                existing.setIcon(item.icon());
                existing.setParentId(section.getId());
                existing.setApplicationId(appId);
                existing.setRoles(roles);
                existing.setUuid(ModuleRegistry.itemUuid(module.getId(), item.path()));
                // The module's order: a module that reorders its menu reorders the sidebar.
                existing.setPosition(pos);
                menuItemRepository.save(existing);
            }
            position += 10;
        }
        removeUndeclared(module, appId);

        // An entry the module no longer declares is hidden, not deleted; only the module's own entries are touched.
        java.util.Set<String> declared = new java.util.HashSet<>();
        module.getMenuItems().forEach(item -> declared.add(item.path()));
        String own = module.getStartPath() + "/";
        for (MenuItem stale : menuItemRepository.findAll()) {
            if ("item".equals(stale.getType()) && Objects.equals(stale.getParentId(), section.getId())
                    && Objects.equals(stale.getApplicationId(), appId)
                    && stale.getPath() != null && stale.getPath().startsWith(own)
                    && !declared.contains(stale.getPath()) && !Boolean.FALSE.equals(stale.getVisible())) {
                stale.setVisible(false);
                menuItemRepository.save(stale);
                log.info("Module {}: menu entry {} is no longer declared and is hidden", module.getId(),
                        stale.getPath());
            }
        }
    }

    /** Removes entries this registration made for paths the module no longer declares; never hand-made ones. */
    private void removeUndeclared(CapiscoModuleDescriptor module, Long appId) {
        java.util.Set<String> declared = new java.util.HashSet<>();
        module.getMenuItems().forEach(i -> declared.add(i.path()));
        for (MenuItem m : menuItemRepository.findAll()) {
            if (!"item".equalsIgnoreCase(m.getType()) || m.getPath() == null || declared.contains(m.getPath())) continue;
            if (!Objects.equals(m.getApplicationId(), appId)) continue;
            if (!ModuleRegistry.itemUuid(module.getId(), m.getPath()).equals(m.getUuid())) continue;
            menuItemRepository.delete(m);
            log.info("Module {}: removed the menu entry {} it no longer declares", module.getId(), m.getPath());
        }
    }

    /**
     * Removes copies an earlier import left behind: one section and one item per declared path remain,
     * preferably those with the stable identity. Children of a removed section move to the kept one.
     */
    private void healCopies(CapiscoModuleDescriptor module, Long appId) {
        String sectionUuid = ModuleRegistry.sectionUuid(module.getId());
        List<MenuItem> sections = menuItemRepository.findAll().stream()
            .filter(m -> "section".equals(m.getType()) && Objects.equals(m.getApplicationId(), appId))
            .sorted(java.util.Comparator.comparing((MenuItem m) -> !sectionUuid.equals(m.getUuid()))
                .thenComparing(MenuItem::getId, java.util.Comparator.nullsLast(java.util.Comparator.naturalOrder())))
            .toList();
        if (sections.size() > 1) {
            MenuItem kept = sections.get(0);
            for (MenuItem extra : sections.subList(1, sections.size())) {
                for (MenuItem child : menuItemRepository.findAll()) {
                    if (Objects.equals(child.getParentId(), extra.getId())) {
                        child.setParentId(kept.getId());
                        menuItemRepository.save(child);
                    }
                }
                menuItemRepository.delete(extra);
                log.info("Module {}: removed a second menu section (#{}) left by an import", module.getId(), extra.getId());
            }
        }
        for (ModuleMenuItem item : module.getMenuItems()) {
            String stable = ModuleRegistry.itemUuid(module.getId(), item.path());
            List<MenuItem> copies = menuItemRepository.findAll().stream()
                .filter(m -> item.path().equals(m.getPath()) && "item".equalsIgnoreCase(m.getType())
                    && (m.getApplicationId() == null || Objects.equals(m.getApplicationId(), appId)))
                .sorted(java.util.Comparator.comparing((MenuItem m) -> !stable.equals(m.getUuid()))
                    .thenComparing(MenuItem::getId, java.util.Comparator.nullsLast(java.util.Comparator.naturalOrder())))
                .toList();
            for (MenuItem extra : copies.subList(Math.min(1, copies.size()), copies.size())) {
                menuItemRepository.delete(extra);
                log.info("Module {}: removed a second menu entry for {} (#{}) left by an import", module.getId(),
                    item.path(), extra.getId());
            }
        }
    }

    /** Translation key derived from the path, so every module entry can be translated; the English title stays the fallback. */
    private static String menuKey(String path) {
        return "menu." + path.replaceAll("^/", "").replace('/', '.');
    }

    private static String sectionKey(String moduleId) {
        return "menu.module." + moduleId;
    }
}
