package ai.octryx.capisco.connector.fixture;

import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.moduleapi.connector.ColumnType;
import ai.octryx.capisco.moduleapi.connector.Connector;
import ai.octryx.capisco.moduleapi.connector.ConnectorCall;
import ai.octryx.capisco.moduleapi.connector.ConnectorColumn;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.moduleapi.connector.ConnectorHost;
import ai.octryx.capisco.moduleapi.connector.ConnectorOperation;
import ai.octryx.capisco.moduleapi.connector.ConnectorParam;
import ai.octryx.capisco.moduleapi.connector.ConnectorProvider;
import ai.octryx.capisco.moduleapi.connector.ConnectorRows;
import ai.octryx.capisco.moduleapi.connector.ConnectorTarget;
import ai.octryx.capisco.moduleapi.connector.OperationKind;
import ai.octryx.capisco.moduleapi.ModuleTenantKeyKind;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Test-only module connector: type {@code echo}, one fixed READ operation {@code ping} that calls the target's
 * {@code /ping} through the host's HTTP access and answers one row - with what the host told it (prefix setting,
 * whether the call was the host's own, the caller's tenant keys).
 */
public class FakeConnectorProvider implements ConnectorProvider {

    @Override
    public List<Connector> connectors(ConnectorHost host) {
        String prefix = host.setting("echo.prefix").orElse("none");
        return List.of(new Echo(host, prefix));
    }

    static final class Echo implements Connector {
        private final ConnectorHost host;
        private final String prefix;

        Echo(ConnectorHost host, String prefix) {
            this.host = host;
            this.prefix = prefix;
        }

        @Override public String id() { return "echo"; }
        @Override public String label() { return "connector.echo.label"; }
        @Override public Set<AuthMode> authModes() { return Set.of(AuthMode.NONE, AuthMode.BEARER); }

        @Override
        public List<FixedOperation> fixedOperations() {
            return List.of(new FixedOperation("ping", OperationKind.READ, "Ping"));
        }

        @Override
        public List<ConnectorOperation> operations(ConnectorTarget target) {
            for (Map<String, Object> declared : target.operations()) {
                if (!"ping".equals(declared.get("id"))) throw ConnectorException.misconfigured("Unknown operation " + declared.get("id"));
            }
            return List.of(new Ping());
        }

        private final class Ping implements ConnectorOperation {
            @Override public String id() { return "ping"; }
            @Override public OperationKind kind() { return OperationKind.READ; }
            @Override public String label() { return "Ping"; }
            @Override public String description() { return "Answers what the host passed"; }
            @Override public List<ConnectorParam> params() { return List.of(new ConnectorParam("word", false, "Word", null, 20)); }
            @Override public Set<String> pinnedParams() { return Set.of("word"); }

            @Override
            public List<ConnectorColumn> columns() {
                return List.of(new ConnectorColumn("answer", ColumnType.string, "Answer"),
                        new ConnectorColumn("prefix", ColumnType.string, "Prefix"),
                        new ConnectorColumn("host", ColumnType.bool, "Host call"),
                        new ConnectorColumn("tenants", ColumnType.string, "Tenants"));
            }

            @Override
            public ConnectorRows read(ConnectorCall call) {
                var response = call.target().send("GET", "/ping?word=" + call.params().getOrDefault("word", ""), null);
                String tenants = call.host() ? "*" : host.tenantScope().visibleTenantKeys(ModuleTenantKeyKind.PLATFORM_ID)
                        .map(keys -> String.join(",", new ArrayList<>(keys))).orElse("*");
                return new ConnectorRows(List.of(Map.of("answer", response.text(), "prefix", prefix, "host", call.host(),
                        "tenants", tenants)), false, "ping " + call.target().targetRef());
            }
        }
    }
}
