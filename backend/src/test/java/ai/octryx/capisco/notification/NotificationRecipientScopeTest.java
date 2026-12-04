package ai.octryx.capisco.notification;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.workflow.model.EventPriority;
import ai.octryx.capisco.workflow.model.EventScope;
import ai.octryx.capisco.workflow.model.EventType;
import ai.octryx.capisco.workflow.model.WorkflowEvent;
import ai.octryx.capisco.workflow.notification.NotificationRecipient;
import ai.octryx.capisco.workflow.notification.NotificationRecipientResolver;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static ai.octryx.capisco.notification.NotificationFixtures.*;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A workflow may notify only the people its own run may see: the assigned tenant and its subtree.
 * Every check is contrasted with a user differing in one respect (sibling branch, no assignment).
 */
class NotificationRecipientScopeTest {


    private static final String ROLE_REVIEWER = "REVIEWER";

    private final List<Tenant> tree = tree();

    private final List<User> users = List.of(
            user("planner", NORTHWIND, ROLE_REVIEWER),
            user("clerk", RETAIL, ROLE_REVIEWER),
            user("stranger", EASTWIND, ROLE_REVIEWER),   // the sibling branch
            user("stray", null, ROLE_REVIEWER));         // no assignment at all

    /** The scope the run carries: Northwind and everything below it. */
    private final TenantScopeSnapshot subtree = TenantScopeSnapshot.of(List.of(NORTHWIND, RETAIL));

    /** The rows the publisher wrote. */
    private final List<Notification> written = new ArrayList<>();

    // ------------------------------------------------------ Who is resolved

    @Test
    @DisplayName("A role reaches the subtree - a holder of the same role beside it is not resolved")
    void aRoleReachesTheSubtreeOnly() {
        Set<String> reached = usernames(resolver().resolve(roleEvent(ROLE_REVIEWER), subtree));

        assertEquals(Set.of("planner", "clerk"), reached,
                "the assigned tenant and the one below it - and nobody else");
        assertFalse(reached.contains("stranger"),
                "a sibling branch is not part of the subtree, however matching the role");
        assertFalse(reached.contains("stray"),
                "and neither is somebody who is in no tenant at all");
    }

    @Test
    @DisplayName("Scope TENANT means the subtree of the run, not the installation")
    void tenantScopeIsTheSubtree() {
        WorkflowEvent event = event(EventScope.TENANT);

        assertEquals(Set.of("planner", "clerk"), usernames(resolver().resolve(event, subtree)));
    }

    @Test
    @DisplayName("A user named outright is refused when they sit outside the subtree")
    void aNamedUserOutsideTheSubtreeIsRefused() {
        WorkflowEvent event = event(EventScope.USER);
        event.setTargetUsers("[\"planner\",\"stranger\"]");

        assertEquals(Set.of("planner"), usernames(resolver().resolve(event, subtree)),
                "naming somebody does not widen what the run may see");
    }

    @Test
    @DisplayName("A user without an assigned tenant is never a recipient - not even when named")
    void aUserWithoutAnAssignmentIsNeverARecipient() {
        WorkflowEvent event = event(EventScope.USER);
        event.setTargetUsers("[\"stray\"]");

        assertTrue(resolver().resolve(event, subtree).isEmpty(),
                "no assignment means no subtree - and deliberately no fallback to a default tenant");
    }

    @Test
    @DisplayName("An unrestricted run still writes no row for a user without an assignment")
    void anUnrestrictedRunStillNeedsAnAssignment() {
        // An unrestricted run may address everybody, but a row still needs a tenant.
        List<NotificationRecipient> recipients =
                resolver().resolve(event(EventScope.TENANT), TenantScopeSnapshot.allTenants());
        assertEquals(Set.of("planner", "clerk", "stranger", "stray"), usernames(recipients),
                "unrestricted really does mean every user");

        publisher().publish(request(), targets(recipients));

        assertEquals(Set.of("planner", "clerk", "stranger"), writtenFor(),
                "the one without an assignment is dropped when the row is written, not silently defaulted");
    }

