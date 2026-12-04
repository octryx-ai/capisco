package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.model.AppBuilderTemplate;
import ai.octryx.capisco.appbuilder.repository.AppBuilderTemplateRepository;
import ai.octryx.capisco.audit.service.AuditTrailService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Audit finding 7: shared templates are created and deleted by administrators; a builder manages only its own. */
class TemplateOwnershipTest {

    private final Map<Long, AppBuilderTemplate> store = new TreeMap<>();
    private final AppBuilderThemeTemplateController controller = new AppBuilderThemeTemplateController(null, repository(),
            new AuditTrailService(null, null) {
                @Override public void record(String action, String entityType, String entityId, String details) { }
            });

    private static Authentication user(String name, String role) {
        return new UsernamePasswordAuthenticationToken(name, "n/a", List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }

    private static AppBuilderTemplate template(String name, Boolean global) {
        AppBuilderTemplate t = new AppBuilderTemplate();
        t.setName(name);
        t.setContainerJson("{}");
        t.setGlobal(global);
        return t;
    }

    @Test
    @DisplayName("A user cannot create a shared template or delete somebody else's; an administrator can")
    void sharedTemplatesAreForAdministrators() {
        Authentication alice = user("alice", "USER");
        Authentication bob = user("bob", "USER");
        Authentication admin = user("root", "ADMIN");
        assertThrows(AccessDeniedException.class, () -> controller.createTemplate(template("all", true), alice));
        controller.createTemplate(template("mine", null), alice);
        controller.createTemplate(template("company", null), admin);
        AppBuilderTemplate mine = byName("mine");
        AppBuilderTemplate company = byName("company");
        assertFalse(mine.shared(), "a builder's template is its own");
        assertTrue(company.shared(), "an administrator's template is shared by default");

        assertThrows(AccessDeniedException.class, () -> controller.deleteTemplate(company.getId(), alice));
        assertThrows(AccessDeniedException.class, () -> controller.deleteTemplate(mine.getId(), bob));
        assertEquals(List.of("company"), names(bob), "bob sees shared templates, not alice's own");
        assertEquals(List.of("company", "mine"), names(alice));

        assertEquals(204, controller.deleteTemplate(mine.getId(), alice).getStatusCode().value());
        assertEquals(204, controller.deleteTemplate(company.getId(), admin).getStatusCode().value());
        assertTrue(store.isEmpty());
    }

    private List<String> names(Authentication who) {
        return controller.allTemplates(who).getBody().stream().map(AppBuilderTemplate::getName).toList();
    }

    private AppBuilderTemplate byName(String name) {
        return store.values().stream().filter(t -> name.equals(t.getName())).findFirst().orElseThrow();
    }

    private AppBuilderTemplateRepository repository() {
        return (AppBuilderTemplateRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{AppBuilderTemplateRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "findAllByOrderByNameAsc" -> {
                        List<AppBuilderTemplate> all = new ArrayList<>(store.values());
                        all.sort(Comparator.comparing(AppBuilderTemplate::getName));
                        yield all;
                    }
                    case "save" -> {
                        AppBuilderTemplate t = (AppBuilderTemplate) a[0];
                        if (t.getId() == null) t.setId((long) store.size() + 1 + store.keySet().stream().mapToLong(x -> x).max().orElse(0));
                        store.put(t.getId(), t);
                        yield t;
                    }
                    case "findById" -> Optional.ofNullable(store.get((Long) a[0]));
                    case "deleteById" -> {
                        store.remove((Long) a[0]);
                        yield null;
                    }
                    default -> throw new UnsupportedOperationException(m.getName());
                });
    }
}
