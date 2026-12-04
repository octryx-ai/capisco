package ai.octryx.capisco.connector;

import ai.octryx.capisco.appbuilder.provider.PageDataProvider;
import ai.octryx.capisco.appbuilder.provider.PageProviderException;
import ai.octryx.capisco.connector.ConnectorContract.*;
import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.connector.rest.RestConnector;
import ai.octryx.capisco.workflow.service.ConnectorNodeService;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import static ai.octryx.capisco.connector.ConnectorFrameworkFixture.as;
import static org.junit.jupiter.api.Assertions.*;

/**
 * Connectors registered in the platform: stored registrations on top of service connections,
 * the installation policy, reload without restart, rights, workflow use, staging round trip -
 * against H2 (PostgreSQL mode) and a real HTTP stand-in.
 */
class ConnectorPlatformTest extends ConnectorPlatformFixture {
    /** The HTTP layer of Spring Boot 4 reads bodies with Jackson 3 - the save request must bind there (otherwise a 500). */
    @org.junit.jupiter.api.Test
    void saveRequestBindsWithTheJackson3UsedByTheHttpLayer() {
        var mapper = tools.jackson.databind.json.JsonMapper.builder().build();
        var r =
                mapper.readValue(
                        "{\"connector\":\"rest\",\"serviceConnection\":\"x\",\"operations\":[{\"id\":\"a\",\"kind\":\"READ\"}],\"expectedRevision\":0}",
                        DefinitionRequest.class);
        org.junit.jupiter.api.Assertions.assertEquals("a", r.operations().getFirst().get("id"));
        var json =
                mapper.writeValueAsString(
                        new ConnectorContract.Definition(
                                "t",
                                "u",
                                "rest",
                                "T",
                                "x",
                                r.operations(),
                                java.util.List.of(),
                                java.util.List.of(),
                                true,
                                1,
                                "admin",
                                null));
        org.junit.jupiter.api.Assertions.assertTrue(
                json.contains("\"operations\":[{\"id\":\"a\",\"kind\":\"READ\"}]"), json);
    }

    @Test
    void registeredConnectorIsUsableAtOnceWithTheServiceConnectionsLogin() {
        var r = registry(ConnectorPolicy.open(true));
        var admin = admin(r);
        assertTrue(r.providers().isEmpty());
        var saved =
                admin.save("tickets", request("tickets-api", List.of("USER"), 0, TICKETS), "admin");
        assertEquals(1, saved.revision());
        assertEquals(
                List.of("connector.tickets.tickets"),
                r.providers().stream().map(PageDataProvider::id).toList(),
                "no restart needed");
        as("user", "USER");
        var rows = r.provider("connector.tickets.tickets").orElseThrow().read(Map.of(), 10);
        assertEquals(List.of("T-1", "T-2"), rows.rows().stream().map(x -> x.get("key")).toList());
        assertEquals("Bearer s3cr3t-token-1|null", auth.getLast());
        // A secret changed in the service connection applies to the next call - no save of the connector.
        connections.secrets.put("tickets-api", "s3cr3t-token-2");
        r.provider("connector.tickets.tickets").orElseThrow().read(Map.of(), 10);
        assertEquals("Bearer s3cr3t-token-2|null", auth.getLast());
        assertTrue(
                audit.getFirst()
                        .startsWith(
                                "CONNECTOR_DEFINITION_CREATED tickets connector=rest"
                                    + " serviceConnection=tickets-api operations=1"));
    }

    @Test
    void headerAndBasicLoginsComeFromTheServiceConnection() {
        connections.put("key-api", base, AuthMode.HEADER, "X-Api-Key", null, "k-123", true);
        connections.put("basic-api", base, AuthMode.BASIC, null, "svc", "pw", true);
        var r = registry(ConnectorPolicy.open(true));
        var admin = admin(r);
        admin.save("keyed", request("key-api", null, 0, TICKETS), "admin");
        admin.save("basic", request("basic-api", null, 0, TICKETS), "admin");
        r.read("connector.keyed.tickets", Map.of(), 5);
        assertEquals("null|k-123", auth.getLast());
        r.read("connector.basic.tickets", Map.of(), 5);
        assertEquals(
                "Basic "
                        + Base64.getEncoder()
                                .encodeToString("svc:pw".getBytes(StandardCharsets.UTF_8))
                        + "|null",
                auth.getLast());
        connections.secrets.remove("key-api");
        assertEquals(
                "credentialUnavailable",
                errorCode(() -> r.read("connector.keyed.tickets", Map.of(), 5)));
    }

    @Test
    void saveRefusesWhatTheRegistryCouldNotLoad() {
        var r = registry(ConnectorPolicy.open(true));
        var admin = admin(r);
        assertEquals(
                "serviceConnectionMissing",
                errorCode(() -> admin.save("a", request("nope", null, 0, TICKETS), "admin")));
        assertEquals(
                "invalidOperations",
                errorCode(
                        () ->
                                admin.save(
                                        "b",
                                        request(
                                                "tickets-api",
                                                null,
                                                0,
                                                "{\"id\":\"x\",\"path\":\"/x/{missing}\",\"columns\":[{\"name\":\"v\"}]}"),
                                        "admin")));
        assertEquals(
                "invalidRef",
                errorCode(
                        () ->
                                admin.save(
                                        "Bad_Name",
                                        request("tickets-api", null, 0, TICKETS),
                                        "admin")));
        assertEquals(
                "invalidRef",
                errorCode(
                        () ->
                                admin.save(
                                        "rest",
                                        request("tickets-api", null, 0, TICKETS),
                                        "admin")));
        assertEquals(
                "invalidRoles",
                errorCode(
                        () ->
                                admin.save(
                                        "c",
                                        request("tickets-api", List.of("lower"), 0, TICKETS),
                                        "admin")));
        assertTrue(store.all().isEmpty(), "nothing stored when refused");
        admin.save("ok", request("tickets-api", null, 0, TICKETS), "admin");
        assertEquals(
                "refTaken",
                errorCode(
                        () -> admin.save("ok", request("tickets-api", null, 0, TICKETS), "admin")));
        assertEquals(
                "revisionConflict",
                errorCode(
                        () -> admin.save("ok", request("tickets-api", null, 7, TICKETS), "admin")));
        assertEquals(
                2, admin.save("ok", request("tickets-api", null, 1, TICKETS), "admin").revision());
    }

