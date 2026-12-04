package ai.octryx.capisco.notification;

import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Limit;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import static ai.octryx.capisco.notification.NotificationFixtures.*;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * What a person may read out of the bell: filtered on the principal AND the visible tenants.
 * The fixture holds a row addressed to the caller outside their tenants so the second condition is exercised.
 */
class NotificationInboxTest {


    private final List<Tenant> tree = tree();

    private final List<Notification> store = new ArrayList<>();

    private User signedIn;

    NotificationInboxTest() {
        store.add(row(1L, "planner", NORTHWIND, null));
        store.add(row(2L, "planner", RETAIL, null));
        store.add(row(3L, "colleague", NORTHWIND, null));
        store.add(row(4L, "planner", EASTWIND, null));
        store.add(row(5L, "planner", NORTHWIND, LocalDateTime.now().minusHours(2)));
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    // ------------------------------------------------------------- Reading

    @Test
    @DisplayName("The list holds the caller's rows from the tenants they can see - and nothing else")
    void theListIsTheCallersOwnAndInScope() {
        signIn("planner", Set.of("USER"), NORTHWIND);

        Set<Long> listed = controller().list(null).stream()
                .map(NotificationDto::id).collect(Collectors.toSet());

        assertEquals(Set.of(1L, 2L, 5L), listed, "own tenant and the one below it");
        assertFalse(listed.contains(3L), "a colleague's row is not the caller's");
        assertFalse(listed.contains(4L),
                "a row addressed to the caller in a tenant they cannot see stays invisible");
    }

    @Test
    @DisplayName("The unread count answers the same question as the list")
    void theUnreadCountMatchesTheList() {
        signIn("planner", Set.of("USER"), NORTHWIND);

        assertEquals(2L, controller().unreadCount().get("unread"),
                "two unread in scope; the read one and the two foreign ones do not count");
    }

    @Test
    @DisplayName("The DTO carries no workflow context - it has no field that could")
    void theDtoCannotCarryTheContext() {
        signIn("planner", Set.of("USER"), NORTHWIND);
        NotificationDto first = controller().list(null).get(0);

        Set<String> fields = java.util.Arrays.stream(NotificationDto.class.getRecordComponents())
                .map(java.lang.reflect.RecordComponent::getName).collect(Collectors.toSet());
        // titleKey/textKey/params: only what the PLATFORM writes (a monitoring alert: translation keys and the values of
        // their placeholders - tenant name, loop, resource), never a workflow's variables.
        assertEquals(Set.of("id", "category", "severity", "title", "text", "link",
                        "createdAt", "readAt", "sourceType", "sourceId", "titleKey", "textKey", "params"), fields,
                "the context column of the event holds every variable of the run;"
                        + " a field added here is how it would get out");
        assertNotNull(first.link(), "and the link is what makes it worth reading at all");
    }

    // -------------------------------------------------------- Marking read

    @Test
    @DisplayName("Marking one's own notification read works once and stays")
    void theCallerMayMarkTheirOwnRead() {
        signIn("planner", Set.of("USER"), NORTHWIND);

        assertEquals(HttpStatus.NO_CONTENT, controller().markRead(1L).getStatusCode());
        assertNotNull(find(1L).getReadAt());
        assertEquals(1L, controller().unreadCount().get("unread"));
    }

    @Test
    @DisplayName("Another user's row answers 404 and stays unread")
    void anotherUsersRowIsRefused() {
        signIn("planner", Set.of("USER"), NORTHWIND);

        assertEquals(HttpStatus.NOT_FOUND, controller().markRead(3L).getStatusCode(),
                "404, not 403 - there is nothing to tell them about it, including that it exists");
        assertNull(find(3L).getReadAt(), "and it was not touched on the way to the answer");
    }

    @Test
    @DisplayName("A row outside the caller's tenants answers 404 as well")
    void aRowOutsideTheTenantsIsRefused() {
        signIn("planner", Set.of("USER"), NORTHWIND);

        assertEquals(HttpStatus.NOT_FOUND, controller().markRead(4L).getStatusCode());
        assertNull(find(4L).getReadAt());
    }

    // ---------------------------------------------------------- The limits

    @Test
    @DisplayName("The list is capped: twenty by default, fifty at most")
    void theListIsCapped() {
        signIn("planner", Set.of("USER"), NORTHWIND);
        for (long id = 100; id < 200; id++) {
            store.add(row(id, "planner", NORTHWIND, null));
        }

        assertEquals(20, controller().list(null).size(), "the default");
        assertEquals(5, controller().list(5).size(), "a smaller request is honoured");
        assertEquals(50, controller().list(500).size(), "a larger one is not");
        assertEquals(20, controller().list(0).size(), "nonsense falls back to the default");
    }

    // ------------------------------------------------------ The edge cases

    @Test
    @DisplayName("A user without an assigned tenant sees an empty bell, not an error")
    void aUserWithoutATenantSeesNothing() {
        // An empty list is the truthful answer; an error here would show on every page the header polls.
        signIn("stray", Set.of("USER"), null);
        store.add(row(6L, "stray", NORTHWIND, null));

        assertTrue(controller().list(null).isEmpty());
        assertEquals(0L, controller().unreadCount().get("unread"));
        assertEquals(HttpStatus.NOT_FOUND, controller().markRead(6L).getStatusCode());
    }

    @Test
    @DisplayName("An ADMIN is unrestricted by tenant - but still only reads their own rows")
    void anAdminIsStillOnlyThemselves() {
        signIn("chief", Set.of("ADMIN", "USER"), null);
        store.add(row(7L, "chief", EASTWIND, null));

        Set<Long> listed = controller().list(null).stream()
                .map(NotificationDto::id).collect(Collectors.toSet());
        assertEquals(Set.of(7L), listed,
                "no tenant restriction, and the principal condition still holds on its own");
        assertEquals(HttpStatus.NOT_FOUND, controller().markRead(1L).getStatusCode(),
                "an ADMIN does not get to mark somebody else's notification read");
    }

    // ------------------------------------------------------------- Machinery

    private NotificationController controller() {
        return new NotificationController(notificationRepo(),
                new TenantContextService(userRepo(), tenantRepo(tree)));
    }

    private Notification find(long id) {
        return store.stream().filter(n -> n.getId().equals(id)).findFirst().orElseThrow();
    }

    private Notification row(long id, String recipient, long tenantId, LocalDateTime readAt) {
        Tenant tenant = tree.stream().filter(t -> t.getId() == tenantId).findFirst().orElseThrow();
        Notification notification = new Notification(recipient, tenant, NotificationCategory.TASK,
                NotificationSeverity.INFO, "Four cases are waiting", "Two of them since yesterday.",
                "/workflows/approvals", "WORKFLOW", "e-" + id);
        notification.setId(id);
        notification.setCreatedAt(LocalDateTime.now().minusMinutes(id));
        notification.setReadAt(readAt);
        return notification;
    }

    private void signIn(String username, Set<String> roles, Long assignedTenantId) {
        List<SimpleGrantedAuthority> authorities = roles.stream()
                .map(role -> new SimpleGrantedAuthority("ROLE_" + role)).toList();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "n/a", authorities));

