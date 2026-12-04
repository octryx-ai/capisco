package ai.octryx.capisco.auth.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** ADMIN through single sign-on only for groups the operator named - never because a name contains "admin". */
class OAuthAdminGroupsTest {

    @Test
    @DisplayName("Without configured admin groups no group grants ADMIN")
    void nothingConfiguredGrantsNothing() {
        Set<String> none = OAuthUserService.parseAdminGroups("");
        assertTrue(none.isEmpty());
        assertFalse(OAuthUserService.grantsAdmin(List.of("admin", "Admins", "platform-admin"), none));
        assertFalse(OAuthUserService.grantsAdmin(List.of("admin"), OAuthUserService.parseAdminGroups(null)));
        assertFalse(OAuthUserService.grantsAdmin(List.of("admin"), OAuthUserService.parseAdminGroups("  ,  ")));
    }

    @Test
    @DisplayName("A configured group grants ADMIN by exact name, without case")
    void exactNameWithoutCase() {
        Set<String> configured = OAuthUserService.parseAdminGroups(" Platform-Admins , ops-owners ");
        assertEquals(Set.of("platform-admins", "ops-owners"), configured);
        assertTrue(OAuthUserService.grantsAdmin(List.of("readers", "PLATFORM-ADMINS"), configured));
        assertTrue(OAuthUserService.grantsAdmin(List.of("ops-owners"), configured));
    }

    @Test
    @DisplayName("A name that only contains a configured group or the word admin grants nothing")
    void substringsGrantNothing() {
        Set<String> configured = OAuthUserService.parseAdminGroups("platform-admins");
        assertFalse(OAuthUserService.grantsAdmin(List.of("platform-admins-readonly"), configured));
        assertFalse(OAuthUserService.grantsAdmin(List.of("not-platform-admins"), configured));
        assertFalse(OAuthUserService.grantsAdmin(List.of("admin", "badminton-club"), configured));
        assertFalse(OAuthUserService.grantsAdmin(List.of(), configured));
    }
}