    @Test
    @DisplayName("An empty scope resolves nobody - it does not fall back to everybody")
    void anEmptyScopeResolvesNobody() {
        // A run without a session (schedule, queue, resumption): no stored restriction is not no restriction.
        assertTrue(resolver().resolve(event(EventScope.TENANT), TenantScopeSnapshot.nobody()).isEmpty());
        assertTrue(resolver().resolve(roleEvent(ROLE_REVIEWER), TenantScopeSnapshot.nobody()).isEmpty());
    }

    // ---------------------------------------------------- What is then written

    @Test
    @DisplayName("One row per recipient, each carrying that recipient's own tenant")
    void oneRowPerRecipientWithTheirOwnTenant() {
        publisher().publish(request(), targets(resolver().resolve(roleEvent(ROLE_REVIEWER), subtree)));

        assertEquals(2, written.size());
        assertEquals(NORTHWIND, tenantOf("planner"));
        assertEquals(RETAIL, tenantOf("clerk"),
                "the tenant on the row is the RECIPIENT's, not the run's");
        assertTrue(written.stream().allMatch(row -> row.getReadAt() == null), "new rows are unread");
        assertTrue(written.stream().allMatch(row -> "/workflows/approvals".equals(row.getLink())));
    }

    @Test
    @DisplayName("Reaching nobody fails - it does not write nothing and report success")
    void reachingNobodyFails() {
        IllegalArgumentException refused = assertThrows(IllegalArgumentException.class,
                () -> publisher().publish(request(), List.of()));

        assertTrue(refused.getMessage().contains("nobody"), refused.getMessage());
        assertTrue(written.isEmpty());
    }

    // ------------------------------------------------------------- The cap

    @Test
    @DisplayName("Two hundred recipients are written, two hundred and one are refused")
    void theFanOutIsCapped() {
        assertEquals(200, publisher().publish(request(), invented(200)),
                "the limit itself is still allowed");
        assertEquals(200, written.size());

        written.clear();
        IllegalArgumentException refused = assertThrows(IllegalArgumentException.class,
                () -> publisher().publish(request(), invented(201)));
        assertTrue(refused.getMessage().contains("200"), refused.getMessage());
        // Refused, not truncated, so nobody is silently left un-notified.
        assertTrue(written.isEmpty(), "nothing at all is written when the cap is exceeded");
    }

    @Test
    @DisplayName("The same person reached twice gets one row, not two")
    void aPersonReachedTwiceGetsOneRow() {
        publisher().publish(request(), List.of(
                new NotificationTarget("planner", NORTHWIND),
                new NotificationTarget("planner", NORTHWIND)));

        assertEquals(1, written.size());
    }

    @Test
    @DisplayName("A link that leaves the application is refused before any row exists")
    void aLinkThatLeavesIsRefusedBeforeWriting() {
        NotificationRequest outside = new NotificationRequest(NotificationCategory.TASK,
                NotificationSeverity.INFO, "Please look", null,
                "https://example.invalid/login", "WORKFLOW", "e-1");

        assertThrows(IllegalArgumentException.class,
                () -> publisher().publish(outside, List.of(new NotificationTarget("planner", NORTHWIND))));
        assertTrue(written.isEmpty());
    }

    // ------------------------------------------------------------- Machinery

    private NotificationRecipientResolver resolver() {
        return new NotificationRecipientResolver(userRepo(), new ObjectMapper());
    }

    private NotificationPublisher publisher() {
        return new NotificationPublisher(notificationRepo(), tenantRepo(tree));
    }

    private static NotificationRequest request() {
        return new NotificationRequest(NotificationCategory.TASK, NotificationSeverity.WARNING,
                "Four cases are waiting", "Two of them since yesterday.",
                "/workflows/approvals", "WORKFLOW", "e-1");
    }

