package ai.octryx.capisco.conversation;

import ai.octryx.capisco.conversation.access.ConversationAccess;
import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.access.ConversationVisibility;
import ai.octryx.capisco.conversation.model.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class ConversationVisibilityTest {

    static final long TENANT_A = 1L;
    static final long TENANT_B = 2L;
    static final long WORKSPACE_SUPPORT = 10L;
    static final long WORKSPACE_SALES = 20L;

    static Conversation conversation(Long tenant, Long workspace) {
        Conversation c = new Conversation();
        c.setTenantId(tenant);
        c.setWorkspaceId(workspace);
        return c;
    }

    static ConversationParticipant participant(String address, boolean external) {
        ConversationParticipant p = new ConversationParticipant();
        p.setAddress(address);
        p.setExternal(external);
        p.setRole(ParticipantRole.REQUESTER);
        return p;
    }

    static ConversationEntry entry(EntryKind kind, EntryVisibility visibility) {
        ConversationEntry e = new ConversationEntry();
        e.setKind(kind);
        e.setVisibility(visibility);
        return e;
    }

    static ConversationViewer member(Set<Long> workspaces, Set<Long> tenants) {
        return new ConversationViewer("agent", "agent@team.test", false, false, false, workspaces, false, null,
                Optional.of(tenants));
    }

    static ConversationViewer customer(String address, Set<Long> tenants, boolean externalRole) {
        return new ConversationViewer("customer", address, false, false, externalRole, Set.of(), false, null,
                Optional.of(tenants));
    }

    final List<ConversationParticipant> people = List.of(participant("customer@example.test", true),
            participant("agent@team.test", false));
    final List<ConversationEntry> entries = List.of(entry(EntryKind.MESSAGE_IN, EntryVisibility.PUBLIC),
            entry(EntryKind.NOTE, EntryVisibility.INTERNAL), entry(EntryKind.MESSAGE_OUT, EntryVisibility.INTERNAL),
            entry(EntryKind.EVENT, EntryVisibility.INTERNAL), entry(EntryKind.MESSAGE_OUT, EntryVisibility.PUBLIC),
            entry(EntryKind.NOTE, EntryVisibility.PUBLIC));

    @Test
    @DisplayName("An external participant sees public messages only: never notes, internal messages or internal events")
    void internalNeverReachesExternalParticipants() {
        var c = conversation(TENANT_A, WORKSPACE_SUPPORT);
        var access = ConversationVisibility.access(customer("Customer@Example.test", Set.of(TENANT_A), true), c, people);
        assertEquals(ConversationAccess.PUBLIC_ONLY, access);
        var visible = ConversationVisibility.visibleEntries(access, entries);
        assertEquals(2, visible.size());
        assertTrue(visible.stream().allMatch(e -> e.getVisibility() == EntryVisibility.PUBLIC
                && e.getKind() != EntryKind.NOTE), "a note marked public is still a note");
    }

    @Test
    @DisplayName("An external role never makes a team member, also through a page of the workspace")
    void externalRoleStaysExternal() {
        var c = conversation(TENANT_A, WORKSPACE_SUPPORT);
        var viaPage = new ConversationViewer("customer", "customer@example.test", false, false, true,
                Set.of(WORKSPACE_SUPPORT), true, WORKSPACE_SUPPORT, Optional.of(Set.of(TENANT_A)));
        assertEquals(ConversationAccess.PUBLIC_ONLY, ConversationVisibility.access(viaPage, c, people));
        var stranger = customer("other@example.test", Set.of(TENANT_A), true);
        assertEquals(ConversationAccess.NONE, ConversationVisibility.access(stranger, c, people));
    }

    @Test
    @DisplayName("Tenant scope comes first: a team member of another tenant sees nothing, a conversation without tenant only the unrestricted")
    void tenantsSeparate() {
        var c = conversation(TENANT_A, WORKSPACE_SUPPORT);
        assertEquals(ConversationAccess.FULL,
                ConversationVisibility.access(member(Set.of(WORKSPACE_SUPPORT), Set.of(TENANT_A)), c, people));
        assertEquals(ConversationAccess.NONE,
                ConversationVisibility.access(member(Set.of(WORKSPACE_SUPPORT), Set.of(TENANT_B)), c, people));
        assertEquals(ConversationAccess.NONE,
                ConversationVisibility.access(customer("customer@example.test", Set.of(TENANT_B), false), c, people));
        var withoutTenant = conversation(null, WORKSPACE_SUPPORT);
        assertEquals(ConversationAccess.NONE,
                ConversationVisibility.access(member(Set.of(WORKSPACE_SUPPORT), Set.of(TENANT_A)), withoutTenant, people));
        var unrestricted = new ConversationViewer("agent", null, false, false, false, Set.of(WORKSPACE_SUPPORT),
                false, null, Optional.empty());
        assertEquals(ConversationAccess.FULL, ConversationVisibility.access(unrestricted, withoutTenant, people));
    }

    @Test
    @DisplayName("Workspaces separate teams: members, or readers through a page of the owning workspace")
    void workspacesSeparate() {
        var c = conversation(TENANT_A, WORKSPACE_SUPPORT);
        assertEquals(ConversationAccess.NONE,
                ConversationVisibility.access(member(Set.of(WORKSPACE_SALES), Set.of(TENANT_A)), c, people));
        var salesPage = new ConversationViewer("agent", null, false, false, false, Set.of(), true, WORKSPACE_SALES,
                Optional.of(Set.of(TENANT_A)));
        assertEquals(ConversationAccess.NONE, ConversationVisibility.access(salesPage, c, people));
        var supportPage = new ConversationViewer("agent", null, false, false, false, Set.of(), true,
                WORKSPACE_SUPPORT, Optional.of(Set.of(TENANT_A)));
        assertEquals(ConversationAccess.FULL, ConversationVisibility.access(supportPage, c, people));
        var global = conversation(TENANT_A, null);
        assertEquals(ConversationAccess.NONE, ConversationVisibility.access(supportPage, global, people),
                "Global conversations belong to administrators");
    }

    @Test
    @DisplayName("A viewer without any tenant scope sees nothing (fail closed)")
    void noScopeNoAccess() {
        var noScope = new ConversationViewer("agent", null, false, false, false, Set.of(WORKSPACE_SUPPORT), false,
                null, null);
        assertEquals(ConversationAccess.NONE,
                ConversationVisibility.access(noScope, conversation(TENANT_A, WORKSPACE_SUPPORT), people));
    }

    @Test
    @DisplayName("External participants write only public received messages; the team writes every kind")
    void writeRules() {
        assertTrue(ConversationVisibility.canWrite(ConversationAccess.PUBLIC_ONLY, EntryKind.MESSAGE_IN,
                EntryVisibility.PUBLIC));
        assertFalse(ConversationVisibility.canWrite(ConversationAccess.PUBLIC_ONLY, EntryKind.NOTE,
                EntryVisibility.INTERNAL));
        assertFalse(ConversationVisibility.canWrite(ConversationAccess.PUBLIC_ONLY, EntryKind.MESSAGE_OUT,
                EntryVisibility.PUBLIC));
        assertFalse(ConversationVisibility.canWrite(ConversationAccess.NONE, EntryKind.MESSAGE_IN,
                EntryVisibility.PUBLIC));
        assertTrue(ConversationVisibility.canWrite(ConversationAccess.FULL, EntryKind.NOTE, EntryVisibility.INTERNAL));
        assertFalse(ConversationVisibility.canCreate(customer("c@example.test", Set.of(TENANT_A), true),
                WORKSPACE_SUPPORT, TENANT_A));
        assertFalse(ConversationVisibility.canCreate(member(Set.of(WORKSPACE_SUPPORT), Set.of(TENANT_A)),
                WORKSPACE_SUPPORT, TENANT_B));
    }
}
