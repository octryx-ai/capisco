package ai.octryx.capisco.assistant;

import ai.octryx.capisco.datamanagement.dataset.repository.*;
import ai.octryx.capisco.datamanagement.dataset.service.*;
import ai.octryx.capisco.querymonitor.service.*;
import ai.octryx.capisco.tenant.*;
import java.lang.reflect.Proxy;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

/** Shared setup of the AssistantSelectedDataTest and AssistantCompositeKeyTest tests. */
abstract class AssistantSelectedDataFixture {
    @SuppressWarnings("unchecked")
    static <T> T repository(
            Class<T> type, java.util.function.BiFunction<String, Object[], Object> behavior) {
        return (T)
                Proxy.newProxyInstance(
                        type.getClassLoader(),
                        new Class[] {type},
                        (p, m, a) -> behavior.apply(m.getName(), a));
    }
}
