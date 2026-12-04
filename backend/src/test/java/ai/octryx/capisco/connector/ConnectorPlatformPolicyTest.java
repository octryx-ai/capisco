package ai.octryx.capisco.connector;

import ai.octryx.capisco.connector.ConnectorContract.*;
import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

/** The installation egress policy applied to registered connectors, at save and before every call, and reloads across instances. */
class ConnectorPlatformPolicyTest extends ConnectorPlatformFixture {
    @Test
    void installationPolicyIsCheckedAtSaveAndBeforeEveryCall() {
        connections.put(
                "public-api", "https://api.example.com/v1", AuthMode.NONE, null, null, null, true);
        connections.put(
                "cluster-api",
                "http://tickets.tools.svc.cluster.local:8080",
                AuthMode.NONE,
                null,
                null,
                null,
                true);
        var internalOnly = new ConnectorPolicy(false, false, List.of(), List.of(), List.of(), true);
        var admin = admin(registry(internalOnly));
        var refused =
                assertThrows(
                        ConnectorException.class,
                        () ->
                                admin.save(
                                        "public",
                                        request("public-api", null, 0, TICKETS),
                                        "admin"));
        assertEquals("policyDenied", refused.code());
        assertEquals(403, refused.status());
        admin.save("cluster", request("cluster-api", null, 0, TICKETS), "admin");
        // A generic installation may register the public service.
        var open = admin(registry(ConnectorPolicy.open(true)));
        open.save("public", request("public-api", null, 0, TICKETS), "admin");
        // Registered earlier, policy narrowed later: listed with its problem, not usable.
        var narrowed = registry(internalOnly);
        var view =
                narrowed.catalogue().targets().stream()
                        .filter(t -> t.targetRef().equals("public"))
                        .findFirst()
                        .orElseThrow();
        assertNotNull(view.problem());
        assertEquals(Source.PLATFORM, view.source());
        assertTrue(narrowed.operation("connector.public.tickets").isEmpty());
    }

    @Test
    void policyRules() {
        var open = ConnectorPolicy.open(false);
        assertEquals("api.example.com", open.approve("https://api.example.com/x").getHost());
        assertThrows(
                ConnectorException.class,
                () -> open.approve("http://catalog:5000"),
                "private only when allowed");
        var cluster = ConnectorPolicy.parse("{\"allowPrivateNetworks\":true}", false);
        assertEquals("catalog", cluster.approve("http://catalog:5000").getHost());
        assertEquals("svc", cluster.approve("http://svc.ns.svc").getHost().substring(0, 3));
        for (var bad :
                List.of(
                        "http://api.example.com",
                        "https://u:p@api.example.com",
                        "https://api.example.com?x=1",
                        "http://127.0.0.1:8080",
                        "http://169.254.169.254/latest",
                        "http://metadata.google.internal",
                        "ftp://x",
                        "https://a/../b")) {
            assertThrows(ConnectorException.class, () -> open.approve(bad), bad);
        }
        var listed =
                ConnectorPolicy.parse(
                        "{\"allowedHosts\":[\"*.example.com\",\"catalog\"],\"deniedHosts\":[\"bad.example.com\"]}",
                        false);
        assertNotNull(listed.approve("https://api.example.com"));
        assertNotNull(listed.approve("http://catalog:5000"));
        assertThrows(ConnectorException.class, () -> listed.approve("https://other.org"));
        assertThrows(ConnectorException.class, () -> listed.approve("https://bad.example.com"));
        assertThrows(
                ConnectorException.class,
                () -> listed.approve("http://scheduler:8080"),
                "allow list applies to internal hosts too");
        var internal =
                ConnectorPolicy.parse(
                        "{\"allowExternal\":false,\"internalHosts\":[\"*.corp.local\"]}", false);
        assertNotNull(internal.approve("https://git.corp.local"));
        assertNotNull(internal.approve("http://10.0.3.4:8080"));
        assertThrows(ConnectorException.class, () -> internal.approve("https://api.example.com"));
        var broken = ConnectorPolicy.parse("{not json", false);
        assertFalse(broken.view().allowExternal(), "unreadable policy closes, not opens");
        assertTrue(ConnectorPolicy.privateAddress(java.net.InetAddress.getLoopbackAddress()) == false);
        // Before a call: a name resolving to loopback is refused without the test flag.
        assertEquals(
                "policyDenied",
                errorCode(() -> open.checkResolved(java.net.URI.create("http://localhost:1/x"))));
    }

    @Test
    void changesFromAnotherPodArriveWithoutRestartAndInactiveConnectorsOfferNothing() throws Exception {
        var r = registry(ConnectorPolicy.open(true));
        r.recheckMs(50);
        assertTrue(r.providers().isEmpty());
        // Another pod saved directly into the shared table - no invalidate() here.
        var otherPod = admin(registry(ConnectorPolicy.open(true)));
        otherPod.save("tickets", request("tickets-api", null, 0, TICKETS), "admin");
        Thread.sleep(80);
        assertEquals(1, r.providers().size());
        otherPod.save(
                "tickets",
                new DefinitionRequest(
                        "rest", "T", "tickets-api", List.of(op(TICKETS)), null, null, false, 1L),
                "admin");
        Thread.sleep(80);
        assertTrue(r.providers().isEmpty(), "switched off");
        var view = r.catalogue().targets().getFirst();
        assertFalse(view.active());
        assertNull(view.problem());
        otherPod.save("tickets", request("tickets-api", null, 2, TICKETS), "admin");
        connections.put("tickets-api", base, AuthMode.BEARER, null, null, null, false);
        Thread.sleep(80);
        assertTrue(r.providers().isEmpty(), "service connection switched off");
        assertNotNull(r.catalogue().targets().getFirst().problem());
    }
}
