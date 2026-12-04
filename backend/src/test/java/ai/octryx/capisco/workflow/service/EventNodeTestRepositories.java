package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.notification.Notification;
import ai.octryx.capisco.notification.NotificationRepository;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.workflow.model.WorkflowEvent;
import ai.octryx.capisco.workflow.repository.WorkflowEventRepository;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/** In-memory repository proxies for the event node tests. */
final class EventNodeTestRepositories {

    private EventNodeTestRepositories() {
    }

    static WorkflowEventRepository events(List<WorkflowEvent> events) {
        return (WorkflowEventRepository) Proxy.newProxyInstance(EventNodeTestRepositories.class.getClassLoader(),
                new Class<?>[]{WorkflowEventRepository.class}, (proxy, method, args) -> {
                    if ("save".equals(method.getName())) {
                        events.add((WorkflowEvent) args[0]);
                        return args[0];
                    }
                    return fallback(method.getReturnType());
                });
    }

    static NotificationRepository notifications(List<Notification> written) {
        return (NotificationRepository) Proxy.newProxyInstance(EventNodeTestRepositories.class.getClassLoader(),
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

    static UserRepository users(List<User> users) {
        return (UserRepository) Proxy.newProxyInstance(EventNodeTestRepositories.class.getClassLoader(),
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
                                        .filter(u -> ids.contains(u.getAssignedTenantId())).toList();
                            }
                            default -> fallback(method.getReturnType());
                        });
    }

    static TenantRepository tenants(List<Tenant> tree) {
        return (TenantRepository) Proxy.newProxyInstance(EventNodeTestRepositories.class.getClassLoader(),
                new Class<?>[]{TenantRepository.class}, (proxy, method, args) ->
                        switch (method.getName()) {
                            case "findAll" -> List.copyOf(tree);
                            case "findAllById" -> {
                                @SuppressWarnings("unchecked")
                                Collection<Long> ids = (Collection<Long>) args[0];
                                yield tree.stream().filter(t -> ids.contains(t.getId())).toList();
                            }
                            default -> fallback(method.getReturnType());
                        });
    }

    private static Object fallback(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }
}
