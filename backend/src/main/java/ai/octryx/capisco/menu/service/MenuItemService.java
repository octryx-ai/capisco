package ai.octryx.capisco.menu.service;

import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
public class MenuItemService {

    private static final Logger logger = LoggerFactory.getLogger(MenuItemService.class);

    private final MenuItemRepository menuItemRepository;

    private ai.octryx.capisco.stage.StageService stageService;

    /** Optional so that plain unit tests can build the service; in the application it is always there. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setStageService(ai.octryx.capisco.stage.StageService stageService) {
        this.stageService = stageService;
    }

    private boolean onThisStage(String stages) {
        return stageService == null || stageService.allows(stages);
    }

    @Autowired
    public MenuItemService(MenuItemRepository menuItemRepository) {
        this.menuItemRepository = menuItemRepository;
    }

    @Transactional(readOnly = true)
    public List<MenuItem> getAllMenuItems() {
        return menuItemRepository.findAll();
    }

    @Transactional(readOnly = true)
    public Optional<MenuItem> getMenuItemById(Long id) {
        return menuItemRepository.findById(id);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getMenuStructure() {
        return MenuTree.build(menuItemRepository.findAll());
    }

    /** The global menu: only entries without an application (admin, system, cross-application). */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getMenuStructureForRoles(Set<String> roles) {
        List<MenuItem> accessibleItems = menuItemRepository.findAccessibleByRoles(roles).stream()
            .filter(item -> item.getApplicationId() == null)
            .filter(item -> onThisStage(item.getStages()))
            .collect(java.util.stream.Collectors.toList());
        return MenuTree.build(accessibleItems);
    }

    /** Menu tree of exactly one application, filtered by role. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getMenuStructureForRolesAndApplication(Set<String> roles, Long applicationId) {
        List<MenuItem> accessibleItems = menuItemRepository.findAccessibleByRoles(roles).stream()
            .filter(item -> applicationId.equals(item.getApplicationId()))
            .filter(item -> onThisStage(item.getStages()))
            .collect(java.util.stream.Collectors.toList());
        return MenuTree.build(accessibleItems);
    }

    @Transactional
    public MenuItem createMenuItem(MenuItem menuItem) {
        if (menuItem.getPosition() == null) {
            Integer maxPosition;
            if (menuItem.getParentId() == null) {
                maxPosition = menuItemRepository.findMaxPositionForTopLevel();
            } else {
                maxPosition = menuItemRepository.findMaxPositionByParentId(menuItem.getParentId());
            }
            menuItem.setPosition(maxPosition + 10); // Gap of 10 for easy reordering
        }
        return menuItemRepository.save(menuItem);
    }

    /**
     * Changes an existing menu item field by field: the stored entry is the truth, the form sends only what it knows.
     * applicationId and uuid are never taken from the request, so they cannot be lost.
     */
    @Transactional
    public MenuItem updateMenuItem(Long id, MenuItem menuItem) {
        return menuItemRepository.findById(id)
            .map(existing -> {
                // Mandatory fields: only adopt them when something was supplied.
                if (menuItem.getTitle() != null) {
                    existing.setTitle(menuItem.getTitle());
                }
                if (menuItem.getType() != null) {
                    existing.setType(menuItem.getType());
                }
                if (menuItem.getPosition() != null) {
                    existing.setPosition(menuItem.getPosition());
                }

                // Form fields: null means "cleared", the form sends them on every change.
                existing.setTranslationKey(menuItem.getTranslationKey());
                existing.setPath(menuItem.getPath());
                existing.setIcon(menuItem.getIcon());
                Long previousParentId = existing.getParentId();
                Long nextParentId = menuItem.getParentId();
                existing.setParentId(nextParentId);
                if (nextParentId != null && !Objects.equals(nextParentId, previousParentId)) {
                    menuItemRepository.findById(nextParentId)
                        .ifPresent(parent -> existing.setApplicationId(parent.getApplicationId()));
                }
                existing.setComponent(menuItem.getComponent());
                if (menuItem.getRoles() != null) {
                    existing.setRoles(menuItem.getRoles());
                }
                if (menuItem.getExternal() != null) {
                    existing.setExternal(menuItem.getExternal());
                }
                if (menuItem.getVisible() != null) {
                    existing.setVisible(menuItem.getVisible());
                }
                // the stage marker: sent = set ("" clears it), not sent = kept
                if (menuItem.getStages() != null) {
                    existing.setStages(menuItem.getStages().isBlank() ? null : menuItem.getStages().trim());
                }

                return menuItemRepository.save(existing);
            })
            .orElseThrow(() -> new NoSuchElementException("Menu item not found with id: " + id));
    }

