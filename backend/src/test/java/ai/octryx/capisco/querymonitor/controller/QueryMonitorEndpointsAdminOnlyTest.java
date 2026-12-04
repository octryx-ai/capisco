package ai.octryx.capisco.querymonitor.controller;

import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;

import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Every query monitor and trace endpoint is ADMIN-only: they expose other tenants' SQL and values. */
class QueryMonitorEndpointsAdminOnlyTest {

    @Test
    void everyEndpointIsAdminOnly() {
        List<String> open = new ArrayList<>();
        for (Class<?> type : List.of(QueryMonitorController.class, QueryTraceController.class)) {
            for (Method m : type.getDeclaredMethods()) {
                if (!Modifier.isPublic(m.getModifiers()) || !isEndpoint(m)) continue;
                PreAuthorize rule = m.getAnnotation(PreAuthorize.class);
                if (rule == null || !rule.value().replace(" ", "").equals("hasRole('ADMIN')")) {
                    open.add(type.getSimpleName() + "." + m.getName());
                }
            }
        }
        assertEquals(List.of(), open);
    }

    private static boolean isEndpoint(Method m) {
        for (var a : m.getAnnotations()) {
            if (a.annotationType().getSimpleName().endsWith("Mapping")) return true;
        }
        return false;
    }
}
