package ai.octryx.capisco.connector;

import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.net.URI;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** Address rules of the default policy: public internet yes, private, loopback, link-local and metadata no. */
class ConnectorPolicyAddressTest {

    private final ConnectorPolicy open = ConnectorPolicy.parse("", false);

    @ParameterizedTest
    @ValueSource(strings = {
        "https://[::1]/", "https://[fd00:ec2::254]/", "https://[fc00::1]/", "https://[fd12:3456::1]/",
        "https://[fe80::1]/", "https://[febf::1]/", "https://[::ffff:169.254.169.254]/", "https://[::ffff:10.0.0.1]/",
        "https://[::ffff:127.0.0.1]/", "https://[64:ff9b::a9fe:a9fe]/", "https://[64:ff9b::a00:1]/",
        "https://[2002:a9fe:a9fe::1]/", "https://[::]/", "https://[ff02::1]/", "https://[::a9fe:a9fe]/",
        "https://10.0.0.1/", "https://192.168.1.1/", "https://172.16.0.1/", "https://100.100.100.200/",
        "https://0.0.0.0/", "https://127.1/", "https://169.254.169.254/", "https://168.63.129.16/",
        "http://catalog:5000", "https://scheduler.ns.svc",
    })
    void privateAndMetadataTargetsAreRefused(String url) {
        assertThrows(ConnectorException.class, () -> open.approve(url), url);
        URI uri = URI.create(url);
        if (uri.getHost() == null || !uri.getHost().matches("[\\[\\]0-9a-f:.]+")) return; // names need DNS
        assertEquals("policyDenied", code(() -> open.checkResolved(uri)), url);
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://[2606:4700:4700::1111]/", "https://1.1.1.1/", "https://8.8.8.8/x"})
    void publicTargetsPass(String url) {
        assertNotNull(open.approve(url));
        open.checkResolved(URI.create(url));
    }

    @Test
    void privateNetworksOnlyWhenAllowed() {
        var allowed = ConnectorPolicy.parse("{\"allowPrivateNetworks\":true}", false);
        assertNotNull(allowed.approve("http://catalog:5000"));
        assertNotNull(allowed.approve("https://10.0.0.1"));
        allowed.checkResolved(URI.create("https://[fd12::1]/"));
        assertThrows(ConnectorException.class, () -> allowed.approve("https://[fd00:ec2::254]/"));
        assertThrows(ConnectorException.class, () -> allowed.approve("http://169.254.169.254"));
        var listed = ConnectorPolicy.parse("{\"internalHosts\":[\"catalog\"]}", false);
        assertNotNull(listed.approve("http://catalog:5000"));
        assertThrows(ConnectorException.class, () -> listed.approve("http://other:5000"));
        var internalOnly = ConnectorPolicy.parse("{\"allowExternal\":false}", false);
        assertNotNull(internalOnly.approve("http://10.1.2.3:8080"));
    }

    static String code(Runnable call) {
        try {
            call.run();
            return "allowed";
        } catch (ConnectorException e) {
            return e.code();
        }
    }
}
