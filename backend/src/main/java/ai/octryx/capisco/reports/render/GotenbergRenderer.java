package ai.octryx.capisco.reports.render;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.ConnectException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * PDF through Gotenberg 8 (Chromium): {@code POST /forms/chromium/convert/url}. The page size, margins, header and
 * footer come from the print view's CSS ({@code preferCssPageSize}); Gotenberg waits until the print view sets
 * {@code window.__CAPISCO_REPORT__.ready}.
 */
@Component
public class GotenbergRenderer implements PdfRenderer {

    static final String WAIT_FOR = "!!(window.__CAPISCO_REPORT__ && window.__CAPISCO_REPORT__.ready === true)";

    private final String baseUrl;
    private final HttpClient http;

    public GotenbergRenderer(@Value("${capisco.reports.renderer.url:}") String baseUrl) {
        this.baseUrl = baseUrl == null ? "" : baseUrl.trim().replaceAll("/+$", "");
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).version(HttpClient.Version.HTTP_1_1).build();
    }

    @Override
    public boolean available() {
        return !baseUrl.isEmpty();
    }

    /** The form fields of the conversion. */
    static Map<String, String> fields(Job job) {
        Map<String, String> f = new LinkedHashMap<>();
        f.put("url", job.url());
        f.put("preferCssPageSize", "true");
        f.put("printBackground", "true");
        f.put("marginTop", "0");
        f.put("marginBottom", "0");
        f.put("marginLeft", "0");
        f.put("marginRight", "0");
        f.put("emulatedMediaType", "print");
        f.put("waitForExpression", WAIT_FOR);
        f.put("generateDocumentOutline", "true");
        f.put("failOnHttpStatusCodes", "[499,599]");
        f.put("metadata", "{\"Title\":" + jsonString(job.title()) + ",\"Creator\":\"Capisco\",\"Producer\":\"Capisco\"}");
        return f;
    }

    @Override
    public long render(Job job, OutputStream out) throws RenderException {
        if (!available()) throw new RenderException(RenderException.Kind.UNAVAILABLE, "No PDF renderer is configured");
        String boundary = "capisco-" + UUID.randomUUID();
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + "/forms/chromium/convert/url"))
                .timeout(job.timeout())
                .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .header("Gotenberg-Trace", job.traceId() == null ? "" : job.traceId())
                .POST(HttpRequest.BodyPublishers.ofByteArray(multipart(fields(job), boundary)))
                .build();
        HttpResponse<InputStream> response;
        try {
            response = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
        } catch (HttpTimeoutException e) {
            throw new RenderException(RenderException.Kind.TIMEOUT, "The renderer did not answer in time", e);
        } catch (ConnectException e) {
            throw new RenderException(RenderException.Kind.UNAVAILABLE, "The renderer cannot be reached", e);
        } catch (IOException e) {
            throw new RenderException(RenderException.Kind.UNAVAILABLE, "The renderer cannot be reached: " + e.getMessage(), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RenderException(RenderException.Kind.FAILED, "Interrupted", e);
        }
        try (InputStream in = response.body()) {
            if (response.statusCode() != 200) {
                String message = new String(in.readNBytes(2000), StandardCharsets.UTF_8).trim();
                RenderException.Kind kind = response.statusCode() == 503 ? RenderException.Kind.TIMEOUT : RenderException.Kind.FAILED;
                throw new RenderException(kind, "Renderer answered " + response.statusCode() + ": " + message);
            }
            return copy(in, out, job.maxBytes());
        } catch (IOException e) {
            throw new RenderException(RenderException.Kind.FAILED, "Reading the PDF failed: " + e.getMessage(), e);
        }
    }

    static long copy(InputStream in, OutputStream out, long maxBytes) throws IOException, RenderException {
        byte[] buffer = new byte[64 * 1024];
        long total = 0;
        int n;
        while ((n = in.read(buffer)) > 0) {
            total += n;
            if (total > maxBytes) throw new RenderException(RenderException.Kind.TOO_LARGE, "The PDF is larger than " + maxBytes + " bytes");
            out.write(buffer, 0, n);
        }
        return total;
    }

    static byte[] multipart(Map<String, String> fields, String boundary) {
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        fields.forEach((name, value) -> {
            String part = "--" + boundary + "\r\nContent-Disposition: form-data; name=\"" + name + "\"\r\n\r\n" + value + "\r\n";
            body.writeBytes(part.getBytes(StandardCharsets.UTF_8));
        });
        body.writeBytes(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        return body.toByteArray();
    }

    static String jsonString(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : (s == null ? "" : s).toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
}