    @Transactional
    public void deleteMenuItem(Long id) {
        menuItemRepository.deleteById(id);
    }

    @Transactional
    public void reorderMenuItems(Long id, Integer newPosition) {
        logger.debug("Reordering menu item {} to position {}", id, newPosition);

        MenuItem item = menuItemRepository.findById(id)
            .orElseThrow(() -> new NoSuchElementException("Menu item not found with id: " + id));

        Integer oldPosition = item.getPosition();

        if (oldPosition.equals(newPosition)) {
            logger.debug("No change in position. Skipping reorder.");
            return;
        }

        List<MenuItem> siblings;
        if (item.getParentId() == null) {
            siblings = menuItemRepository.findByParentIdIsNullOrderByPositionAsc();
        } else {
            siblings = menuItemRepository.findByParentIdOrderByPositionAsc(item.getParentId());
        }

        logger.debug("Found {} siblings for menu item", siblings.size());

        item.setPosition(newPosition);
        menuItemRepository.save(item);

        normalizePositions(siblings);
        logger.debug("Normalized positions for siblings");
    }

    /** Swaps the positions of two sibling menu items. */
    @Transactional
    public void swapMenuItemPositions(Long itemId, Long targetItemId, String direction) {
        logger.debug("Swapping positions between item {} and target {} with direction {}",
                     itemId, targetItemId, direction);

        MenuItem item = menuItemRepository.findById(itemId)
            .orElseThrow(() -> new NoSuchElementException("Menu item not found with id: " + itemId));

        MenuItem targetItem = menuItemRepository.findById(targetItemId)
            .orElseThrow(() -> new NoSuchElementException("Target item not found with id: " + targetItemId));

        boolean sameParent = false;
        if (item.getParentId() == null && targetItem.getParentId() == null) {
            sameParent = true;
        } else if (item.getParentId() != null && item.getParentId().equals(targetItem.getParentId())) {
            sameParent = true;
        }

        if (!sameParent) {
            logger.warn("Items must be siblings (have the same parent). item parent: {}, target parent: {}",
                      item.getParentId(), targetItem.getParentId());
            throw new IllegalArgumentException("Items must be siblings (have the same parent)");
        }

        logger.debug("Current positions - Item {}: {}, Target {}: {}",
                     itemId, item.getPosition(), targetItemId, targetItem.getPosition());

        Integer tempPosition = item.getPosition();

        // Equal positions: move the item just before or after the target.
        if (tempPosition.equals(targetItem.getPosition())) {
            if ("up".equals(direction)) {
                item.setPosition(targetItem.getPosition() - 5);
            } else {
                item.setPosition(targetItem.getPosition() + 5);
            }
        } else {
            item.setPosition(targetItem.getPosition());
            targetItem.setPosition(tempPosition);
        }

        menuItemRepository.save(item);
        menuItemRepository.save(targetItem);

        logger.debug("Positions swapped - Item {}: {}, Target {}: {}",
                     itemId, item.getPosition(), targetItemId, targetItem.getPosition());

        List<MenuItem> siblings;
        if (item.getParentId() == null) {
            siblings = menuItemRepository.findByParentIdIsNullOrderByPositionAsc();
        } else {
            siblings = menuItemRepository.findByParentIdOrderByPositionAsc(item.getParentId());
        }

        normalizePositions(siblings);
    }

