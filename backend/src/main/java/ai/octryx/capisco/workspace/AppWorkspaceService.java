package ai.octryx.capisco.workspace;

import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ApplicationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
public class AppWorkspaceService {
    /** Applications in no workspace still have to be reachable: they gather here. */
    static final String UNASSIGNED_KEY = "applications";

    private final AppWorkspaceRepository workspaces;
    private final ApplicationService applications;
    private final ApplicationRepository applicationRepository;

    public AppWorkspaceService(AppWorkspaceRepository workspaces, ApplicationService applications, ApplicationRepository applicationRepository) {
        this.workspaces = workspaces; this.applications = applications; this.applicationRepository = applicationRepository;
    }

    /**
     * Workspaces this user sees, each with only the applications they may open, plus those they own or build in, with
     * {@code myRole} (owner, builder or null). Unassigned applications go to a trailing "Applications" workspace.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> mine(Set<String> roles, String username) {
        boolean admin = roles.contains("ADMIN");
        Map<Long, Map<String, Object>> visible = new LinkedHashMap<>();
        for (Map<String, Object> app : applications.getApplicationsForRoles(roles))
            visible.put(((Number) app.get("id")).longValue(), app);

        List<Map<String, Object>> out = new ArrayList<>();
        Set<Long> placed = new HashSet<>();
        // The administration workspace always comes last, whatever sort order others use.
        List<AppWorkspace> ordered = new ArrayList<>(workspaces.findAllByOrderBySortOrderAscNameAsc());
        ordered.sort(Comparator.comparing(AppWorkspace::isBuiltIn));
        for (AppWorkspace ws : ordered) {
            if (ws.isBuiltIn() && !admin) continue;
            List<Map<String, Object>> apps = ws.getApplicationIds().stream().map(visible::get).filter(Objects::nonNull).collect(Collectors.toList());
            placed.addAll(ws.getApplicationIds());
            String role = username == null ? null
                    : ws.getOwners().contains(username) ? "owner" : ws.getBuilders().contains(username) ? "builder" : null;
            if (apps.isEmpty() && !ws.isBuiltIn() && role == null) continue;
            Map<String, Object> d = dto(ws, apps);
            // Who is a member is for the workspace settings, not for every reader.
            d.remove("builders");
            d.remove("owners");
            d.put("myRole", role);
            out.add(d);
        }
        List<Map<String, Object>> rest =
                visible.entrySet().stream()
                        .filter(e -> !placed.contains(e.getKey()))
                        .map(Map.Entry::getValue)
                        .collect(Collectors.toList());
        if (!rest.isEmpty()) {
            Map<String, Object> unassigned = new LinkedHashMap<>();
            unassigned.put("id", UNASSIGNED_KEY);
            unassigned.put("key", UNASSIGNED_KEY);
            unassigned.put("name", "Applications");
            unassigned.put("description", "Applications not yet assigned to a workspace");
            unassigned.put("icon", "LayoutGrid");
            unassigned.put("color", AppWorkspaceRules.COLORS.get(0));
            unassigned.put("builtIn", false);
            unassigned.put("virtual", true);
            unassigned.put("applications", rest);
            // Before the administration workspace, which always comes last for admins.
            int adminIndex = -1;
            for (int i = 0; i < out.size(); i++)
                if (Boolean.TRUE.equals(out.get(i).get("builtIn"))) adminIndex = i;
            if (adminIndex >= 0) out.add(adminIndex, unassigned); else out.add(unassigned);
        }
        return out;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> all() {
        // A deleted application drops out here, so the next save does not trip over it.
        Set<Long> known = applicationRepository.findAll().stream().map(Application::getId).collect(Collectors.toSet());
        return workspaces.findAllByOrderBySortOrderAscNameAsc().stream()
                .map(
                        ws -> {
                            Map<String, Object> d = dto(ws, null);
                            d.put(
                                    "applicationIds",
                                    ws.getApplicationIds().stream()
                                            .filter(known::contains)
                                            .collect(Collectors.toList()));
                            return d;
                        })
                .collect(Collectors.toList());
    }

    public List<String> problems(AppWorkspaceRules.Input in, Long id) {
        Set<Long> known = applicationRepository.findAll().stream().map(Application::getId).collect(Collectors.toSet());
        List<String> problems = new ArrayList<>(AppWorkspaceRules.problems(in, known));
        if (in != null && in.key() != null)
            workspaces
                    .findByKey(in.key())
                    .filter(other -> !other.getId().equals(id))
                    .ifPresent(
                            other ->
                                    problems.add(
                                            "Key \""
                                                    + in.key()
                                                    + "\" is already used by "
                                                    + other.getName()));
        if (in != null && UNASSIGNED_KEY.equals(in.key()))
            problems.add("Key \"" + UNASSIGNED_KEY + "\" is reserved");
        if (in != null && in.applicationIds() != null) problems.addAll(ownedElsewhere(in.applicationIds(), id));
        return problems;
    }

    /** An application belongs to exactly one workspace: listing it in a second one is refused. */
    private List<String> ownedElsewhere(List<Long> applicationIds, Long id) {
        List<String> out = new ArrayList<>();
        Map<Long, String> names = new HashMap<>();
        applicationRepository.findAll().forEach(a -> names.put(a.getId(), a.getName()));
        for (AppWorkspace other : workspaces.findAllByOrderBySortOrderAscNameAsc()) {
            if (other.getId().equals(id)) continue;
            for (Long app : applicationIds)
                if (other.getApplicationIds().contains(app))
                    out.add("Application \"" + names.getOrDefault(app, String.valueOf(app))
                            + "\" already belongs to workspace " + other.getName()
                            + "; use \"Move\" or \"Copy application to workspace\"");
        }
        return out;
    }

