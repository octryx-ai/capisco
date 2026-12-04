package ai.octryx.capisco.menu;

import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import ai.octryx.capisco.menu.service.MenuItemService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** A change may only change what was sent: application assignment and uuid survive a form save. */
class MenuItemUpdateTest {

    /** Remembers the entry saved last and returns a fixed stored state. */
    private static final class ExistingRows {
        MenuItem present;
        MenuItem parent;
        MenuItem saved;
    }

    private MenuItemService serviceWith(ExistingRows stored) {
        MenuItemRepository repo = (MenuItemRepository) Proxy.newProxyInstance(
                MenuItemRepository.class.getClassLoader(),
                new Class<?>[]{MenuItemRepository.class},
                (proxy, method, args) -> {
                    switch (method.getName()) {
                        case "findById":
                            Long requestedId = (Long) args[0];
                            if (stored.parent != null && requestedId.equals(stored.parent.getId())) {
                                return Optional.of(stored.parent);
                            }
                            if (stored.present != null && requestedId.equals(stored.present.getId())) {
                                return Optional.of(stored.present);
                            }
                            return Optional.empty();
                        case "save":
                            stored.saved = (MenuItem) args[0];
                            return stored.saved;
                        default:
                            Class<?> type = method.getReturnType();
                            if (type == Optional.class) return Optional.empty();
                            if (type == java.util.List.class) return java.util.List.of();
                            if (type == boolean.class) return false;
                            if (type == long.class) return 0L;
                            return null;
                    }
                });
        return new MenuItemService(repo);
    }

    private MenuItem existingEntry() {
        MenuItem present = new MenuItem();
        present.setId(7L);
        present.setTitle("Order Flags");
        present.setType("item");
        present.setPosition(30);
        present.setPath("/order-flags");
        present.setRoles(Set.of("USER"));
        present.setApplicationId(3L);
        present.setUuid("11111111-2222-3333-4444-555555555555");
        return present;
    }

    /** This is what the form object looks like: eleven fields, nothing else. */
    private MenuItem fromTheForm() {
        MenuItem fromForm = new MenuItem();
        fromForm.setTitle("External Order Flags");
        fromForm.setType("item");
        fromForm.setPath("/order-flags");
        fromForm.setRoles(Set.of("USER"));
        fromForm.setVisible(true);
        fromForm.setExternal(false);
        return fromForm;
    }

    @Test
    @DisplayName("An update keeps the application assignment and the stable identifier")
    void keepsFieldsThatWereNotSent() {
        ExistingRows stored = new ExistingRows();
        stored.present = existingEntry();

        MenuItem result = serviceWith(stored).updateMenuItem(7L, fromTheForm());

        assertEquals("External Order Flags", result.getTitle(), "the change has to arrive");
        assertEquals(3L, result.getApplicationId(), "the application assignment must not be lost");
        assertEquals("11111111-2222-3333-4444-555555555555", result.getUuid(),
                "the stable identifier must not be lost");
        assertEquals(7L, result.getId());
    }

    @Test
    @DisplayName("Missing mandatory fields leave the previous value standing")
    void keepsMandatoryFields() {
        ExistingRows stored = new ExistingRows();
        stored.present = existingEntry();

        MenuItem blank = new MenuItem();
        blank.setPath("/new");
        MenuItem result = serviceWith(stored).updateMenuItem(7L, blank);

        assertEquals("Order Flags", result.getTitle());
        assertEquals("item", result.getType());
        assertEquals(30, result.getPosition());
        assertEquals("/new", result.getPath(), "the value that was sent applies");
    }

    @Test
    @DisplayName("Moving an item to a section of another application adopts the parent applicationId")
    void movingToParentInAnotherApplicationAdoptsParentApplicationId() {
        ExistingRows stored = new ExistingRows();
        stored.present = existingEntry();
        MenuItem targetSection = new MenuItem();
        targetSection.setId(58L);
        targetSection.setType("section");
        targetSection.setApplicationId(16L);
        stored.parent = targetSection;

        MenuItem move = fromTheForm();
        move.setParentId(58L);
        MenuItem result = serviceWith(stored).updateMenuItem(7L, move);

        assertEquals(58L, result.getParentId());
        assertEquals(16L, result.getApplicationId(), "child must follow the destination section's application");
    }
}
