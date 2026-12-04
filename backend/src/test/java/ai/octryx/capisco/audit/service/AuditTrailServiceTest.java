package ai.octryx.capisco.audit.service;

import ai.octryx.capisco.audit.model.AuditLogEntry;
import ai.octryx.capisco.audit.repository.AuditLogEntryRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.context.request.RequestContextHolder;

import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The entity audit trail: fields, user resolution, truncation, and that record() swallows errors while writeAuditEntry() does not.
 * Runs over a real {@link AuditHashChain} with proxy stand-ins for the database.
 */
class AuditTrailServiceTest {

    private final List<AuditLogEntry> saved = new ArrayList<>();

    /**
     * Repository proxy that records saveAndFlush() and pretends the entry is in
     * the table afterwards - the next link then finds it as its predecessor.
     * Only that way does a broken chain show up.
     */
    private AuditLogEntryRepository recordingRepository() {
        InvocationHandler handler = (proxy, method, args) -> switch (method.getName()) {
            case "saveAndFlush", "save" -> {
                AuditLogEntry entry = (AuditLogEntry) args[0];
                entry.setId((long) (saved.size() + 1));
                saved.add(entry);
                yield entry;
            }
            case "findTopByEntryHashIsNotNullOrderByIdDesc" ->
                    saved.isEmpty() ? Optional.empty()
                            : Optional.of(saved.get(saved.size() - 1));
            case "findAllByOrderByIdAsc" -> List.copyOf(saved);
            case "toString" -> "AuditLogEntryRepositoryProxy";
            default -> defaultValue(method.getReturnType());
        };
        return (AuditLogEntryRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{AuditLogEntryRepository.class},
                handler);
    }

    /** Repository proxy whose accesses always fail. */
    private AuditLogEntryRepository failingRepository() {
        InvocationHandler handler = (proxy, method, args) -> {
            throw new IllegalStateException("database down");
        };
        return (AuditLogEntryRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{AuditLogEntryRepository.class},
                handler);
    }

