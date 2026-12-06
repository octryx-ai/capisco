package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.audit.model.AuditLogEntry;
import ai.octryx.capisco.audit.repository.AuditLogEntryRepository;
import ai.octryx.capisco.audit.service.AuditHashChain;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.script.config.ScriptSecurityConfig;
import ai.octryx.capisco.script.processor.JavaScriptProcessor;
import ai.octryx.capisco.script.service.ScriptExecutionService;
import ai.octryx.capisco.workflow.model.TimerMode;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.model.WorkflowApproval;
import ai.octryx.capisco.workflow.model.WorkflowJob;
import ai.octryx.capisco.workflow.model.WorkflowVersion;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workflow.repository.WorkflowVersionRepository;
import ai.octryx.capisco.workflow.service.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.BiFunction;
import java.util.function.Function;

/** Engine fixture without Mockito: repositories as proxies, services as subclasses with overridden methods. */
abstract class WorkflowExecutionFixture {

    /** Runs "scripts" through the registered Java handlers. */
    static class FakeWorkflowExecutionService extends WorkflowExecutionService {
        BiFunction<String, Map<String, Object>, Map<String, Object>> inlineHandler;
        BiFunction<Long, Map<String, Object>, Map<String, Object>> linkedHandler;

        FakeWorkflowExecutionService() {
            super(null, null);
        }

        @Override
        public Map<String, Object> executeScriptNode(String content, String type, Map<String, Object> vars) {
            return inlineHandler != null ? inlineHandler.apply(content, vars) : new HashMap<>();
        }

        @Override
        public Map<String, Object> executeLinkedScript(Long scriptId, Map<String, Object> vars) {
            return linkedHandler != null ? linkedHandler.apply(scriptId, vars) : new HashMap<>();
        }
    }

    /** Runs conditions on the real sandboxed JavaScript processor. */
    static class SandboxedScriptExecutionService extends ScriptExecutionService {
        private final JavaScriptProcessor javascript = new JavaScriptProcessor();

        SandboxedScriptExecutionService() {
            ScriptSecurityConfig config = new ScriptSecurityConfig();
            ScriptSecurityConfig.LanguageConfig language = new ScriptSecurityConfig.LanguageConfig();
            language.setEnabled(true);
            language.setTimeoutSeconds(5);
            config.getLanguages().put("javascript", language);
            ReflectionTestUtils.setField(javascript, "securityConfig", config);
        }

        @Override
        public Map<String, Object> executeScript(String content, Map<String, Object> input,
                                                 String language, boolean cleanOutput) {
            return javascript.executeScript(content, input, cleanOutput);
        }
    }

    static class FakeHttpServiceClient extends HttpServiceClient {
        ServiceResponse next = ServiceResponse.success(Map.of("ok", true), 200);

        @Override
        public ServiceResponse executeRequest(Map<String, Object> config, Map<String, Object> context) {
            return next;
        }
    }

    static class FakeRoleAuthorizationService extends RoleAuthorizationService {
        boolean authorized = true;

        @Override
        public AuthorizationResult checkAuthorization(String username, List<String> roles,
                                                      Map<String, Object> configuration) {
            return authorized ? AuthorizationResult.granted()
                    : AuthorizationResult.denied("nope", "DENIED");
        }
    }

    static class FakeEventNodeService extends EventNodeService {
        final List<Map<String, Object>> firedEvents = new ArrayList<>();

        FakeEventNodeService() {
            super(null, null, null);
        }

        @Override
        public Map<String, Object> handleEventNode(Map<String, Object> nodeConfig,
                                                   Map<String, Object> contextVariables) {
            firedEvents.add(nodeConfig);
            Map<String, Object> result = new HashMap<>();
            result.put("success", true);
            result.put("eventId", "event-" + firedEvents.size());
            return result;
        }
    }

    static class FakeApprovalService extends ApprovalService {
        WorkflowApproval created;

        FakeApprovalService() {
            super(null, new ObjectMapper(), null, null);
        }

        @Override
        public WorkflowApproval createApprovalRequest(Long workflowId, Integer workflowVersion,
                                                      String nodeId, String tenantId, String requestedBy,
                                                      Map<String, Object> configuration,
                                                      Map<String, Object> contextData,
                                                      Map<String, Object> inputData) {
            created = new WorkflowApproval("approval-1", workflowId, workflowVersion,
                    nodeId, tenantId, requestedBy);
            return created;
        }
    }

    static class FakeJobQueueService extends WorkflowJobQueueService {
        WorkflowJob scheduled;

        FakeJobQueueService() {
            super(null, null, null, null, null);
        }

        @Override
        public WorkflowJob scheduleJob(Long workflowId, Integer workflowVersion, String nodeId,
                                       Map<String, Object> inputData, Map<String, Object> contextData,
                                       LocalDateTime scheduledTime, TimerMode timerMode,
                                       Map<String, Object> timerConfig, String createdBy) {
            scheduled = new WorkflowJob("job-1", workflowId, workflowVersion, nodeId);
            scheduled.setScheduledTime(scheduledTime);
            return scheduled;
        }
    }

    static class FakeQueueNodeService extends QueueNodeService {
        final List<Map<String, Object>> published = new ArrayList<>();

        FakeQueueNodeService() {
            super(null, null, new ObjectMapper());
        }

        @Override
        public Map<String, Object> publish(String brokerType, String destination, String key, Object payload) {
            Map<String, Object> msg = new HashMap<>();
            msg.put("brokerType", brokerType); msg.put("destination", destination); msg.put("payload", payload);
            published.add(msg);
            return Map.of("success", true, "brokerType", brokerType, "destination", String.valueOf(destination));
        }
    }

    static class FakeKeyValueNodeService extends KeyValueNodeService {
        static final List<String> calls = new ArrayList<>();

