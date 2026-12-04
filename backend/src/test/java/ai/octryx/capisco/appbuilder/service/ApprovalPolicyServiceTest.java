package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.appbuilder.model.ApprovalPolicy;
import ai.octryx.capisco.appbuilder.model.ApprovalPolicy.TargetType;
import ai.octryx.capisco.appbuilder.repository.ApprovalPolicyRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The heart of the endpoint-side four-eyes policy: a direct call is blocked,
 * an approved execution (ApprovalExecutionContext) passes.
 */
class ApprovalPolicyServiceTest {

    @AfterEach
    void closeContext() {
        ApprovalExecutionContext.close();
    }

    @Test
    @DisplayName("Active policy: a direct call gets 403, with an approval context it is allowed")
    void contextOpensGate() {
        ApprovalPolicyService svc = service(policy(TargetType.DATASET_WRITE, 5L, true));

        assertThrows(AccessDeniedException.class,
                () -> svc.enforce(TargetType.DATASET_WRITE, 5L, "local_demo_cases"));

        ApprovalExecutionContext.open(42L);
        assertDoesNotThrow(() -> svc.enforce(TargetType.DATASET_WRITE, 5L, "local_demo_cases"));
        assertEquals(42L, ApprovalExecutionContext.activeApprovalId());

        ApprovalExecutionContext.close();
        assertThrows(AccessDeniedException.class,
                () -> svc.enforce(TargetType.DATASET_WRITE, 5L, "local_demo_cases"),
                "after close() the gate has to be shut again");
    }

    @Test
    @DisplayName("A target without a policy and a different target type stay free")
    void unaffectedTargets() {
        ApprovalPolicyService svc = service(policy(TargetType.DATASET_WRITE, 5L, true));
        assertDoesNotThrow(() -> svc.enforce(TargetType.DATASET_WRITE, 6L, "anderes"));
        assertDoesNotThrow(() -> svc.enforce(TargetType.KV_WRITE, 5L, "kv"));
        assertFalse(svc.requiresApproval(TargetType.KV_WRITE, 5L));
    }

    // ------------------------------------------------------------------ Setup

    private ApprovalPolicy policy(TargetType type, Long targetId, boolean enabled) {
        ApprovalPolicy p = new ApprovalPolicy();
        p.setTargetType(type);
        p.setTargetId(targetId);
        p.setEnabled(enabled);
        return p;
    }

    private ApprovalPolicyService service(ApprovalPolicy... policies) {
        List<ApprovalPolicy> list = List.of(policies);
        ApprovalPolicyRepository repo = (ApprovalPolicyRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{ApprovalPolicyRepository.class},
                (proxy, method, args) -> {
                    if ("findByTargetType".equals(method.getName())) {
                        TargetType t = (TargetType) args[0];
                        return list.stream().filter(p -> p.getTargetType() == t).toList();
                    }
                    Class<?> rt = method.getReturnType();
                    if (rt == Optional.class) return Optional.empty();
                    if (Collection.class.isAssignableFrom(rt)) return List.of();
                    if (rt == boolean.class) return false;
                    return null;
                });
        return new ApprovalPolicyService(repo);
    }
}
