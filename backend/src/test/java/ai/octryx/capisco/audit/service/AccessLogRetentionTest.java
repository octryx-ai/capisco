package ai.octryx.capisco.audit.service;

import ai.octryx.capisco.audit.repository.AccessLogEntryRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.lang.reflect.Proxy;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The access log retention period applies, and without a period it touches nothing. */
class AccessLogRetentionTest {

    @Test
    @DisplayName("Without a retention period nothing is deleted - 0 means unlimited, not everything")
    void withoutARetentionNothingIsDeleted() throws Exception {
        List<LocalDateTime> calls = new ArrayList<>();

        retention(0, calls).purge();

        assertTrue(calls.isEmpty(), "the store should not have been called: " + calls);
    }

    @Test
    @DisplayName("A negative setting counts like none")
    void aNegativeValueCountsAsNone() throws Exception {
        List<LocalDateTime> calls = new ArrayList<>();

        retention(-30, calls).purge();

        assertTrue(calls.isEmpty(), calls.toString());
    }

    @Test
    @DisplayName("With a retention period exactly the boundary is passed on, not one day more")
    void theCutoffIsTheConfiguredRetention() throws Exception {
        List<LocalDateTime> calls = new ArrayList<>();
        LocalDateTime before = LocalDateTime.now().minusDays(90);

        retention(90, calls).purge();

        assertEquals(1, calls.size(), calls.toString());
        LocalDateTime limit = calls.get(0);
        // One day of slack in both directions, so that the test does not hang
        // off the clock - but tight enough that mixing days up with hours or
        // weeks shows up.
        assertTrue(limit.isAfter(before.minusDays(1)) && limit.isBefore(before.plusDays(1)),
                "the boundary " + limit + " does not match 90 days (expected around " + before + ")");
    }

    // ---------------------------------------------------------------- Helpers

    private AccessLogRetention retention(int days, List<LocalDateTime> calls)
            throws Exception {
        AccessLogRetention a = new AccessLogRetention(store(calls));
        // In operation the period comes from the configuration; here by
        // reflection, so that production code is not rebuilt for it.
        Field field = AccessLogRetention.class.getDeclaredField("retentionDays");
        field.setAccessible(true);
        field.setInt(a, days);
        return a;
    }

    private AccessLogEntryRepository store(List<LocalDateTime> calls) {
        return (AccessLogEntryRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{AccessLogEntryRepository.class},
                (p, m, a) -> {
                    if ("deleteOlderThan".equals(m.getName())) {
                        calls.add((LocalDateTime) a[0]);
                        return 7;
                    }
                    return standard(m.getReturnType());
                });
    }

    private static Object standard(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == int.class) return 0;
        if (type == long.class) return 0L;
        return null;
    }
}