        @Override
        public Map<String, Object> execute(Map<String, Object> configuration, Map<String, Object> variables) {
            calls.add(String.valueOf(configuration.getOrDefault("operation", "?")));
            return Map.of("success", true, "value", "kv");
        }
    }

    static class FakeDataQueryNodeService extends DataQueryNodeService {
        static Function<Map<String, Object>, List<Object>> supplier = cfg -> List.of();

        @Override
        public Map<String, Object> execute(Map<String, Object> configuration, Map<String, Object> variables) {
            Map<String, Object> resolved = new HashMap<>();
            configuration.forEach((k, v) -> {
                String text = String.valueOf(v);
                if (text.startsWith("${") && text.endsWith("}")) {
                    resolved.put(k, String.valueOf(variables.get(text.substring(2, text.length() - 1))));
                } else {
                    resolved.put(k, v);
                }
            });
            return Map.of("success", true, "data", supplier.apply(resolved));
        }
    }

    FakeWorkflowExecutionService scriptRunner;
    FakeHttpServiceClient httpClient;
    FakeRoleAuthorizationService authService;
    FakeEventNodeService eventNodeService;
    FakeQueueNodeService queueNodeService;
    FakeApprovalService approvalService;
    FakeJobQueueService jobQueueService;
    Workflow subflowWorkflow;
    WorkflowVersion subflowVersion;
    WorkflowGraphEngine engine;

    @BeforeEach
    void setUp() {
        scriptRunner = new FakeWorkflowExecutionService();
        httpClient = new FakeHttpServiceClient();
        authService = new FakeRoleAuthorizationService();
        eventNodeService = new FakeEventNodeService();
        queueNodeService = new FakeQueueNodeService();
        approvalService = new FakeApprovalService();
        jobQueueService = new FakeJobQueueService();

        WorkflowRepository workflowRepository = proxy(WorkflowRepository.class, (method, args) -> {
            if ("findById".equals(method)) {
                return Optional.ofNullable(subflowWorkflow);
            }
            if ("findAllByName".equals(method)) {
                return subflowWorkflow == null ? java.util.List.of() : java.util.List.of(subflowWorkflow);
            }
            return null;
        });
        WorkflowVersionRepository versionRepository = proxy(WorkflowVersionRepository.class, (method, args) -> {
            if ("findByWorkflowIdAndVersion".equals(method)) {
                return Optional.ofNullable(subflowVersion);
            }
            return null;
        });

        engine = new WorkflowGraphEngine(
                scriptRunner,
                new SandboxedScriptExecutionService(),
                new ExpressionNodeService(),
                new DecisionTableNodeService(),
                new AggregatorNodeService(),
                new FunctionNodeService(),
                new JoinNodeService(),
                new ValidationNodeService(),
                new TransformNodeService(),
                new FakeKeyValueNodeService(),
                new FakeDataQueryNodeService(),
                auditService(),
                authService,
                httpClient,
                eventNodeService,
                queueNodeService,
                approvalService,
                jobQueueService,
                workflowRepository,
                versionRepository,
                new ObjectMapper()
        );
    }

    /** Audit service without a database; the chain passes entries through unchanged. */
    static AuditTrailService auditService() {
        var repository = proxy(AuditLogEntryRepository.class,
                (method, args) -> switch (method) {
                    case "findTopByEntryHashIsNotNullOrderByIdDesc" -> Optional.empty();
                    case "findAllByOrderByIdAsc" -> List.of();
                    default -> args != null && args.length > 0 ? args[0] : null;
                });
        var chain = new AuditHashChain(repository) {
            @Override
            public AuditLogEntry append(AuditLogEntry entry) {
                return entry;
            }
        };
        return new AuditTrailService(repository, chain);
    }

    @SuppressWarnings("unchecked")
    static <T> T proxy(Class<T> type, BiFunction<String, Object[], Object> handler) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[]{type},
                (p, method, args) -> handler.apply(method.getName(), args));
    }

    @SuppressWarnings("unchecked")
    static boolean pathContains(Map<String, Object> result, String text) {
        List<Map<String, Object>> path = (List<Map<String, Object>>) result.get("executionPath");
        return path != null && path.stream().anyMatch(p -> String.valueOf(p.get("message")).contains(text));
    }

    static Map<String, Object> node(String id, String type, Map<String, Object> data) {
        Map<String, Object> node = new HashMap<>();
        node.put("id", id);
        node.put("type", type);
        node.put("data", data != null ? data : new HashMap<>());
        return node;
    }

    static Map<String, Object> nodeWithConfig(String id, String type, Map<String, Object> configuration) {
        Map<String, Object> data = new HashMap<>();
        data.put("configuration", configuration);
        return node(id, type, data);
    }

    static Map<String, Object> edge(String source, String target, String handle) {
        Map<String, Object> edge = new HashMap<>();
        edge.put("id", source + "-" + target);
        edge.put("source", source);
        edge.put("target", target);
        if (handle != null) {
            edge.put("sourceHandle", handle);
        }
        return edge;
    }

    static Map<String, Object> defaultContext() {
        Map<String, Object> context = new HashMap<>();
        context.put("workflowId", 1L);
        context.put("workflowVersion", 1);
        context.put("tenantId", "default");
        context.put("username", "tester");
        context.put("userRoles", List.of("USER"));
        return context;
    }

    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> path(Map<String, Object> result) {
        return (List<Map<String, Object>>) result.get("executionPath");
    }

    static boolean nodeExecuted(Map<String, Object> result, String nodeId) {
        return path(result).stream().anyMatch(step ->
                nodeId.equals(step.get("nodeId")) && "success".equals(step.get("status")));
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> output(Map<String, Object> result) {
        return (Map<String, Object>) result.get("output");
    }
}
