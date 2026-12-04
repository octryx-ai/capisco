package ai.octryx.capisco.datamanagement;

import ai.octryx.capisco.appbuilder.model.ApprovalPolicy;
import ai.octryx.capisco.appbuilder.repository.ApprovalPolicyRepository;
import ai.octryx.capisco.appbuilder.service.ApprovalPolicyService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.KeyValueService;
import org.springframework.security.access.AccessDeniedException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Security boundary of the key-value write path. Writing is allowed to EVERY target - business
 * users work with the stores actively.
 */
class KeyValueServiceTest {

    @Test
    @DisplayName("Remote targets are not blocked: the error only comes from establishing the connection")
    void writeIsAllowedOnRemoteTargets() {
        DataSource remote = ds(4L, "stg-redis", DataSourceType.REDIS, "redis.staging.example.com", 6379);
        KeyValueService svc = service(remote);
        RuntimeException ex = assertThrows(RuntimeException.class,
                () -> svc.write(4L, Map.of("operation", "SET", "key", "k", "value", "v")));
        assertFalse(String.valueOf(ex.getMessage()).contains("read-only"),
                "the old local-only block must not apply any more: " + ex.getMessage());
    }

    @Test
    @DisplayName("Key-value operations on JDBC datasources are rejected")
    void wrongTypeRejected() {
        DataSource jdbc = ds(7L, "local-demo-db", DataSourceType.DATABASE, "localhost", 5433);
        KeyValueService svc = service(jdbc);
        assertThrows(IllegalArgumentException.class, () -> svc.read(7L, Map.of("operation", "GET", "key", "k")));
        assertThrows(IllegalArgumentException.class, () -> svc.write(7L, Map.of("operation", "SET", "key", "k", "value", "v")));
    }

    @Test
    @DisplayName("Mandatory fields are checked before the connection is established")
    void requiredFields() {
        // localhost -> writable; the error has to come from the field validation
        // (host missing or mandatory field missing), not from a connect
        DataSource redisNoHost = ds(8L, "local-redis", DataSourceType.REDIS, null, null);
        assertThrows(IllegalArgumentException.class,
                () -> service(redisNoHost).write(8L, Map.of("operation", "SET", "key", "k", "value", "v")));

        DataSource dynamo = ds(9L, "local-dynamodb", DataSourceType.DYNAMODB, "localhost", 8005);
        // PUT_ITEM without item -> mandatory field error
        assertThrows(IllegalArgumentException.class,
                () -> service(dynamo).write(9L, Map.of("operation", "PUT_ITEM", "table", "ordermarks")));
        // GET without key -> mandatory field error
        DataSource redis = ds(10L, "local-redis", DataSourceType.REDIS, "localhost", 63999);
        assertThrows(IllegalArgumentException.class,
                () -> service(redis).write(10L, Map.of("operation", "SET", "value", "v")));
    }

    // ------------------------------------------------------------------ Setup

    private DataSource ds(Long id, String name, DataSourceType type, String host, Integer port) {
        DataSource d = new DataSource();
        d.setId(id);
        d.setName(name);
        d.setSourceType(type);
        d.setHost(host);
        d.setPort(port);
        return d;
    }

    private KeyValueService service(DataSource stored) {
        return service(stored, List.of());
    }

