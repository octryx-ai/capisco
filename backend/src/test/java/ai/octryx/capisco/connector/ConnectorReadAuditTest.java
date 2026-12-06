package ai.octryx.capisco.connector;

import ai.octryx.capisco.appbuilder.provider.PageProviderException;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

/** Connector READs reach the audit trail as configured: off, every call, or sampled per operation, user and outcome. */
class ConnectorReadAuditTest extends ConnectorFrameworkFixture {

    private final AtomicLong now = new AtomicLong(1_000_000);

    private ConnectorRegistry registry(ConnectorReadAudit.Mode mode) {
        var r = standard();
        r.readAudit(new ConnectorReadAudit(mode, Duration.ofMinutes(5), now::get));
        as("reader", "USER");
        return r;
    }

    @Test
    void sampledReadsWriteOneEntryPerIntervalCountingTheCallsInBetween() {
        var r = registry(ConnectorReadAudit.Mode.SAMPLED);
        for (int i = 0; i < 3; i++) provider(r, "connector.rest.items").read(Map.of("q", "secret"), 5);
        assertEquals(1, audit.size(), String.valueOf(audit));
        assertTrue(audit.getFirst().startsWith("CONNECTOR_READ connector.svc.items target=svc via=page params=[q]"),
                audit.getFirst());
        assertFalse(audit.getFirst().contains("secret"), "parameter names only");

        now.addAndGet(Duration.ofMinutes(5).toMillis());
        provider(r, "connector.rest.items").read(Map.of(), 5);
        assertEquals(2, audit.size());
        assertTrue(audit.getLast().endsWith("calls=3"), audit.getLast());

        as("other", "USER");
        provider(r, "connector.rest.items").read(Map.of(), 5);
        assertEquals(3, audit.size(), "another user has a sample of their own");
    }

    @Test
    void aFailingReadIsAuditedWithItsErrorCode() {
        var r = registry(ConnectorReadAudit.Mode.SAMPLED);
        assertThrows(PageProviderException.class, () -> provider(r, "connector.rest.denied").read(Map.of(), 5));
        assertEquals(1, audit.size());
        assertTrue(audit.getFirst().startsWith("CONNECTOR_READ_FAILED connector.svc.denied"), audit.getFirst());
        assertTrue(audit.getFirst().contains("error=upstreamDenied"), audit.getFirst());
    }

    @Test
    void allAuditsEveryCallAndOffNone() {
        var all = registry(ConnectorReadAudit.Mode.ALL);
        for (int i = 0; i < 3; i++) provider(all, "connector.rest.items").read(Map.of(), 5);
        assertEquals(3, audit.size());
        audit.clear();
        var off = registry(ConnectorReadAudit.Mode.OFF);
        provider(off, "connector.rest.items").read(Map.of(), 5);
        assertEquals(List.of(), audit);
    }

    @Test
    void theConfigurationTextChoosesTheMode() {
        assertEquals(0, ConnectorReadAudit.of("off", 60).admit("op", "u", false));
        assertEquals(1, ConnectorReadAudit.of("ALL", 60).admit("op", "u", false));
        var sampled = ConnectorReadAudit.of("unknown", 60);
        assertEquals(1, sampled.admit("op", "u", false));
        assertEquals(0, sampled.admit("op", "u", false));
    }
}
