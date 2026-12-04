package ai.octryx.capisco.role;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Equality of roles that have no id yet: two new roles must not collapse into one in a {@code Set}. */
class AppRoleTest {

    private static AppRole role(Long id, String name) {
        AppRole r = new AppRole(name, "invented for this test");
        r.setId(id);
        return r;
    }

    @Test
    @DisplayName("Two unsaved roles are not equal")
    void unsavedRolesAreDistinct() {
        AppRole one = role(null, "PLAN_REVIEWER");
        AppRole other = role(null, "PLAN_APPROVER");

        assertNotEquals(one, other);
        assertNotEquals(other, one);
    }

    @Test
    @DisplayName("Even with the same name, without an id only identity itself counts")
    void withoutAnIdOnlyTheKeyCounts() {
        AppRole one = role(null, "PLAN_REVIEWER");
        AppRole sameName = role(null, "PLAN_REVIEWER");

        assertNotEquals(one, sameName);
        assertEquals(one, one);
    }

    @Test
    @DisplayName("A set keeps two unsaved roles apart")
    void theSetKeepsBothRoles() {
        AppRole one = role(null, "PLAN_REVIEWER");
        AppRole other = role(null, "PLAN_APPROVER");

        Set<AppRole> collected = new HashSet<>();
        collected.add(one);
        collected.add(other);

        assertEquals(2, collected.size());
        assertTrue(collected.contains(one));
        assertTrue(collected.contains(other));
        assertFalse(collected.contains(role(null, "PLAN_REVIEWER")));
    }

    @Test
    @DisplayName("With an id the id decides - name and marker do not")
    void withAnIdTheIdDecides() {
        AppRole one = role(7L, "PLAN_REVIEWER");
        AppRole sameId = role(7L, "SOMETHING_ELSE");
        AppRole otherId = role(8L, "PLAN_REVIEWER");

        assertEquals(one, sameId);
        assertEquals(one.hashCode(), sameId.hashCode());
        assertNotEquals(one, otherId);
    }

    @Test
    @DisplayName("A saved role is never equal to an unsaved one")
    void savedAndUnsavedDoNotMix() {
        AppRole saved = role(7L, "PLAN_REVIEWER");
        AppRole fresh = role(null, "PLAN_REVIEWER");

        assertNotEquals(saved, fresh);
        assertNotEquals(fresh, saved);
    }
}