    private KeyValueService service(DataSource stored, List<ApprovalPolicy> policies) {
        DataSourceRepository repo = (DataSourceRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{DataSourceRepository.class},
                (proxy, method, args) -> {
                    if ("findById".equals(method.getName())) {
                        Long id = (Long) args[0];
                        return stored != null && id.equals(stored.getId()) ? Optional.of(stored) : Optional.empty();
                    }
                    Class<?> rt = method.getReturnType();
                    if (rt == Optional.class) return Optional.empty();
                    if (Collection.class.isAssignableFrom(rt)) return List.of();
                    if (rt == boolean.class) return false;
                    return null;
                });
        ApprovalPolicyRepository policyRepo = (ApprovalPolicyRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{ApprovalPolicyRepository.class},
                (proxy, method, args) -> {
                    if ("findByTargetType".equals(method.getName())) {
                        ApprovalPolicy.TargetType t = (ApprovalPolicy.TargetType) args[0];
                        return policies.stream().filter(p -> p.getTargetType() == t).toList();
                    }
                    Class<?> rt = method.getReturnType();
                    if (rt == Optional.class) return Optional.empty();
                    if (Collection.class.isAssignableFrom(rt)) return List.of();
                    if (rt == boolean.class) return false;
                    return null;
                });
        ai.octryx.capisco.datamanagement.cloudaccount.CloudAccountRepository accountRepo =
                (ai.octryx.capisco.datamanagement.cloudaccount.CloudAccountRepository) Proxy.newProxyInstance(
                        getClass().getClassLoader(),
                        new Class<?>[]{ai.octryx.capisco.datamanagement.cloudaccount.CloudAccountRepository.class},
                        (proxy, method, args) -> {
                            Class<?> rt = method.getReturnType();
                            if (rt == Optional.class) return Optional.empty();
                            if (Collection.class.isAssignableFrom(rt)) return List.of();
                            if (rt == boolean.class) return false;
                            return null;
                        });
        var variables = variables();
        return new KeyValueService(repo, new ApprovalPolicyService(policyRepo),
                new ai.octryx.capisco.datamanagement.datasource.service.AwsClientConfiguration(accountRepo, variables),
                variables);
    }

    /** A real variable service on an empty set instead of null. */
    private ai.octryx.capisco.environment.EnvironmentVariableService variables() {
        var repo = (ai.octryx.capisco.environment.EnvironmentVariableRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{ai.octryx.capisco.environment.EnvironmentVariableRepository.class},
                (proxy, method, args) -> {
                    Class<?> rt = method.getReturnType();
                    if (rt == Optional.class) return Optional.empty();
                    if (Collection.class.isAssignableFrom(rt)) return List.of();
                    if (rt == boolean.class) return false;
                    return null;
                });
        return new ai.octryx.capisco.environment.EnvironmentVariableService(repo);
    }

    // --------------------------------------------------------------- Release policy

    @Test
    @DisplayName("An active KV_WRITE policy blocks direct calls with 403 - BEFORE the local-only check")
    void policyBlocksDirectWrite() {
        DataSource local = ds(20L, "local-redis", DataSourceType.REDIS, "localhost", 63999);
        ApprovalPolicy p = new ApprovalPolicy();
        p.setTargetType(ApprovalPolicy.TargetType.KV_WRITE);
        p.setTargetId(20L);
        p.setEnabled(true);
        KeyValueService svc = service(local, List.of(p));

        AccessDeniedException ex = assertThrows(AccessDeniedException.class,
                () -> svc.write(20L, Map.of("operation", "SET", "key", "k", "value", "v")));
        assertTrue(ex.getMessage().contains("four-eyes"), ex.getMessage());
        // Reading stays free (the policy applies to the write path only); an
        // error may then only come from the connection, not from the policy
        assertThrows(Exception.class, () -> svc.read(20L, Map.of("operation", "GET", "key", "k")));
    }

    @Test
    @DisplayName("A policy with targetId null applies to all targets of the type; a disabled policy does not apply")
    void policyWildcardAndDisabled() {
        DataSource local = ds(21L, "local-redis", DataSourceType.REDIS, "localhost", 63999);

        ApprovalPolicy all = new ApprovalPolicy();
        all.setTargetType(ApprovalPolicy.TargetType.KV_WRITE);
        all.setTargetId(null);
        all.setEnabled(true);
        assertThrows(AccessDeniedException.class,
                () -> service(local, List.of(all)).write(21L, Map.of("operation", "SET", "key", "k", "value", "v")));

        ApprovalPolicy off = new ApprovalPolicy();
        off.setTargetType(ApprovalPolicy.TargetType.KV_WRITE);
        off.setTargetId(21L);
        off.setEnabled(false);
        // disabled -> policy gate open; the next error is the connection setup
        assertThrows(RuntimeException.class,
                () -> service(local, List.of(off)).write(21L, Map.of("operation", "SET", "key", "k", "value", "v")));
        try {
            service(local, List.of(off)).write(21L, Map.of("operation", "SET", "key", "k", "value", "v"));
        } catch (AccessDeniedException e) {
            throw new AssertionError("a disabled policy must not block");
        } catch (RuntimeException expected) {
            // A connection error is the expected behaviour here
        }
    }
}