    private static List<NotificationTarget> targets(List<NotificationRecipient> recipients) {
        return recipients.stream()
                .map(recipient -> new NotificationTarget(recipient.username(), recipient.tenantId()))
                .toList();
    }

    /** As many invented recipients as asked for, all inside the subtree. */
    private static List<NotificationTarget> invented(int count) {
        List<NotificationTarget> targets = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            targets.add(new NotificationTarget("reviewer-" + i, NORTHWIND));
        }
        return targets;
    }

    private static Set<String> usernames(List<NotificationRecipient> recipients) {
        return recipients.stream().map(NotificationRecipient::username).collect(Collectors.toSet());
    }

    private Set<String> writtenFor() {
        return written.stream().map(Notification::getRecipientUsername).collect(Collectors.toSet());
    }

    private Long tenantOf(String username) {
        return written.stream()
                .filter(row -> row.getRecipientUsername().equals(username))
                .findFirst().orElseThrow().getTenant().getId();
    }

    private static WorkflowEvent event(EventScope scope) {
        WorkflowEvent event = new WorkflowEvent("e-1", 7L, 1, "node-1", "60", "planner", EventType.IN_APP);
        event.setScope(scope);
        event.setTitle("Four cases are waiting");
        event.setMessage("Two of them since yesterday.");
        event.setPriority(EventPriority.HIGH);
        return event;
    }

    private static WorkflowEvent roleEvent(String role) {
        WorkflowEvent event = event(EventScope.ROLE);
        event.setTargetRoles("[\"" + role + "\"]");
        return event;
    }

    private static User user(String username, Long assignedTenantId, String... roles) {
        User user = new User();
        user.setUsername(username);
        user.setEmail(username + "@invalid");
        user.setActive(true);
        user.setRoles(new HashSet<>(Set.of(roles)));
        user.setGroups(new HashSet<>());
        if (assignedTenantId != null) {
            Tenant own = new Tenant("t" + assignedTenantId, null);
            own.setId(assignedTenantId);
            user.setAssignedTenant(own);
        }
        return user;
    }

    private UserRepository userRepo() {
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class}, (proxy, method, args) ->
                        switch (method.getName()) {
                            case "findAll" -> List.copyOf(users);
                            case "findByUsername", "findWithGroupsByUsername" -> users.stream()
                                    .filter(u -> u.getUsername().equals(args[0])).findFirst();
                            case "findByEmail" -> users.stream()
                                    .filter(u -> u.getEmail().equals(args[0])).findFirst();
                            case "findByAssignedTenant_IdIn" -> {
                                @SuppressWarnings("unchecked")
                                Collection<Long> ids = (Collection<Long>) args[0];
                                yield users.stream()
                                        .filter(u -> u.getAssignedTenantId() != null
                                                && ids.contains(u.getAssignedTenantId()))
                                        .toList();
                            }
                            default -> fallback(method.getReturnType());
                        });
    }


    private NotificationRepository notificationRepo() {
        return (NotificationRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{NotificationRepository.class}, (proxy, method, args) -> {
                    if ("saveAll".equals(method.getName())) {
                        @SuppressWarnings("unchecked")
                        Iterable<Notification> rows = (Iterable<Notification>) args[0];
                        rows.forEach(written::add);
                        return List.copyOf(written);
                    }
                    return fallback(method.getReturnType());
                });
    }


    /** Guard: a fixture without a sibling branch would make every check above meaningless. */
    @Test
    @DisplayName("The fixture really has somebody inside, somebody beside and somebody nowhere")
    void theFixtureIsWhatTheChecksAssume() {
        assertEquals(4, users.size());
        assertFalse(subtree.includes(EASTWIND), "the sibling has to be outside the scope");
        assertTrue(subtree.includes(RETAIL), "the child has to be inside it");
        assertFalse(subtree.includes(null), "and 'no tenant' is not a tenant");
    }
}