    /**
     * EntityManager stand-in for the chain lock. The lock itself cannot be
     * replayed without Postgres; the point here is only that the path to it is
     * walked unchanged.
     */
    private EntityManager entityManagerStub() {
        Query query = (Query) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{Query.class},
                (proxy, method, args) -> "setParameter".equals(method.getName()) ? proxy : null);
        return (EntityManager) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{EntityManager.class},
                (proxy, method, args) -> "createNativeQuery".equals(method.getName())
                        ? query : defaultValue(method.getReturnType()));
    }

    private static Object defaultValue(Class<?> returnValue) {
        if (returnValue == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(returnValue)) return List.of();
        if (returnValue == boolean.class) return false;
        if (returnValue == long.class) return 0L;
        if (returnValue == int.class) return 0;
        return null;
    }

    private AuditTrailService service(AuditLogEntryRepository repository) {
        AuditHashChain chain = new AuditHashChain(repository);
        chain.setEntityManager(entityManagerStub());
        return new AuditTrailService(repository, chain);
    }

    @BeforeEach
    void setUp() {
        saved.clear();
        SecurityContextHolder.clearContext();
        RequestContextHolder.resetRequestAttributes();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    @DisplayName("record() swallows repository exceptions (fail-safe)")
    void recordSwallowsErrors() {
        AuditTrailService service = service(failingRepository());
        assertDoesNotThrow(() -> service.record("CREATE", "WORKFLOW", "1", "Created workflow 'x'"));
    }

    @Test
    @DisplayName("record() stores all fields including timestamp and tenant fallback")
    void recordStoresEveryField() {
        AuditTrailService service = service(recordingRepository());
        service.record("DELETE", "THEME", "42", "Deleted theme 'Dark'");

        assertEquals(1, saved.size(), "record() really has to write the entry");
        AuditLogEntry entry = saved.get(0);
        assertEquals("DELETE", entry.getAction());
        assertEquals("THEME", entry.getEntityType());
        assertEquals("42", entry.getEntityId());
        assertEquals("Deleted theme 'Dark'", entry.getDetails());
        assertEquals("SUCCESS", entry.getOutcome());
        assertNotNull(entry.getTimestamp());
        // no request context in a unit test -> TenantResolver fallback
        assertEquals("default", entry.getTenantId());
        // the incidental entries hang off the chain as well, otherwise the
        // verification would report a break at every gap
        assertNotNull(entry.getEntryHash());
    }

    @Test
    @DisplayName("The user name comes from the SecurityContext")
    void usernameFromTheSecurityContext() {
        TestingAuthenticationToken auth = new TestingAuthenticationToken("alice", "pw", "ROLE_ADMIN");
        auth.setAuthenticated(true);
        SecurityContextHolder.getContext().setAuthentication(auth);

        AuditTrailService service = service(recordingRepository());
        service.record("UPDATE", "DATASOURCE", "7", "Updated datasource 'pg'");

        assertEquals("alice", saved.get(0).getUsername());
    }

    @Test
    @DisplayName("An AnonymousAuthenticationToken leads to the user name 'system'")
    void anonymousBecomesSystem() {
        AnonymousAuthenticationToken auth = new AnonymousAuthenticationToken(
                "key", "anonymousUser", AuthorityUtils.createAuthorityList("ROLE_ANONYMOUS"));
        SecurityContextHolder.getContext().setAuthentication(auth);

        AuditTrailService service = service(recordingRepository());
        service.record("CREATE", "TEMPLATE", "3", "Created template 't'");

        assertEquals("system", saved.get(0).getUsername());
    }

    @Test
    @DisplayName("No Authentication object leads to the user name 'system'")
    void withoutLoginItBecomesSystem() {
        AuditTrailService service = service(recordingRepository());
        service.record("CREATE", "ACTION_BUTTON", "9", "Created action button 'go'");

        assertEquals("system", saved.get(0).getUsername());
    }

    @Test
    @DisplayName("Details are truncated to at most 500 characters")
    void detailsAreTruncated() {
        AuditTrailService service = service(recordingRepository());
        service.record("UPDATE", "APPBUILDER_PAGE", "5", "x".repeat(2000));

        String details = saved.get(0).getDetails();
        assertEquals(AuditTrailService.MAX_DETAILS_LENGTH, details.length());
        assertTrue(details.endsWith("..."));
    }

    @Test
    @DisplayName("Null details stay null")
    void nullDetailsAreAllowed() {
        AuditTrailService service = service(recordingRepository());
        assertDoesNotThrow(() -> service.record("DELETE", "WORKFLOW", "1", null));
        assertEquals(1, saved.size());
    }

    // ------------------------------------------------------------------ Record and chain

    /**
     * The opposite pole to record(): on a business audit record an error must
     * NOT be swallowed. Otherwise a change to foreign business data would count
     * as done without being recorded anywhere.
     */
    @Test
    @DisplayName("writeAuditEntry() fails loudly when nothing can be written")
    void theAuditEntryFailsLoudly() {
        AuditTrailService service = service(failingRepository());
        assertThrows(RuntimeException.class, () -> service.writeAuditEntry(
                "ORDER_FLAG", "ORDER", "1042", "marked as urgent", "SUCCESS",
                8L, "Order review", 3, "audit1", "alice", "tenant-a"));
    }

    @Test
    @DisplayName("writeAuditEntry() takes over the flow details and chains onto the predecessor")
    void theAuditEntryHangsOffItsPredecessor() {
        AuditTrailService service = service(recordingRepository());

        AuditLogEntry first = service.writeAuditEntry(
                "ORDER_FLAG", "ORDER", "1042", "marked as urgent", "SUCCESS",
                8L, "Order review", 3, "audit1", "alice", "tenant-a");
        AuditLogEntry second = service.writeAuditEntry(
                "ORDER_FLAG", "ORDER", "4712", "marked as urgent", "SUCCESS",
                8L, "Order review", 3, "audit1", "alice", "tenant-a");

        assertEquals(Long.valueOf(8), first.getWorkflowId());
        assertEquals("Order review", first.getWorkflowName());
        assertEquals(Integer.valueOf(3), first.getWorkflowVersion());
        assertEquals("audit1", first.getNodeId());
        assertEquals("alice", first.getUsername());
        assertEquals("tenant-a", first.getTenantId());

        assertEquals("", first.getPrevHash(), "the first entry has no predecessor");
        assertEquals(first.getEntryHash(), second.getPrevHash());
        assertNotEquals(first.getEntryHash(), second.getEntryHash());
    }

    /**
     * The chain is only worth as much as its verification: if a row is altered
     * afterwards, exactly that row has to be reported.
     */
    @Test
    @DisplayName("verifyChain() finds the entry that was changed afterwards")
    void theCheckFindsTheChange() {
        AuditTrailService service = service(recordingRepository());
        service.writeAuditEntry("ORDER_FLAG", "ORDER", "1", "eins", "SUCCESS",
                8L, "Order review", 3, "audit1", "alice", "tenant-a");
        service.writeAuditEntry("ORDER_FLAG", "ORDER", "2", "two", "SUCCESS",
                8L, "Order review", 3, "audit1", "alice", "tenant-a");
        service.writeAuditEntry("ORDER_FLAG", "ORDER", "3", "drei", "SUCCESS",
                8L, "Order review", 3, "audit1", "alice", "tenant-a");

        assertEquals(true, service.verifyChain().get("intact"));

        saved.get(1).setDetails("nachtraeglich geschoent");

        Map<String, Object> result = service.verifyChain();
        assertEquals(false, result.get("intact"));
        assertEquals(2L, result.get("brokenAtId"));
    }
}
