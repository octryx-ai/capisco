package ai.octryx.capisco.connector;

import ai.octryx.capisco.datamanagement.serviceconnection.ServiceConnection;
import ai.octryx.capisco.datamanagement.serviceconnection.ServiceConnectionRepository;
import ai.octryx.capisco.environment.EnvironmentVariable;
import ai.octryx.capisco.environment.EnvironmentVariableRepository;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** A connector reads its service connection with ${NAME} resolved, as the HTTP node does. */
class ConnectorServiceConnectionVariablesTest {

    @SuppressWarnings("unchecked")
    private static <T> T fake(Class<T> type, java.util.function.Function<String, Object> answer) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[]{type}, (p, m, a) -> answer.apply(m.getName()));
    }

    @Test
    @DisplayName("Address, login and secret of an imported connection resolve their variables")
    void variablesAreResolved() {
        ServiceConnection crm = new ServiceConnection();
        crm.setName("crm");
        crm.setBaseUrl("https://${CRM_HOST}/api");
        crm.setUsername("${CRM_USER}");
        crm.setSecret("${CRM_TOKEN}");
        crm.setActive(true);
        ServiceConnectionRepository connections = fake(ServiceConnectionRepository.class,
                method -> method.equals("findByName") ? Optional.of(crm) : null);
        EnvironmentVariableRepository variables = fake(EnvironmentVariableRepository.class,
                method -> method.equals("findAll") ? List.of(variable("CRM_HOST", "crm.example.org"),
                        variable("CRM_USER", "reader"), variable("CRM_TOKEN", "t-123")) : null);
        PlatformServiceConnections platform = new PlatformServiceConnections(connections, null);
        platform.setVariables(new EnvironmentVariableService(variables));

        var found = platform.find("crm").orElseThrow();

        assertEquals("https://crm.example.org/api", found.baseUrl());
        assertEquals("reader", found.username());
        assertEquals("t-123", found.secret().get());
    }

    private static EnvironmentVariable variable(String name, String value) {
        EnvironmentVariable v = new EnvironmentVariable();
        v.setName(name);
        v.setValue(value);
        return v;
    }
}
