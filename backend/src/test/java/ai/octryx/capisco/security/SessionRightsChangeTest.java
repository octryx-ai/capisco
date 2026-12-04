package ai.octryx.capisco.security;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.group.GroupService;
import ai.octryx.capisco.user.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** Role and group changes end the sessions issued before; unchanged rights keep them. */
class SessionRightsChangeTest extends SessionFixture {

    @Test
    @DisplayName("A role change by an administrator ends the JWT and MCP sessions issued before")
    void roleChangeEndsEarlierSessions() throws Exception {
        User clerk = user("clerk", "own-password-123");
        user("root", "root-password-123");
        String before = token("clerk");
        String mcpStamp = details.currentSessionStamp("clerk");
        actAs("root");
        assertTrue(update(clerk, Set.of("USER", "EDITOR"), null).isPresent());
        assertNull(signedInAs(before), "a token carrying the old roles must not sign in");
        assertNotEquals(mcpStamp, details.currentSessionStamp("clerk"),
                "the stamp an MCP token was issued with no longer matches (McpOAuthService compares it on every call)");
        assertEquals("clerk", signedInAs(token("clerk")), "a token issued after the change works");
    }

    @Test
    @DisplayName("A removed role ends the session too")
    void removedRoleEndsSession() throws Exception {
        User clerk = user("clerk", "own-password-123");
        clerk.setRoles(Set.of("USER", "EDITOR"));
        user("root", "root-password-123");
        String before = token("clerk");
        actAs("root");
        update(clerk, Set.of("USER"), null);
        assertNull(signedInAs(before));
    }

    @Test
    @DisplayName("Saving a user without changing roles or groups keeps the session")
    void unchangedRolesKeepTheSession() throws Exception {
        User clerk = user("clerk", "own-password-123");
        Group team = group(7, "team");
        clerk.setGroups(new HashSet<>(Set.of(team)));
        user("root", "root-password-123");
        String current = token("clerk");
        actAs("root");
        update(clerk, Set.of("user"), Set.of(7L));
        assertEquals("clerk", signedInAs(current), "same roles (case aside) and same group: nothing changed");
    }

    @Test
    @DisplayName("A group membership change ends the sessions issued before")
    void groupMembershipChangeEndsSessions() throws Exception {
        User clerk = user("clerk", "own-password-123");
        group(7, "team");
        user("root", "root-password-123");
        String before = token("clerk");
        String mcpStamp = details.currentSessionStamp("clerk");
        actAs("root");
        update(clerk, Set.of("USER"), Set.of(7L));
        assertNull(signedInAs(before), "joining a group changes the rights");
        assertNotEquals(mcpStamp, details.currentSessionStamp("clerk"));
        String joined = token("clerk");
        actAs("root");
        update(clerk, Set.of("USER"), Set.of());
        assertNull(signedInAs(joined), "leaving it as well");
    }

    @Test
    @DisplayName("Deleting a group ends its members' sessions")
    void groupDeletionEndsMembersSessions() throws Exception {
        User clerk = user("clerk", "own-password-123");
        Group team = group(7, "team");
        clerk.setGroups(new HashSet<>(Set.of(team)));
        team.getUsers().add(clerk);
        String before = token("clerk");
        new GroupService(groupRepository(), null, null).deleteGroup(7L);
        assertNull(signedInAs(before));
        assertTrue(clerk.getGroups().isEmpty());
    }

    @Test
    @DisplayName("Roles set before the user is stored, or set again unchanged, do not count as a change")
    void onlyARealChangeOfAStoredUserCounts() {
        User fresh = new User("new", "new@example.com", "x");
        fresh.setRoles(Set.of("USER"));
        fresh.setRoles(Set.of("USER", "ADMIN"));
        assertEquals(0, fresh.getTokenVersion(), "not stored yet: no session exists");
        User clerk = user("clerk", "own-password-123");
        long version = clerk.getTokenVersion();
        clerk.setRoles(new HashSet<>(Set.of("USER")));
        assertEquals(version, clerk.getTokenVersion());
        clerk.setRoles(Set.of("USER", "AUDITOR"));
        assertEquals(version + 1, clerk.getTokenVersion());
    }

    @Test
    @DisplayName("A demoted administrator's old token no longer signs in")
    void demotedAdministratorLosesTheOldSession() throws Exception {
        User former = user("former", "own-password-123");
        former.setRoles(Set.of("ADMIN", "USER"));
        user("root", "root-password-123").setRoles(Set.of("ADMIN", "USER"));
        String adminToken = token("former");
        actAs("root");
        assertTrue(update(former, Set.of("USER"), null).isPresent());
        assertNull(signedInAs(adminToken), "the token issued while ADMIN must be refused");
    }
}
