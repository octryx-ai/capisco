package ai.octryx.capisco.ontology;

import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * The menu entry template of the ontology: "Objects" for everyone in the workspace, added to the first section of the
 * workspace's first application (a menu shows entries inside sections only). Builders open the editor from the settings.
 */
@Service
public class OntologyNavigation {

    private final JdbcTemplate jdbc;
    private final MenuItemRepository menu;
    private final OntologyOwners owners;

    public OntologyNavigation(JdbcTemplate jdbc, MenuItemRepository menu, OntologyOwners owners) {
        this.jdbc = jdbc;
        this.menu = menu;
        this.owners = owners;
    }

    /** The entries a workspace's navigation can get, with whether each is there already. */
    public List<Map<String, Object>> templates(OntologyScope scope) {
        owners.requireView(scope);
        Long app = application(scope);
        List<Map<String, Object>> out = new ArrayList<>();
        for (String[] t : templates()) {
            out.add(Map.of("title", t[0], "path", t[1], "icon", t[2], "present", app != null && present(app, t[1])));
        }
        return out;
    }

    @Transactional
    public List<Map<String, Object>> add(OntologyScope scope) {
        owners.requireBuild(scope);
        if (scope.global()) throw new IllegalArgumentException("Navigation belongs to a workspace.");
        Long app = application(scope);
        if (app == null) throw new IllegalArgumentException("Workspace \"" + scope.name() + "\" has no application to add the entries to.");
        Long section = section(app);
        Integer last = jdbc.queryForObject("SELECT COALESCE(MAX(position), 0) FROM menu_items WHERE parent_id = ?",
                Integer.class, section);
        int position = last == null ? 0 : last;
        for (String[] t : templates()) {
            if (present(app, t[1])) continue;
            position += 10;
            menu.save(MenuItem.builder().title(t[0]).path(t[1]).icon(t[2]).position(position)
                    .type("item").visible(true).applicationId(app).parentId(section).build());
        }
        return templates(scope);
    }

    /** Plain paths: the pages open in the active workspace, which is the one whose menu the entry is in. */
    private static List<String[]> templates() {
        return List.<String[]>of(new String[]{"Objects", "/objects", "Search"});
    }

    /** The application's first top-level section, created as "Objects" when the menu has none. */
    private Long section(Long app) {
        List<Long> sections = jdbc.queryForList("SELECT id FROM menu_items WHERE application_id = ? AND parent_id IS NULL "
                + "AND type = 'section' ORDER BY position, id", Long.class, app);
        if (!sections.isEmpty()) return sections.get(0);
        return menu.save(MenuItem.builder().title("Objects").icon("Boxes").position(10).type("section").visible(true)
                .applicationId(app).build()).getId();
    }

    private Long application(OntologyScope scope) {
        if (scope.global()) return null;
        List<Long> apps = jdbc.queryForList("SELECT application_id FROM workspace_applications WHERE workspace_id = ? "
                + "ORDER BY position", Long.class, scope.workspaceId());
        return apps.isEmpty() ? null : apps.get(0);
    }

    private boolean present(Long app, String path) {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM menu_items WHERE application_id = ? AND path = ?",
                Integer.class, app, path);
        return n != null && n > 0;
    }
}