    @Transactional
    public AppWorkspace create(AppWorkspaceRules.Input in) {
        AppWorkspace ws = new AppWorkspace();
        apply(ws, in);
        return workspaces.save(ws);
    }

    /**
     * The key is fixed once a workspace exists: translations hang off it and users
     * remember their active workspace by it. A different key in the input is ignored.
     */
    @Transactional
    public Optional<AppWorkspace> update(Long id, AppWorkspaceRules.Input in) {
        return workspaces.findById(id).map(ws -> {
            String fixedKey = ws.getKey();
            apply(ws, in);
            ws.setKey(fixedKey);
            return workspaces.save(ws);
        });
    }

    /** @return empty when not found; the deleted workspace's key, or null when it may not be deleted. */
    @Transactional
    public Optional<Optional<String>> delete(Long id) {
        return workspaces.findById(id).map(ws -> {
            if (ws.isBuiltIn()) return Optional.<String>empty();
            workspaces.delete(ws);
            return Optional.of(ws.getKey());
        });
    }

    public Optional<AppWorkspace> find(Long id) { return workspaces.findById(id); }

    private static void apply(AppWorkspace ws, AppWorkspaceRules.Input in) {
        ws.setKey(in.key()); ws.setName(in.name().trim());
        ws.setDescription(in.description() == null || in.description().isBlank() ? null : in.description().trim());
        ws.setIcon(in.icon()); ws.setColor(AppWorkspaceRules.normalizeColor(in.color()));
        if (in.sortOrder() != null) ws.setSortOrder(in.sortOrder());
        ws.setApplicationIds(in.applicationIds() == null ? List.of() : in.applicationIds());
        ws.setStartPath(AppWorkspaceRules.normalizeStartPath(in.startPath()));
        if (in.builders() != null) ws.setBuilders(in.builders().stream().map(String::trim).toList());
        if (in.owners() != null) ws.setOwners(in.owners().stream().map(String::trim).toList());
    }

    static Map<String, Object> dto(AppWorkspace ws, List<Map<String, Object>> apps) {
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("id", ws.getId());
        d.put("key", ws.getKey());
        d.put("name", ws.getName());
        d.put("description", ws.getDescription());
        d.put("icon", ws.getIcon());
        d.put("color", ws.getColor());
        d.put("sortOrder", ws.getSortOrder());
        d.put("builtIn", ws.isBuiltIn());
        d.put("startPath", ws.getStartPath());
        d.put("theme", WorkspaceTheme.read(ws.getTheme()));
        d.put("builders", new ArrayList<>(ws.getBuilders()));
        d.put("owners", new ArrayList<>(ws.getOwners()));
        if (apps != null) d.put("applications", apps);
        return d;
    }
}
