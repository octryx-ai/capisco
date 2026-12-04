package ai.octryx.capisco.workflow.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.notification.Notification;
import ai.octryx.capisco.notification.NotificationCategory;
import ai.octryx.capisco.notification.NotificationPublisher;
import ai.octryx.capisco.notification.NotificationSeverity;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.workflow.model.EventType;
import ai.octryx.capisco.workflow.model.WorkflowEvent;
import ai.octryx.capisco.workflow.notification.NotificationProperties;
import ai.octryx.capisco.workflow.notification.NotificationRecipientResolver;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The event step from node configuration to notification rows; a step that reaches nobody fails.
 * Tenants and users are invented.
 */
class EventNodeNotificationTest {

    private static final long NORTHWIND = 10L;
    private static final long RETAIL = 11L;
    private static final long EASTWIND = 20L;

    private static final String ROLE_REVIEWER = "REVIEWER";

    private final List<Tenant> tree = List.of(
            tenant(NORTHWIND, "Northwind"), tenant(RETAIL, "Northwind Retail"), tenant(EASTWIND, "Eastwind"));

    private final List<User> users = List.of(
            user("planner", NORTHWIND), user("clerk", RETAIL), user("stranger", EASTWIND));

    /** The events the workflow tried to send. */
    private final List<WorkflowEvent> events = new ArrayList<>();
    /** The rows a person can read afterwards. */
    private final List<Notification> written = new ArrayList<>();

    // --------------------------------------------------- The step that works

    @Test
    @DisplayName("An in-app step writes one row per recipient and reports how many")
    void theStepReportsWhatItReached() {
        Map<String, Object> result = run(configuration(), subtree());

        assertEquals(true, result.get("success"));
        assertEquals(2, result.get("recipientCount"),
                "the count is part of the result, not only of the log");
        assertEquals(Set.of("planner", "clerk"),
                written.stream().map(Notification::getRecipientUsername).collect(Collectors.toSet()));
        assertEquals(1, events.size(), "the event row stays the record of what was tried");
    }

    @Test
    @DisplayName("Priority becomes severity, and an unset category becomes TASK")
    void thePriorityAndCategoryArriveOnTheRow() {
        Map<String, Object> configuration = configuration();
        configuration.put("priority", "URGENT");
        run(configuration, subtree());

        Notification row = written.get(0);
        assertEquals(NotificationSeverity.CRITICAL, row.getSeverity(),
                "urgent is the one that may interrupt somebody");
        assertEquals(NotificationCategory.TASK, row.getCategory());
        assertEquals("/workflows/approvals", row.getLink());
        assertEquals("WORKFLOW", row.getSourceType());
    }

    // ------------------------------------------------ The step that reaches nobody

    @Test
    @DisplayName("Zero recipients fails the step - it does not warn and carry on")
    void zeroRecipientsFailsTheStep() {
        // A run without a session (schedule, queue, resumption) addresses nobody.
        Map<String, Object> result = run(configuration(), TenantScopeSnapshot.nobody());

        assertEquals(false, result.get("success"));
        assertEquals(0, result.get("recipientCount"));
        assertTrue(String.valueOf(result.get("error")).contains("nobody"), result.toString());
        assertTrue(written.isEmpty());
    }

    @Test
    @DisplayName("A role nobody in the subtree holds is the same failure")
    void anUnheldRoleFailsTheStepToo() {
        Map<String, Object> configuration = configuration();
        configuration.put("targetRoles", List.of("AUDITOR"));

        assertEquals(false, run(configuration, subtree()).get("success"));
    }

    @Test
    @DisplayName("A recipient outside the subtree does not save the step from failing")
    void aRecipientOutsideTheSubtreeDoesNotCount() {
        Map<String, Object> configuration = configuration();
        configuration.put("scope", "USER");
        configuration.remove("targetRoles");
        configuration.put("targetUsers", List.of("stranger"));

        Map<String, Object> result = run(configuration, subtree());

        assertEquals(false, result.get("success"),
                "naming somebody in a sibling branch reaches nobody, and reaching nobody fails");
        assertTrue(written.isEmpty());
    }

    // ------------------------------------------------------------- The link

    @Test
    @DisplayName("A link that leaves the application is refused before the event is written")
    void anAbsoluteLinkIsRefusedFirst() {
        Map<String, Object> configuration = configuration();
        configuration.put("link", "https://example.invalid/login");

        Map<String, Object> result = run(configuration, subtree());

        assertEquals(false, result.get("success"));
        assertTrue(events.isEmpty(),
                "a step that would point people out of the application is broken, not half-run");
        assertTrue(written.isEmpty());
    }

    @Test
    @DisplayName("A missing link is refused as well - a notification you cannot act on is a log line")
    void aMissingLinkIsRefused() {
        Map<String, Object> configuration = configuration();
        configuration.remove("link");

        assertEquals(false, run(configuration, subtree()).get("success"));
        assertTrue(events.isEmpty());
    }

    // ----------------------------------------------------------- The defaults