    @Test
    void secretsAndAddressesNeverLeaveTheAdminSurfaces() throws Exception {
        var r = registry(ConnectorPolicy.open(true));
        var admin = admin(r);
        admin.save("tickets", request("tickets-api", null, 0, TICKETS), "admin");
        String json =
                JSON.writeValueAsString(
                        Map.of("catalogue", r.catalogue(), "definitions", admin.definitions()));
        assertFalse(json.contains("s3cr3t"));
        assertFalse(json.contains("127.0.0.1"));
        assertTrue(json.contains("\"serviceConnection\":\"tickets-api\""));
        assertTrue(json.contains("\"source\":\"PLATFORM\""));
    }

    @Test
    void readRolesApplyAndTheAdminTestIsAudited() {
        var r = registry(ConnectorPolicy.open(true));
        var admin = admin(r);
        admin.save("tickets", request("tickets-api", List.of("ANALYST"), 0, TICKETS), "admin");
        as("user", "USER");
        var e =
                assertThrows(
                        PageProviderException.class,
                        () ->
                                r.provider("connector.tickets.tickets")
                                        .orElseThrow()
                                        .read(Map.of(), 5));
        assertEquals("pageProvider.connector.denied", e.key());
        assertTrue(calls.isEmpty());
        as("admin", "ADMIN");
        var test = admin.test("connector.tickets.tickets", Map.of(), 1);
        assertEquals(List.of("key", "title"), test.columns());
        assertEquals(1, test.rows().size());
        assertTrue(test.hasMore());
        assertTrue(
                audit.getLast()
                        .startsWith(
                                "CONNECTOR_TEST connector.tickets.tickets target=tickets"
                                    + " via=admin-test"));
    }

    @Test
    void workflowNodeRunsARegisteredConnector() {
        var r = registry(ConnectorPolicy.open(true));
        admin(r).save("tickets", request("tickets-api", List.of("USER"), 0, TICKETS), "admin");
        as("flow-user", "USER");
        var out =
                new ConnectorNodeService(r)
                        .execute(
                                Map.of(
                                        "operation",
                                        "connector.tickets.tickets",
                                        "targetRef",
                                        "tickets",
                                        "limit",
                                        1),
                                Map.of(),
                                false);
        assertEquals(1, out.get("rowCount"));
        assertEquals(true, out.get("hasMore"));
        assertEquals(List.of("GET /api/tickets"), calls);
    }

    @Test
    void stagingCarriesTheRegistrationButNotTheLogin() throws Exception {
        var r = registry(ConnectorPolicy.open(true));
        admin(r).save("tickets", request("tickets-api", List.of("USER"), 0, TICKETS), "admin");
        var exported = new ConnectorStagingConfiguration(admin(r)).exportConfiguration();
        assertEquals(Set.of("tickets.json"), exported.keySet());
        String file = JSON.writeValueAsString(exported.get("tickets.json"));
        assertFalse(
                file.contains("s3cr3t")
                        || file.contains("127.0.0.1")
                        || file.contains("revision")
                        || file.contains("updated"));
        Map<String, Object> content = JSON.readValue(file, new com.fasterxml.jackson.core.type.TypeReference<>() {});

        // Another environment: same service connection name (its own address and secret there).
        var otherStore =
                new ConnectorDefinitionStore(
                        new JdbcTemplate(
                                new DriverManagerDataSource(
                                        "jdbc:h2:mem:conn"
                                                + UUID.randomUUID()
                                                + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
                                        "sa",
                                        "")));
        var otherRegistry = new ConnectorRegistry(List.of(new RestConnector()), List.of(), List.of(), ConnectorPolicy.open(true),
                new ConnectorHttp(Duration.ofMillis(500), Duration.ofMillis(2000), 100_000), (a, b, c) -> { }, otherStore, connections);
        var target = new ConnectorStagingConfiguration(new ConnectorAdminService(otherStore, otherRegistry, (a, b, c) -> { }));
        assertEquals(
                "created", target.applyConfiguration("tickets.json", content, "importer", false));
        var arrived = otherStore.find("tickets").orElseThrow();
        assertFalse(arrived.active(), "without publish a new connector arrives switched off");
        assertEquals(content.get("uuid"), arrived.uuid(), "stable id kept");
        assertEquals(
                "unchanged", target.applyConfiguration("tickets.json", content, "importer", false));
        assertEquals(
                "changed", target.applyConfiguration("tickets.json", content, "importer", true));
        assertTrue(otherStore.find("tickets").orElseThrow().active());
        var missing = new HashMap<>(content);
        missing.put("targetRef", "other");
        missing.put("serviceConnection", "not-here");
        assertTrue(
                target.applyConfiguration("other.json", missing, "importer", true)
                        .startsWith("skipped:"));
    }
}
