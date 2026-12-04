package ai.octryx.capisco.connector;

import ai.octryx.capisco.connector.ConnectorContract.TargetConfig;
import ai.octryx.capisco.connector.rest.RestConnector;
import ai.octryx.capisco.i18n.LabelTexts;
import ai.octryx.capisco.moduleapi.ModuleTenantKeyKind;
import ai.octryx.capisco.moduleapi.ModuleTenantScope;
import ai.octryx.capisco.moduleapi.TenantDirectory;
import ai.octryx.capisco.moduleapi.connector.ConnectorHost;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.mock.env.MockEnvironment;

import java.net.InetSocketAddress;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The connector SPI of the module API: connector types a module jar contributes through
 * {@code META-INF/services/...ConnectorProvider} are discovered, registered next to the core's own and reachable
 * through every surface - and a broken or clashing module is left out without stopping the host. The fixtures live
 * in a folder only this test's class loader sees.
 */
class ModuleConnectorsTest {

    HttpServer server;
    String base;
    Optional<Set<String>> visible = Optional.of(Set.of("t-1002"));

    @BeforeEach
    void setUp() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/ping", ex -> {
            byte[] body = ("pong " + ex.getRequestURI().getRawQuery()).getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "text/plain");
            ex.sendResponseHeaders(200, body.length);
            ex.getResponseBody().write(body);
            ex.close();
        });
        server.start();
        base = "http://127.0.0.1:" + server.getAddress().getPort();
    }

    @AfterEach
    void tearDown() {
        server.stop(0);
        LocaleContextHolder.resetLocaleContext();
    }

    ModuleTenantScope scope() {
        return new ModuleTenantScope() {
            @Override public Optional<Set<String>> visibleTenantKeys(ModuleTenantKeyKind kind) { return visible; }
            @Override public boolean unrestricted() { return visible.isEmpty(); }
        };
    }

    ConnectorHost host(MockEnvironment env) {
        TenantDirectory tenants = List::of;
        return ModuleConnectors.host(scope(), tenants, env);
    }

    ModuleConnectors discover(MockEnvironment env) {
        URL fixture = getClass().getClassLoader().getResource("connector-module-fixture/");
        assertNotNull(fixture, "fixture folder on the test class path");
        var loader = new URLClassLoader(new URL[]{fixture}, getClass().getClassLoader());
        return new ModuleConnectors(host(env), loader);
    }

    ConnectorRegistry registry(ModuleConnectors modules, String... targetConnectors) {
        var targets = new ArrayList<TargetConfig>();
        for (String c : targetConnectors) {
            targets.add(new TargetConfig("probe", c, "Probe", "TEST", base, null, List.of("USER"), List.of(),
                    List.of(Map.of("id", "ping"))));
        }
        return new ConnectorRegistry(ConnectorRegistry.withModules(List.of(new RestConnector()), modules), targets, List.of(), true,
                new ConnectorHttp(Duration.ofSeconds(1), Duration.ofSeconds(2), 1 << 16), (a, id, d) -> { });
    }

    @Test
    @DisplayName("A module's provider is found through ServiceLoader and its connector type is registered")
    void discoveredAndRegistered() {
        var modules = discover(new MockEnvironment().withProperty("app.connectors.echo.prefix", "from-settings"));
        assertEquals(List.of("echo", "rest", "shifty", "steady"), modules.connectors().stream().map(c -> c.id()).toList(),
                "the broken provider, the unloadable class, the invalid id and the id that throws are left out;"
                + " the clashing id is dropped by the registry");
        var registry = registry(modules, "echo");
        assertEquals(Set.of("echo", "rest", "shifty", "steady"), registry.connectorIds(),
                "the core's REST stays, the clash does not; an id that changes is held to its first answer");
        var type = registry.catalogue().connectors().stream().filter(c -> c.id().equals("echo")).findFirst().orElseThrow();
        assertEquals(List.of("ping"), type.fixedOperations().stream().map(f -> f.id()).toList());
        assertNull(registry.catalogue().targets().getFirst().problem());
    }

    @Test
    @DisplayName("Its operations reach every surface - provider, user read, host read - through the host's HTTP access")
    void operationsOnEverySurface() {
        var registry = registry(discover(new MockEnvironment().withProperty("app.connectors.echo.prefix", "p1")), "echo");
        var provider = registry.provider("connector.probe.ping").orElseThrow();
        assertEquals(Set.of("word"), provider.pinnedParams());
        assertEquals(List.of("answer", "prefix", "host", "tenants"), provider.columns().stream().map(c -> c.name()).toList());
        var row = registry.readTrusted("connector.probe.ping", Map.of("word", "hi"), 10).rows().getFirst();
        assertEquals("pong word=hi", row.get("answer"));
        assertEquals("p1", row.get("prefix"), "settings below app.connectors.<type>.");
        assertEquals(false, row.get("host"));
        assertEquals("t-1002", row.get("tenants"), "the caller's tenant scope reaches the module");
        var asHost = registry.readAsHost("probe", "ping", Map.of(), 10).rows().getFirst();
        assertEquals(true, asHost.get("host"), "a scheduled host read is marked as such");
        assertEquals("*", asHost.get("tenants"));
    }

    @Test
    @DisplayName("A target of a module type that is not installed is listed with its problem, nothing else breaks")
    void missingModuleIsAProblemNotACrash() {
        var registry = registry(ModuleConnectors.of(List.of()), "echo");
        assertTrue(registry.providers().isEmpty());
        assertNotNull(registry.catalogue().targets().getFirst().problem());
    }

    @Test
    @DisplayName("Settings are read only below app.connectors.; a list setting takes YAML lists and comma values")
    void settings() {
        var env = new MockEnvironment()
                .withProperty("app.connectors.echo.prefix", "x")
                .withProperty("app.connectors.echo.names", "a, b")
                .withProperty("app.connectors.echo.list[0]", "one")
                .withProperty("app.connectors.echo.list[1]", "two")
                .withProperty("app.connectors.echo.none", "")
                .withProperty("app.secret", "never");
        var host = host(env);
        assertEquals(Optional.of("x"), host.setting("echo.prefix"));
        assertEquals(Optional.empty(), host.setting("echo.missing"));
        assertEquals(Optional.empty(), host.setting("..app.secret"), "no way out of the prefix");
        assertEquals(Optional.empty(), host.setting("echo.none"));
        assertEquals(Optional.of(List.of("a", "b")), host.settingList("echo.names"));
        assertEquals(Optional.of(List.of("one", "two")), host.settingList("echo.list"));
        assertEquals(Optional.of(List.of()), host.settingList("echo.none"));
        assertEquals(Optional.empty(), host.settingList("echo.missing"));
    }

    @Test
    @DisplayName("Module labels are English text or i18n keys, shown in the reader's language from the translation store")
    void labelsResolveThroughTheTranslationStore() {
        var store = Map.of("fr\u0000connector.echo.label", "Écho", "en\u0000connector.echo.label", "Echo");
        var registry = registry(discover(new MockEnvironment()), "echo");
        registry.setLabelTexts(new LabelTexts((lang, key) -> Optional.ofNullable(store.get(lang + "\u0000" + key))));
        LocaleContextHolder.setLocale(Locale.FRENCH);
        assertEquals("Écho", label(registry), "a language an operator added");
        LocaleContextHolder.setLocale(Locale.ITALIAN);
        assertEquals("Echo", label(registry), "falls back to English");
        registry.setLabelTexts(LabelTexts.AS_WRITTEN);
        assertEquals("connector.echo.label", label(registry), "no store: the key as written");
    }

    private static String label(ConnectorRegistry registry) {
        return registry.catalogue().connectors().stream().filter(c -> c.id().equals("echo")).findFirst().orElseThrow().label();
    }
}
