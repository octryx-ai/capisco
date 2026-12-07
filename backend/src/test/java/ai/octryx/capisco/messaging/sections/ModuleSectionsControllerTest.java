package ai.octryx.capisco.messaging.sections;

import ai.octryx.capisco.i18n.LabelTexts;
import ai.octryx.capisco.moduleapi.admin.ActionResult;
import ai.octryx.capisco.moduleapi.admin.AdminAction;
import ai.octryx.capisco.moduleapi.admin.AdminCaller;
import ai.octryx.capisco.moduleapi.admin.AdminSection;
import ai.octryx.capisco.moduleapi.messaging.SettingField;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class ModuleSectionsControllerTest {

    /** A section that remembers what it was given. */
    static class Recording implements AdminSection {
        final String id;
        final Audience audience;
        final List<Map<String, String>> saved = new ArrayList<>();
        final List<AdminCaller> callers = new ArrayList<>();
        String redirect = "https://login.example.test/authorize?x=1";

        Recording(String id, Audience audience) {
            this.id = id;
            this.audience = audience;
        }

        @Override public String id() { return id; }
        @Override public String group() { return "Example"; }
        @Override public String label() { return "Profiles"; }
        @Override public String description() { return "Test"; }
        @Override public Audience audience() { return audience; }

        @Override
        public List<SettingField> fields() {
            return List.of(SettingField.text("host", "Host", true), SettingField.secret("password", "Password"));
        }

        @Override public List<AdminColumn> columns() { return List.of(new AdminColumn("host", "Host")); }

        @Override
        public List<AdminAction> actions() {
            return List.of(AdminAction.row("connect", "Connect"));
        }

        @Override
        public List<AdminRow> rows(AdminCaller caller) {
            callers.add(caller);
            return List.of(new AdminRow("1", Map.of("host", "a"), Map.of(), List.of("connect")));
        }

        @Override
        public String save(AdminCaller caller, String recordId, Map<String, String> values) {
            saved.add(values);
            return "1";
        }

        @Override
        public ActionResult run(AdminCaller caller, String action, String recordId, Map<String, String> input) {
            callers.add(caller);
            return ActionResult.redirect(redirect);
        }
    }

    static Authentication user(String name, String... roles) {
        return new UsernamePasswordAuthenticationToken(name, "x",
                Arrays.stream(roles).map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList());
    }

    final Recording admin = new Recording("example.admin", AdminSection.Audience.ADMIN);
    final Recording self = new Recording("example.self", AdminSection.Audience.SELF);
    final ModuleSectionsController controller = new ModuleSectionsController(ModuleAdminSections.of(List.of(admin, self)),
            LabelTexts.AS_WRITTEN);

    @Test
    @DisplayName("Admin sections answer administrators only; a user sees their SELF sections with their name")
    void audiences() {
        assertEquals(1, controller.list("admin", user("root", "ADMIN")).size());
        assertThrows(SecurityException.class, () -> controller.list("admin", user("ann", "USER")));
        assertThrows(NoSuchElementException.class, () -> controller.rows("example.admin", user("ann", "USER")));
        assertEquals(1, controller.list("self", user("ann", "USER")).size());
        controller.rows("example.self", user("ann", "USER"));
        assertEquals("ann", self.callers.getLast().username());
        assertFalse(self.callers.getLast().admin());
    }

    @Test
    @DisplayName("Values are validated before the module sees them: a plain secret is refused")
    void validatesValues() {
        var root = user("root", "ADMIN");
        assertThrows(IllegalArgumentException.class, () -> controller.create("example.admin",
                new ModuleSectionsController.SaveRequest(Map.of("host", "h", "password", "plain-text")), root));
        assertThrows(IllegalArgumentException.class, () -> controller.create("example.admin",
                new ModuleSectionsController.SaveRequest(Map.of("host", "h", "password", "${P}", "other", "x")), root));
        controller.create("example.admin", new ModuleSectionsController.SaveRequest(Map.of("host", "h",
                "password", "${MAIL_PASSWORD}")), root);
        assertEquals("${MAIL_PASSWORD}", admin.saved.getLast().get("password"));
    }

    @Test
    @DisplayName("Redirects leave only as https; the origin is reduced to scheme, host and path")
    void redirectsAndOrigin() {
        var root = user("root", "ADMIN");
        var request = new ModuleSectionsController.ActionRequest("1", Map.of(), "https://capisco.example.test/app/?x#y");
        assertEquals(admin.redirect, controller.run("example.admin", "connect", request, root).get("redirectUrl"));
        assertNull(admin.callers.getLast().origin(), "an origin with query or fragment is dropped");
        controller.run("example.admin", "connect", new ModuleSectionsController.ActionRequest("1", Map.of(),
                "https://capisco.example.test/app/"), root);
        assertEquals("https://capisco.example.test/app", admin.callers.getLast().origin());
        admin.redirect = "javascript:alert(1)";
        assertNull(controller.run("example.admin", "connect", request, root).get("redirectUrl"));
        assertThrows(IllegalArgumentException.class, () -> controller.run("example.admin", "connect",
                new ModuleSectionsController.ActionRequest(null, Map.of(), null), root), "row action needs a record");
        assertThrows(NoSuchElementException.class, () -> controller.run("example.admin", "unknown", request, root));
    }
}
