package ai.octryx.capisco.application.service;

import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import ai.octryx.capisco.menu.service.MenuItemService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
public class ApplicationService {

    private final ApplicationRepository applicationRepository;
    private final MenuItemRepository menuItemRepository;
    private final MenuItemService menuItemService;
    private final ApplicationAccessService applicationAccess;
    private final ModuleSwitch moduleSwitch;

    public ApplicationService(ApplicationRepository applicationRepository,
                              MenuItemRepository menuItemRepository,
                              MenuItemService menuItemService,
                              ApplicationAccessService applicationAccess,
                              ModuleSwitch moduleSwitch) {
        this.applicationRepository = applicationRepository;
        this.menuItemRepository = menuItemRepository;
        this.menuItemService = menuItemService;
        this.applicationAccess = applicationAccess;
        this.moduleSwitch = moduleSwitch;
    }

    /**
     * Active applications visible for these roles (rule of {@link ApplicationAccessService}), each with its menu tree.
     * A missing start path is derived from the menu here only; the administration keeps seeing the stored value.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getApplicationsForRoles(Set<String> roles) {
        return applicationRepository.findByActiveTrueOrderBySortOrderAscNameAsc().stream()
            .filter(moduleSwitch::isOn)
            .filter(app -> applicationAccess.isVisible(app, roles))
            .map(app -> {
                Map<String, Object> dto = toDto(app);
                List<Map<String, Object>> menu =
                    menuItemService.getMenuStructureForRolesAndApplication(roles, app.getId());
                dto.put("menu", menu);
                if (!hasText(app.getStartPath())) {
                    dto.put("startPath", firstMenuPath(menu));
                }
                return dto;
            })
            .collect(Collectors.toList());
    }

    /**
     * Where an application without a start path opens: the first visible, internal menu entry other than "/".
     * The menu is already role-filtered, so this is a page the user may open; null when there is none.
     */
    static String firstMenuPath(List<?> menu) {
        if (menu == null) {
            return null;
        }
        for (Object entry : menu) {
            if (!(entry instanceof Map<?, ?> node)) {
                continue;
            }
            if (Boolean.FALSE.equals(node.get("visible"))) {
                continue;
            }
            if (!Boolean.TRUE.equals(node.get("external"))
                    && node.get("path") instanceof String path
                    && hasText(path) && !"/".equals(path.trim())) {
                return path.trim();
            }
            if (node.get("children") instanceof List<?> children) {
                String deeper = firstMenuPath(children);
                if (deeper != null) {
                    return deeper;
                }
            }
        }
        return null;
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAllApplications() {
        return applicationRepository.findAllByOrderBySortOrderAscNameAsc().stream()
            .map(this::toDto)
            .collect(Collectors.toList());
    }

    @Transactional
    public Application create(Application application) {
        application.setId(null);
        application.setSlug(AddressSlug.clean(application.getSlug()));
        requireFreeAddress(null, application.getSlug());
        return applicationRepository.save(application);
    }

    /** Another application already answers to this address (409 at the controller). */
    public static class AddressTakenException extends RuntimeException {
        public AddressTakenException(String address) {
            super("Another application already uses the address /" + address);
        }
    }

    /**
     * Refuses a new maintained address another application already answers to (maintained or derived from its name).
     * Existing same-name pairs stay editable, so the rename that separates them can be saved.
     */
    private void requireFreeAddress(Long selfId, String address) {
        if (address == null) return;
        boolean taken = applicationRepository.findAll().stream()
            .filter(other -> !Objects.equals(other.getId(), selfId))
            .anyMatch(other -> address.equals(AddressSlug.of(other)));
        if (taken) throw new AddressTakenException(address);
    }

    /**
     * Changes an application field by field, never {@code moduleId}: it is the key {@link ModuleRegistry} finds the
     * module's application by, and losing it would create a duplicate (pinned by {@code ApplicationUpdateTest}).
     */
    @Transactional
    public Optional<Application> update(Long id, Application updates) {
        return applicationRepository.findById(id).map(existing -> {
            existing.setName(updates.getName());
            // The address: null = not sent (older forms, scripts) - stays; "" clears it.
            if (updates.getSlug() != null) {
                String address = AddressSlug.clean(updates.getSlug());
                if (address != null && !address.equals(existing.getSlug())) {
                    requireFreeAddress(existing.getId(), address);
                }
                existing.setSlug(address);
            }
            existing.setDescription(updates.getDescription());
            existing.setIcon(updates.getIcon());
            existing.setColor(updates.getColor());
            if (updates.getType() != null) {
                existing.setType(updates.getType());
            }
            existing.setExternalUrl(updates.getExternalUrl());
            existing.setStartPath(updates.getStartPath());
            existing.setStages(updates.getStages());
            if (updates.getSortOrder() != null) {
                existing.setSortOrder(updates.getSortOrder());
            }
            if (updates.getActive() != null) {
                existing.setActive(updates.getActive());
            }
            // Only for an application with a module behind it. Setting it on
            // one built here would store a flag that nothing reads, and it
            // would read as if such an application could be switched off too.
            if (updates.getModuleEnabled() != null && existing.getModuleId() != null) {
                existing.setModuleEnabled(updates.getModuleEnabled());
            }
            if (updates.getRoles() != null) {
                existing.setRoles(updates.getRoles());
            }
            return applicationRepository.save(existing);
        });
    }

    /** Deleting releases the menu sections (application_id -> null). */
    @Transactional
    public boolean delete(Long id) {
        if (!applicationRepository.existsById(id)) {
            return false;
        }
        menuItemRepository.findAll().stream()
            .filter(item -> Objects.equals(item.getApplicationId(), id))
            .forEach(item -> {
                item.setApplicationId(null);
                menuItemRepository.save(item);
            });
        applicationRepository.deleteById(id);
        return true;
    }

    /**
     * Assigns exactly the passed top-level sections to the application (children
     * follow their parent); previous sections of the application that are
     * missing are released.
     */
    @Transactional
    public void assignSections(Long applicationId, List<Long> sectionIds) {
        Set<Long> wanted = new HashSet<>(sectionIds == null ? List.of() : sectionIds);
        List<MenuItem> all = menuItemRepository.findAll();

        Map<Long, List<MenuItem>> childrenByParent = all.stream()
            .filter(item -> item.getParentId() != null)
            .collect(Collectors.groupingBy(MenuItem::getParentId));

        for (MenuItem item : all) {
            if (item.getParentId() != null) {
                continue; // only top level here; children follow below
            }
            boolean shouldBelong = wanted.contains(item.getId());
            boolean belongs = Objects.equals(item.getApplicationId(), applicationId);
            if (shouldBelong == belongs) {
                continue;
            }
            Long newAppId = shouldBelong ? applicationId : null;
            item.setApplicationId(newAppId);
            menuItemRepository.save(item);
            for (MenuItem child : childrenByParent.getOrDefault(item.getId(), List.of())) {
                child.setApplicationId(newAppId);
                menuItemRepository.save(child);
            }
        }
    }

    /** All top-level sections with their current application assignment (for administration). */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getSectionAssignments() {
        return menuItemRepository.findAll().stream()
            .filter(item -> item.getParentId() == null && "section".equals(item.getType()))
            .sorted(Comparator.comparing(MenuItem::getPosition, Comparator.nullsLast(Comparator.naturalOrder())))
            .map(item -> {
                Map<String, Object> dto = new LinkedHashMap<>();
                dto.put("id", item.getId());
                dto.put("title", item.getTitle());
                dto.put("applicationId", item.getApplicationId());
                return dto;
            })
            .collect(Collectors.toList());
    }

    private Map<String, Object> toDto(Application app) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", app.getId());
        dto.put("name", app.getName());
        // maintained address (administration) and the one the application answers to (navigation)
        dto.put("slug", app.getSlug());
        dto.put("address", AddressSlug.of(app));
        dto.put("moduleId", app.getModuleId());
        dto.put("description", app.getDescription());
        dto.put("icon", app.getIcon());
        dto.put("color", app.getColor());
        dto.put("type", app.getType());
        dto.put("externalUrl", app.getExternalUrl());
        dto.put("startPath", app.getStartPath());
        // the administration edits it - missing here, its next save would clear the marker
        dto.put("stages", app.getStages());
        dto.put("sortOrder", app.getSortOrder());
        dto.put("active", app.getActive());
        dto.put("moduleEnabled", app.getModuleEnabled());
        dto.put("roles", app.getRoles());
        return dto;
    }
}
