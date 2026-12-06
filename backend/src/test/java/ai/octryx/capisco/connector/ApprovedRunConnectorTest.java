package ai.octryx.capisco.connector;

import ai.octryx.capisco.audit.model.AuditLogEntry;
import ai.octryx.capisco.audit.service.AuditHashChain;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.connector.ConnectorContract.CredentialConfig;
import ai.octryx.capisco.connector.rest.RestConnector;
import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.security.RepositoryUserDetailsService;
import ai.octryx.capisco.workflow.engine.WorkflowGraphEngine;
import ai.octryx.capisco.workflow.model.WorkflowApproval;
import ai.octryx.capisco.workflow.model.WorkflowVersion;
import ai.octryx.capisco.workflow.repository.WorkflowApprovalRepository;
import ai.octryx.capisco.workflow.repository.WorkflowVersionRepository;
import ai.octryx.capisco.workflow.service.ApprovalService;
import ai.octryx.capisco.workflow.service.ConnectorNodeService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.BiFunction;

import static org.junit.jupiter.api.Assertions.*;

/** A connector WRITE after an approval runs as the run's initiator, with that person's rights, and is audited. */
class ApprovedRunConnectorTest extends ConnectorFrameworkFixture {

    private final List<AuditLogEntry> trail = new CopyOnWriteArrayList<>();
    private final List<String> failures = new CopyOnWriteArrayList<>();

    private ApprovalService approvals(String initiator, String initiatorRole) {
        var chain = new AuditHashChain(null) {
            @Override
            public AuditLogEntry append(AuditLogEntry entry) {
                trail.add(entry);
                return entry;
            }
        };
        var audit = new AuditTrailService(null, chain);
        var registry = new ConnectorRegistry(List.of(new RestConnector()),
                List.of(target("svc", base, "svc-token", List.of("USER"), List.of("CONNECTOR_WRITER"), TICKET)),
                List.of(new CredentialConfig("svc-token", AuthMode.BEARER_FILE, token.toString(), null, null, null, null)),
                true, new ConnectorHttp(Duration.ofMillis(500), Duration.ofMillis(800), 1000),
                (action, id, details) -> audit.record(action, "CONNECTOR_OPERATION", id, details));
        var node = new ConnectorNodeService(registry);

        var approval = new WorkflowApproval("ap-1", 7L, 1, "approve", "default", initiator);
        approval.setContextData("{}");
        var version = new WorkflowVersion();
        version.setNodesData("[]");
        version.setEdgesData("[]");
        var repo = proxy(WorkflowApprovalRepository.class, (method, args) -> switch (method) {
            case "findByApprovalId" -> Optional.of(approval);
            case "save" -> args[0];
            default -> null;
        });
        var versions = proxy(WorkflowVersionRepository.class,
                (method, args) -> "findByWorkflowIdAndVersion".equals(method) ? Optional.of(version) : null);
        var engine = new WorkflowGraphEngine(null, null, null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, new ObjectMapper()) {
            @Override
            public Map<String, Object> resumeFromSuspension(List<Map<String, Object>> nodes, List<Map<String, Object>> edges,
                                                            String nodeId, String handle, Map<String, Object> context) {
                try {
                    node.execute(Map.of("operation", "connector.svc.create-ticket",
                            "params", Map.of("summary", "Release")), Map.of(), false);
                } catch (RuntimeException e) {
                    failures.add(e.getMessage());
                }
                return Map.of("status", "COMPLETED");
            }
        };
        var users = new RepositoryUserDetailsService() {
            @Override
            public UserDetails loadUserByUsername(String username) {
                if (!"alice".equals(username)) throw new UsernameNotFoundException(username);
                return new User("alice", "x", List.of(new SimpleGrantedAuthority("ROLE_" + initiatorRole)));
            }
        };
        var service = new ApprovalService(repo, new ObjectMapper(), versions, engine);
        ReflectionTestUtils.setField(service, "users", users);
        return service;
    }

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> type, BiFunction<String, Object[], Object> answer) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[]{type},
                (p, method, args) -> answer.apply(method.getName(), args));
    }

    private void awaitResume() throws InterruptedException {
        long end = System.currentTimeMillis() + 5000;
        while (trail.stream().noneMatch(e -> e.getAction().startsWith("CONNECTOR_")) && failures.isEmpty()
                && System.currentTimeMillis() < end) {
            Thread.sleep(20);
        }
    }

    @Test
    void theApprovedRunWritesAsItsInitiatorAndTheAuditNamesTheApprover() throws Exception {
        var service = approvals("alice", "CONNECTOR_WRITER");
        as("bob", "USER");
        assertTrue(service.approveRequest("ap-1", "bob", "ok", "default", List.of("USER")));
        awaitResume();

        assertEquals(List.of(), failures, "the resumed run is signed in as its initiator");
        assertEquals(List.of("POST /svc/tickets"), calls);
        var write = trail.stream().filter(e -> "CONNECTOR_WRITE".equals(e.getAction())).findFirst().orElseThrow();
        assertEquals("alice", write.getUsername(), "the initiator acts");
        assertTrue(write.getDetails().contains("approvedBy=bob"), write.getDetails());
        assertTrue(write.getDetails().contains("approval=ap-1"), write.getDetails());
    }

    @Test
    void theInitiatorsRightsDecideNotTheApprovers() throws Exception {
        var service = approvals("alice", "USER");
        as("bob", "ADMIN");
        assertTrue(service.approveRequest("ap-1", "bob", "ok", "default", List.of("ADMIN")));
        awaitResume();

        assertEquals(1, failures.size());
        assertTrue(failures.getFirst().contains("No right"), failures.getFirst());
        assertEquals(List.of(), calls, "nothing reaches the target");
    }

    @Test
    void anInitiatorWhoIsGoneLeavesTheRunWithoutRights() throws Exception {
        var service = approvals("gone", "CONNECTOR_WRITER");
        as("bob", "ADMIN");
        assertTrue(service.approveRequest("ap-1", "bob", "ok", "default", List.of("ADMIN")));
        awaitResume();

        assertEquals(1, failures.size());
        assertTrue(failures.getFirst().contains("Not signed in"), failures.getFirst());
        assertEquals(List.of(), calls);
    }
}
