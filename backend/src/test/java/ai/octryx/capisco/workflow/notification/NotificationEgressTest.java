package ai.octryx.capisco.workflow.notification;

import ai.octryx.capisco.connector.ConnectorHttp;
import ai.octryx.capisco.connector.ConnectorPolicy;
import ai.octryx.capisco.connector.OutboundHttp;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.workflow.model.EventPriority;
import ai.octryx.capisco.workflow.model.EventType;
import ai.octryx.capisco.workflow.model.WorkflowEvent;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Webhook, Slack and SMS channels reach only what the installation's egress policy allows. */
class NotificationEgressTest {

    private final ObjectMapper mapper = new ObjectMapper();
    private final ConnectorHttp http = new ConnectorHttp(Duration.ofSeconds(1), Duration.ofSeconds(3), 10_000);
    private final AtomicInteger hits = new AtomicInteger();
    private HttpServer server;

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            hits.incrementAndGet();
            byte[] body = "internal-secret-detail".getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(500, body.length);
            ex.getResponseBody().write(body);
            ex.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private OutboundHttp outbound(boolean loopback) {
        return new OutboundHttp(ConnectorPolicy.open(loopback), http);
    }

    private String local() {
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/hook";
    }

    private WorkflowEvent event(EventType type, String key, String url) throws Exception {
        WorkflowEvent e = new WorkflowEvent();
        e.setEventId("ev-1");
        e.setEventType(type);
        e.setPriority(EventPriority.values()[0]);
        e.setTitle("Title");
        e.setMessage("Message");
        e.setMetadata(mapper.writeValueAsString(java.util.Map.of("originalConfiguration",
                java.util.Map.of(key, url, "targetPhones", "+10000000"))));
        return e;
    }

    @Test
    void webhookToMetadataAddressIsRefused() throws Exception {
        var channel = new WebhookNotificationChannel(new NotificationProperties(), mapper, outbound(true));
        var e = assertThrows(ConnectorException.class, () -> channel.send(
                event(EventType.WEBHOOK, "webhookUrl", "http://169.254.169.254/latest/meta-data/"), List.of()));
        assertEquals("policyDenied", e.code());
    }

    @Test
    void webhookToLoopbackIsRefusedOutsideTests() throws Exception {
        var channel = new WebhookNotificationChannel(new NotificationProperties(), mapper, outbound(false));
        assertThrows(ConnectorException.class, () -> channel.send(event(EventType.WEBHOOK, "webhookUrl", local()), List.of()));
        assertEquals(0, hits.get());
    }

    @Test
    void webhookFailureDoesNotCarryTheAnswerBody() throws Exception {
        var channel = new WebhookNotificationChannel(new NotificationProperties(), mapper, outbound(true));
        var e = assertThrows(IllegalStateException.class,
                () -> channel.send(event(EventType.WEBHOOK, "webhookUrl", local()), List.of()));
        assertTrue(e.getMessage().contains("500"));
        assertFalse(e.getMessage().contains("internal-secret-detail"));
    }

    @Test
    void slackWebhookFromTheNodeIsChecked() throws Exception {
        var properties = new NotificationProperties();
        properties.getSlack().setEnabled(true);
        var channel = new SlackNotificationChannel(properties, mapper, outbound(false));
        assertThrows(ConnectorException.class, () -> channel.send(
                event(EventType.SLACK, "slackWebhookUrl", "http://metadata.google.internal/x"), List.of()));
        assertThrows(ConnectorException.class,
                () -> channel.send(event(EventType.SLACK, "slackWebhookUrl", local()), List.of()));
        assertEquals(0, hits.get());
    }

    @Test
    void smsGatewayIsChecked() throws Exception {
        var properties = new NotificationProperties();
        properties.getSms().setEnabled(true);
        properties.getSms().setUrl(local());
        var channel = new SmsNotificationChannel(properties, mapper, outbound(false));
        assertThrows(IllegalStateException.class, () -> channel.send(event(EventType.SMS, "x", "y"), List.of()));
        assertEquals(0, hits.get());
    }
}
