package ai.octryx.capisco.workspace;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccessDenied;
import ai.octryx.capisco.workspace.ownership.WorkspaceRuleViolation;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** Owners manage the members of their workspace; builders build; everyone else sees no settings. */
class WorkspaceMembersTest {

    private OwnershipTestDb db;
    private WorkspaceMembers members;
    private WorkspaceContent content;
    private long shop;
    private long plant;

    @BeforeEach
    void setUp() {
        db = new OwnershipTestDb();
        members = new WorkspaceMembers(db.jdbc, db.access, db.audit);
        content = new WorkspaceContent(db.jdbc, db.access, db.ownership);
        shop = db.workspace("shop");
        plant = db.workspace("plant");
        db.users("olga", "bea", "uwe", "nina");
        db.owner(shop, "olga");
        db.builder(shop, "bea");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A builder cannot change the members; an owner can, and the user's roles are not involved")
    void builderCannotManageMembersOwnerCan() {
        OwnershipTestDb.signIn("bea", "USER");
        assertThrows(WorkspaceAccessDenied.class, () -> members.update(shop, List.of("olga", "bea"), List.of("uwe")));
        assertThrows(WorkspaceAccessDenied.class, () -> members.people(shop, "u"));
        assertEquals(List.of("bea"), members.of(shop).builders());

        OwnershipTestDb.signIn("olga", "USER");
        WorkspaceMembers.Members after = members.update(shop, List.of("olga"), List.of("bea", "uwe", "olga"));
        assertEquals(List.of("olga"), after.owners());
        assertEquals(List.of("bea", "uwe"), after.builders(), "an owner is not listed as builder too");
        assertEquals(List.of("uwe"), members.people(shop, "uw").stream().map(p -> p.get("username")).toList());
    }

    @Test
    @DisplayName("An owner manages only their own workspace, cannot remove themselves and cannot add unknown users")
    void ownerIsConfinedAndCannotLockThemselvesOut() {
        OwnershipTestDb.signIn("olga", "USER");
        assertThrows(WorkspaceAccessDenied.class, () -> members.update(plant, List.of("olga"), List.of()));
        WorkspaceRuleViolation self = assertThrows(WorkspaceRuleViolation.class,
                () -> members.update(shop, List.of("nina"), List.of()));
        assertEquals("ownerSelfRemoval", self.code());
        WorkspaceRuleViolation unknown = assertThrows(WorkspaceRuleViolation.class,
                () -> members.update(shop, List.of("olga"), List.of("ghost")));
        assertEquals("unknownUser", unknown.code());
        assertEquals(List.of("olga"), members.of(shop).owners());

        OwnershipTestDb.signIn("admin", "ADMIN");
        assertEquals(List.of("nina"), members.update(shop, List.of("nina"), List.of()).owners(),
                "an administrator may replace every owner");
    }

    @Test
    @DisplayName("Members read their workspace's data sources and dataset definitions; others do not")
    void membersSeeWhatTheyBuildWith() {
        long assigned = db.datasource("Shop DB");
        db.datasource("Plant DB");
        db.ownership.assign(OwnedKind.DATA_SOURCE, String.valueOf(assigned), shop, "admin");

        OwnershipTestDb.signIn("bea", "USER");
        assertEquals(List.of("Shop DB"), content.dataSources(shop).stream().map(s -> s.get("name")).toList());
        assertTrue(db.guard.buildsIn(shop));
        assertFalse(db.guard.buildsIn(plant));
        assertFalse(db.guard.buildsIn(null), "a Global dataset follows its access list");

        OwnershipTestDb.signIn("uwe", "USER");
        assertFalse(db.guard.buildsIn(shop));
        assertThrows(WorkspaceAccessDenied.class, () -> content.dataSources(shop));
    }

    @Test
    @DisplayName("Owners and builders build in their workspace and see its settings; a normal user sees nothing")
    void membershipDecidesBuildRights() {
        db.workflow("Notify", shop, "[]");
        OwnershipTestDb.signIn("olga", "USER");
        assertTrue(db.access.isBuilder());
        assertEquals(Set.of(shop), db.access.builderWorkspaces(), "an owner builds where they own");
        assertTrue(db.access.managesKey("shop"));
        assertFalse(db.access.managesKey("plant"));

        OwnershipTestDb.signIn("bea", "USER");
        assertFalse(db.access.managesKey("shop"), "a builder does not manage the workspace");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> workflows = (List<Map<String, Object>>) content.owned(shop).get("workflows");
        assertEquals("Notify", workflows.get(0).get("name"));

        OwnershipTestDb.signIn("nina", "USER", "BUILDER");
        assertFalse(db.access.isBuilder(), "a role alone grants no build rights");
        assertThrows(WorkspaceAccessDenied.class, () -> content.owned(shop));
        assertThrows(WorkspaceAccessDenied.class, () -> content.globals(shop));
    }
}