    @Test
    @DisplayName("A node whose type was never set is in-app, and is held to the link rule")
    void theUnsetTypeIsInApp() {
        Map<String, Object> configuration = configuration();
        configuration.remove("eventType");

        Map<String, Object> withLink = run(configuration, subtree());
        assertEquals(EventType.IN_APP.name(), withLink.get("eventType"),
                "email ships disabled - the default of a node nobody opened has to be the one that works");
        assertEquals(2, withLink.get("recipientCount"));

        reset();
        configuration.remove("link");
        assertEquals(false, run(configuration, subtree()).get("success"),
                "and being in-app by default means the link is required by default");
    }

    @Test
    @DisplayName("A missing title is an error - there is no fallback text any more")
    void aMissingTitleIsAnError() {
        Map<String, Object> configuration = configuration();
        configuration.remove("title");

        Map<String, Object> result = run(configuration, subtree());

        assertEquals(false, result.get("success"));
        assertTrue(events.isEmpty());
        assertFalse(written.stream().anyMatch(row -> row.getTitle().contains("Workflow Notification")));
    }

    // ------------------------------------------------------------- Machinery

    /** The scope a run started by somebody sitting on Northwind would carry. */
    private static TenantScopeSnapshot subtree() {
        return TenantScopeSnapshot.of(List.of(NORTHWIND, RETAIL));
    }

    // ------------------------------------------- Placeholders in title and link

    @Test
    @DisplayName("The title is resolved, not shown to the reader with its placeholder")
    void theTitleIsResolved() {
        Map<String, Object> configuration = configuration();
        configuration.put("title", "Order ${orderKey} was opened");
        configuration.put("link", "/orders/${orderKey}");

        Map<String, Object> result = run(configuration, subtree(), Map.of("orderKey", "1042"));

        assertEquals(true, result.get("success"));
        assertEquals("Order 1042 was opened", written.get(0).getTitle(),
                "the bell shows the title in bold - a placeholder there is what a colleague reports as broken");
        assertEquals("/orders/1042", written.get(0).getLink(),
                "and the link has to lead somewhere once it is clicked");
    }

    @Test
    @DisplayName("A link whose placeholder resolves to nothing fails instead of leading nowhere")
    void anUnresolvedLinkFails() {
        Map<String, Object> configuration = configuration();
        configuration.put("link", "/orders/${missing}");

        Map<String, Object> result = run(configuration, subtree(), Map.of());

        assertEquals(false, result.get("success"));
        assertEquals(0, written.size(), "nothing is written when the link cannot be built");
    }

    @Test
    @DisplayName("A placeholder cannot smuggle an absolute URL past the link check")
    void aPlaceholderCannotBecomeAnAbsoluteUrl() {
        Map<String, Object> configuration = configuration();
        configuration.put("link", "${somewhere}");

        Map<String, Object> result = run(configuration, subtree(),
                Map.of("somewhere", "https://evil.invalid/steal"));

        assertEquals(false, result.get("success"),
                "the check has to run on the resolved string, or it checks the wrong thing");
        assertEquals(0, written.size());
    }

    private Map<String, Object> configuration() {
        Map<String, Object> configuration = new HashMap<>();
        configuration.put("eventType", "IN_APP");
        configuration.put("scope", "ROLE");
        configuration.put("targetRoles", List.of(ROLE_REVIEWER));
        configuration.put("title", "Four orders are waiting");
        configuration.put("message", "Two of them since yesterday.");
        configuration.put("link", "/workflows/approvals");
        return configuration;
    }

    private void reset() {
        events.clear();
        written.clear();
    }

    /** Runs the real node service over the real event service and publisher. */
    private Map<String, Object> run(Map<String, Object> configuration, TenantScopeSnapshot scope) {
        return run(configuration, scope, Map.of());
    }

    /** Runs the node with flow variables, so placeholders have something to resolve against. */
    private Map<String, Object> run(Map<String, Object> configuration, TenantScopeSnapshot scope,
                                    Map<String, Object> variables) {
        NotificationRecipientResolver resolver =
                new NotificationRecipientResolver(EventNodeTestRepositories.users(users), new ObjectMapper());
        EventService eventService = new EventService(EventNodeTestRepositories.events(events), new ObjectMapper(),
                List.of(), resolver, new NotificationProperties());
        EventNodeService node = new EventNodeService(eventService, resolver,
                new NotificationPublisher(EventNodeTestRepositories.notifications(written), EventNodeTestRepositories.tenants(tree)));

        Map<String, Object> nodeConfig = new HashMap<>();
        nodeConfig.put("configuration", configuration);

        Map<String, Object> context = new HashMap<>();
        context.put("workflowId", 7L);
        context.put("workflowVersion", 1);
        context.put("currentNodeId", "node-1");
        context.put("tenantId", "60");
        context.put("username", "planner");
        context.putAll(scope.asContextEntries());
        context.putAll(variables);

        return node.handleEventNode(nodeConfig, context);
    }

    private static Tenant tenant(long id, String name) {
        Tenant tenant = new Tenant(name, null);
        tenant.setId(id);
        return tenant;
    }

    private static User user(String username, long assignedTenantId) {
        User user = new User();
        user.setUsername(username);
        user.setEmail(username + "@invalid");
        user.setActive(true);
        user.setRoles(new HashSet<>(Set.of(ROLE_REVIEWER)));
        user.setGroups(new HashSet<>());
        Tenant own = new Tenant("t" + assignedTenantId, null);
        own.setId(assignedTenantId);
        user.setAssignedTenant(own);
        return user;
    }
}