        User user = new User();
        user.setId(1L);
        user.setUsername(username);
        user.setRoles(new HashSet<>(roles));
        user.setGroups(new HashSet<>());
        if (assignedTenantId != null) {
            user.setAssignedTenant(tree.stream()
                    .filter(t -> t.getId().equals(assignedTenantId)).findFirst().orElseThrow());
        }
        this.signedIn = user;
    }

    /** The store, answering the derived queries the way the database would. */
    private NotificationRepository notificationRepo() {
        return (NotificationRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{NotificationRepository.class}, (proxy, method, args) ->
                        switch (method.getName()) {
                            case "findByRecipientUsernameOrderByCreatedAtDesc" ->
                                    newest(mine((String) args[0]), (Limit) args[1]);
                            case "findByRecipientUsernameAndTenant_IdInOrderByCreatedAtDesc" ->
                                    newest(inTenants(mine((String) args[0]), args[1]), (Limit) args[2]);
                            case "countByRecipientUsernameAndReadAtIsNull" ->
                                    (long) unread(mine((String) args[0])).size();
                            case "countByRecipientUsernameAndReadAtIsNullAndTenant_IdIn" ->
                                    (long) unread(inTenants(mine((String) args[0]), args[1])).size();
                            case "findByIdAndRecipientUsername" -> mine((String) args[1]).stream()
                                    .filter(n -> n.getId().equals(args[0])).findFirst();
                            case "findByIdAndRecipientUsernameAndTenant_IdIn" ->
                                    inTenants(mine((String) args[1]), args[2]).stream()
                                            .filter(n -> n.getId().equals(args[0])).findFirst();
                            case "save" -> args[0];
                            default -> fallback(method.getReturnType());
                        });
    }

    private List<Notification> mine(String username) {
        return store.stream().filter(n -> n.getRecipientUsername().equals(username)).toList();
    }

    private static List<Notification> inTenants(List<Notification> rows, Object tenantIds) {
        Collection<?> ids = (Collection<?>) tenantIds;
        return rows.stream().filter(n -> ids.contains(n.getTenant().getId())).toList();
    }

    private static List<Notification> unread(List<Notification> rows) {
        return rows.stream().filter(n -> n.getReadAt() == null).toList();
    }

    private static List<Notification> newest(List<Notification> rows, Limit limit) {
        return rows.stream()
                .sorted(Comparator.comparing(Notification::getCreatedAt).reversed())
                .limit(limit.max())
                .toList();
    }

    private UserRepository userRepo() {
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class}, (proxy, method, args) ->
                        switch (method.getName()) {
                            case "findByUsername", "findWithGroupsByUsername" ->
                                    signedIn != null && signedIn.getUsername().equals(args[0])
                                            ? Optional.of(signedIn) : Optional.empty();
                            default -> fallback(method.getReturnType());
                        });
    }


}
