package ai.octryx.capisco.application;

import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.application.service.ModuleSwitch;
import ai.octryx.capisco.application.service.ApplicationService;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import ai.octryx.capisco.menu.service.MenuItemService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The module id of an application survives a save from the user interface; losing it would make the next
 * module registration create a duplicate application. The applications are invented.
 */
class ApplicationUpdateTest {

    /** An application as the module registration creates it. */
    private static Application moduleApp() {
        Application a = new Application();
        a.setId(7L);
        a.setModuleId("order-management");
        a.setName("Order Management");
        a.setDescription("Orders and reports");
        a.setIcon("ShieldAlert");
        a.setColor("#2563eb");
        a.setType("MODULE");
        a.setStartPath("/order-management/orders");
        a.setSortOrder(100);
        a.setActive(true);
        return a;
    }

    /**
     * What the user interface sends on save: the display fields. The module id
     * is NOT among them - which is exactly why it must not be adopted from that
     * body.
     */
    private static Application fromForm(String name) {
        Application a = new Application();
        a.setName(name);
        a.setDescription("Orders, reports and lists");
        a.setIcon("ShieldAlert");
        a.setColor("#7c3aed");
        a.setStartPath("/order-management/orders");
        return a;
    }

    @Test
    @DisplayName("The module id stays even though the form does not send it along")
    void theModuleIdSurvivesTheChange() {
        Application stored = moduleApp();
        ApplicationService service = serviceWith(stored);

        Optional<Application> after = service.update(7L, fromForm("Order Management"));

        assertTrue(after.isPresent());
        assertEquals("order-management", after.get().getModuleId(),
                "the module id is the upsert key of self-registration"
                        + " and must not be lost on an update.");
    }

    @Test
    @DisplayName("A renamed module keeps its module id as well")
    void renamingLeavesTheModuleIdInPlace() {
        // Otherwise the fallback of the registration looks for the NAME. Whoever
        // renames the application AND loses the module id has cut both routes to
        // their application.
        Application stored = moduleApp();
        ApplicationService service = serviceWith(stored);

        Application after = service.update(7L, fromForm("Order Entry")).orElseThrow();

        assertEquals("Order Entry", after.getName());
        assertEquals("order-management", after.getModuleId());
    }

    @Test
    @DisplayName("An entry created by hand stays without a module id")
    void handMadeStaysWithoutAModuleId() {
        // The counter-check: the field is not "filled in just to be safe".
        Application stored = moduleApp();
        stored.setModuleId(null);
        stored.setType("BUILDER");
        ApplicationService service = serviceWith(stored);

        Application after = service.update(7L, fromForm("My App")).orElseThrow();

        assertNull(after.getModuleId());
    }

    @Test
    @DisplayName("A foreign module id in the body is not taken over")
    void aForeignModuleIdIsRejected() {
        // The malicious or misguided case: a body that DOES send the module id.
        // Even then the stored value holds - the key of a module belongs to the
        // module, not to the caller.
        Application stored = moduleApp();
        ApplicationService service = serviceWith(stored);

        Application requestForm = fromForm("Order Management");
        requestForm.setModuleId("something-else");

        assertEquals("order-management", service.update(7L, requestForm).orElseThrow().getModuleId());
    }

    @Test
    @DisplayName("The display fields are very much taken over")
    void displayFieldsChange() {
        // Without this test `update` could simply do nothing and the other three
        // tests would still be green.
        Application stored = moduleApp();
        ApplicationService service = serviceWith(stored);

        Application after = service.update(7L, fromForm("Order Management")).orElseThrow();

        assertEquals("Orders, reports and lists", after.getDescription());
        assertEquals("#7c3aed", after.getColor());
    }

    @Test
    @DisplayName("The stage marker survives the administration's round trip (list -> form -> save)")
    void theStageMarkerSurvives() {
        Application stored = moduleApp();
        stored.setStages("non-prod");
        ApplicationService service = serviceWith(stored);

        // the administration fills its form from the list - the marker has to be in it
        assertEquals("non-prod", service.getAllApplications().get(0).get("stages"));
        Application form = fromForm("Order Management");
        form.setStages("non-prod");
        assertEquals("non-prod", service.update(7L, form).orElseThrow().getStages());
    }

    @Test
    @DisplayName("The address survives a save that does not send it, and an empty one clears it")
    void theAddressSurvivesAnOlderForm() {
        // Scripts and older forms PUT the application without the field. Adopting
        // their null would move every page of the application to another address.
        Application stored = moduleApp();
        stored.setSlug("order-desk");
        ApplicationService service = serviceWith(stored);

        assertEquals("order-desk", service.update(7L, fromForm("Order Desk")).orElseThrow().getSlug());
        assertEquals("order-desk", service.getAllApplications().get(0).get("address"),
                "the maintained address wins over the name");

        Application form = fromForm("Order Desk (Copy)");
        form.setSlug("");
        assertNull(service.update(7L, form).orElseThrow().getSlug());
        assertEquals("order-desk-copy", service.getAllApplications().get(0).get("address"),
                "without a maintained address it comes from the stored name");
    }

    @Test
    @DisplayName("A maintained address is shaped like a URL segment and must be free")
    void theAddressIsShapedAndUnique() {
        Application stored = moduleApp();
        Application other = moduleApp();
        other.setId(8L);
        other.setModuleId(null);
        other.setName("Order Desk");
        ApplicationService service = serviceWithAll(stored, List.of(stored, other));

        Application form = fromForm("Order Management");
        form.setSlug("  Order Insights ");
        assertEquals("order-insights", service.update(7L, form).orElseThrow().getSlug());

        Application taken = fromForm("Order Management");
        taken.setSlug("order-desk"); // what the other one answers to through its name
        assertThrows(ApplicationService.AddressTakenException.class, () -> service.update(7L, taken));
    }

    @Test
    @DisplayName("An unknown identifier changes nothing")
    void anUnknownKeyKind() {
        ApplicationService service = serviceWith(moduleApp());

        assertTrue(service.update(999L, fromForm("Anything")).isEmpty());
    }

    // ------------------------------------------------------------ Fixture

    /** The service with a store holding exactly one application. */
    private ApplicationService serviceWith(Application stored) {
        return serviceWithAll(stored, List.of(stored));
    }

    /** The service whose findById knows {@code stored}, and whose findAll returns {@code all}. */
    private ApplicationService serviceWithAll(Application stored, List<Application> all) {
        ApplicationRepository repo = (ApplicationRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{ApplicationRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findById" -> stored.getId().equals(args[0])
                            ? Optional.of(stored) : Optional.empty();
                    // save returns what it is given - as JPA does.
                    case "save" -> args[0];
                    case "findAll", "findAllByOrderBySortOrderAscNameAsc" -> all;
                    default -> defaultFor(method.getReturnType());
                });
        MenuItemRepository menus = (MenuItemRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{MenuItemRepository.class},
                (proxy, method, args) -> defaultFor(method.getReturnType()));
        MenuItemService menuService = new MenuItemService(menus);
        ApplicationService service = new ApplicationService(repo, menus, menuService,
                new ApplicationAccessService(repo), new ModuleSwitch(repo));
        assertNotNull(service);
        return service;
    }

    private static Object defaultFor(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }
}
