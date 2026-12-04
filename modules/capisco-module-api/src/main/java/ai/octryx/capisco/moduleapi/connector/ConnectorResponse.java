package ai.octryx.capisco.moduleapi.connector;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** What the target answered: status, content type and the (size-capped) body. */
public record ConnectorResponse(int status, String contentType, byte[] body) {

    public String text() {
        return new String(body, StandardCharsets.UTF_8);
    }

    /** {@code application/json} or a {@code +json} type. */
    public boolean json() {
        String type = contentType == null ? "" : contentType.toLowerCase(Locale.ROOT);
        return type.startsWith("application/json") || type.matches("application/[a-z0-9.+-]+\\+json.*");
    }
}
