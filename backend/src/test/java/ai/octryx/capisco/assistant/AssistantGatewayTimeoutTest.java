package ai.octryx.capisco.assistant;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

class AssistantGatewayTimeoutTest {
    @Test
    void gatewayDeadlineCoversAStalledResponseBodyNotOnlyHeaders() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var workers = Executors.newCachedThreadPool();
        server.setExecutor(workers);
        var headers = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        server.createContext(
                "/v1/chat/completions",
                x -> {
                    try {
                        x.sendResponseHeaders(200, 1000);
                        x.getResponseBody().write('{');
                        x.getResponseBody().flush();
                        headers.countDown();
                        release.await(12, TimeUnit.SECONDS);
                    } catch (Exception ignored) {
                    } finally {
                        x.close();
                    }
                });
        server.start();
        var caller = Executors.newSingleThreadExecutor();
        try {
            var g =
                    new AssistantGateway(
                            AssistantSafetyTest.settings(
                                    "http://127.0.0.1:"
                                            + server.getAddress().getPort()
                                            + "/v1/chat/completions",
                                    "",
                                    true,
                                    "{}"));
            long start = System.nanoTime();
            var pending = caller.submit(() -> g.complete("default", List.of(), List.of()));
            assertTrue(headers.await(2, TimeUnit.SECONDS));
            var failure =
                    assertThrows(ExecutionException.class, () -> pending.get(7, TimeUnit.SECONDS));
            assertEquals("assistant.gatewayUnavailable", failure.getCause().getMessage());
            assertTrue(TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start) < 6800);
        } finally {
            release.countDown();
            caller.shutdownNow();
            server.stop(0);
            workers.shutdownNow();
        }
    }
}
