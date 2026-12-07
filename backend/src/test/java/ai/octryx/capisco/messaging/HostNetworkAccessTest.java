package ai.octryx.capisco.messaging;

import ai.octryx.capisco.connector.ConnectorPolicy;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Module connections follow the connector egress policy: no metadata, loopback or private hosts unless allowed. */
class HostNetworkAccessTest {

    @Test
    @DisplayName("Metadata, link-local, loopback and private targets are refused by the default policy")
    void refusesInternalTargets() {
        var access = new HostNetworkAccess(() -> ConnectorPolicy.open(false));
        for (String host : List.of("169.254.169.254", "metadata.google.internal", "127.0.0.1", "localhost", "10.0.0.5")) {
            assertThrows(SecurityException.class, () -> access.approve(host, 993), host);
        }
        assertThrows(SecurityException.class, () -> access.approve("mail.example.test/x", 993));
        assertThrows(SecurityException.class, () -> access.approveUrl("http://169.254.169.254/latest"));
    }

    @Test
    @DisplayName("A loopback host listed with its port by the operator is allowed on that port only")
    void listedLoopback() {
        var policy = ConnectorPolicy.parse("{\"loopbackHosts\":[\"127.0.0.1:3993\"]}", false);
        var access = new HostNetworkAccess(() -> policy);
        assertEquals("127.0.0.1", access.approve("127.0.0.1", 3993).getFirst().getHostAddress());
        assertThrows(SecurityException.class, () -> access.approve("127.0.0.1", 25));
    }

    @Test
    @DisplayName("A public address passes")
    void publicAddress() {
        var access = new HostNetworkAccess(() -> ConnectorPolicy.open(false));
        assertEquals(1, access.approve("93.184.215.14", 993).size());
    }
}
