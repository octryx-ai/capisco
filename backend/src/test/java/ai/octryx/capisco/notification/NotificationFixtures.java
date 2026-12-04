package ai.octryx.capisco.notification;

import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantRepository;

import java.lang.reflect.Proxy;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/** Invented tenant tree and repository proxies shared by the notification tests. */
final class NotificationFixtures {

    static final long ROOT = 1L;
    static final long NORTHWIND = 10L;
    static final long RETAIL = 11L;
    static final long EASTWIND = 20L;

    private NotificationFixtures() {
    }

    /** "Northwind" with "Retail" below it, "Eastwind" beside it. */
    static List<Tenant> tree() {
        return List.of(
                tenant(ROOT, "Group", null),
                tenant(NORTHWIND, "Northwind", ROOT),
                tenant(RETAIL, "Northwind Retail", NORTHWIND),
                tenant(EASTWIND, "Eastwind", ROOT));
    }

    static Tenant tenant(long id, String name, Long parent) {
        Tenant tenant = new Tenant(name, parent);
        tenant.setId(id);
        return tenant;
    }

    static TenantRepository tenantRepo(List<Tenant> tree) {
        return (TenantRepository) Proxy.newProxyInstance(NotificationFixtures.class.getClassLoader(),
                new Class<?>[]{TenantRepository.class}, (proxy, method, args) ->
                        switch (method.getName()) {
                            case "findAll" -> List.copyOf(tree);
                            case "findById" -> tree.stream()
                                    .filter(t -> t.getId().equals(args[0])).findFirst();
                            case "findAllById" -> {
                                Collection<?> ids = (Collection<?>) args[0];
                                yield tree.stream().filter(t -> ids.contains(t.getId())).toList();
                            }
                            default -> fallback(method.getReturnType());
                        });
    }

    static Object fallback(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }
}