    /** Renumbers positions 10, 20, 30, ... so no two siblings share one. */
    @Transactional
    private void normalizePositions(List<MenuItem> items) {
        logger.debug("Normalizing positions for {} items", items.size());

        items.sort(Comparator.comparing(MenuItem::getPosition));

        int positionGap = 10;
        int position = positionGap;

        for (MenuItem item : items) {
            item.setPosition(position);
            position += positionGap;
        }

        menuItemRepository.saveAll(items);
        logger.debug("Saved normalized positions for {} items", items.size());
    }

    /** A fresh installation gets only the admin menus; business applications come from the App Builder or modules. */
    @PostConstruct
    @Transactional
    public void initializeDefaultMenuItems() {
        if (menuItemRepository.count() == 0) {
            logger.info("Initializing default menu items");

            // Admin areas (ROLE_ADMIN only)
            MenuItem development = saveSection("Development", 18, true);
            saveItem(development, "App Builder", "/appbuilder", "LayoutTemplate", 10, true);
            saveItem(development, "Workflows", "/workflows", "Workflow", 20, true);
            saveItem(development, "List Manager", "/list-manager", "List", 30, true);
            saveItem(development, "Scripts", "/scripts", "Code", 40, true);
            saveItem(development, "Custom Widgets", "/appbuilder/custom-widgets", "Puzzle", 50, true);
            saveItem(development, "Forms", "/appbuilder/forms", "PanelTop", 60, true);
            saveItem(development, "Applications", "/applications-management", "AppWindow", 70, true);

            MenuItem system = saveSection("System", 20, true);
            saveItem(system, "Users", "/users", "Users", 10, true);
            saveItem(system, "Groups", "/groups", "UsersRound", 20, true);
            saveItem(system, "Roles", "/roles", "ShieldCheck", 30, true);
            saveItem(system, "ACL", "/acl-management", "Lock", 35, true);
            saveItem(system, "Tenants", "/tenants", "Building", 40, true);
            saveItem(system, "Authentication", "/auth-settings", "KeyRound", 45, true);
            saveItem(system, "Messaging", "/system/messaging", "Inbox", 50, true);
            saveItem(system, "Languages", "/language-management", "Languages", 60, true);

            MenuItem dataManagement = saveSection("Data Management", 40, true);
            saveItem(dataManagement, "Datasources", "/data-management/datasources", "Database", 10, true);
            saveItem(dataManagement, "Datasets", "/data-management/datasets", "Table", 20, true);
            saveItem(dataManagement, "Ontology", "/ontology", "Network", 25, true);
            saveItem(dataManagement, "Cloud Accounts", "/data-management/cloud-accounts", "Cloud", 30, true);

            logger.info("Default menu items created");
        }
    }

    private MenuItem saveSection(String title, int position, boolean adminOnly) {
        MenuItem.MenuItemBuilder builder = MenuItem.builder()
            .title(title)
            .type("section")
            .position(position)
            .visible(true);
        if (adminOnly) {
            builder.roles(new HashSet<>(Arrays.asList("ADMIN")));
        }
        return menuItemRepository.save(builder.build());
    }

    private MenuItem saveItem(MenuItem parent, String title, String path, String icon, int position, boolean adminOnly) {
        MenuItem.MenuItemBuilder builder = MenuItem.builder()
            .title(title)
            .path(path)
            .icon(icon)
            .position(position)
            .parentId(parent.getId())
            .type("item")
            .visible(true);
        if (adminOnly) {
            builder.roles(new HashSet<>(Arrays.asList("ADMIN")));
        }
        return menuItemRepository.save(builder.build());
    }
}
