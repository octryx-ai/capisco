package ai.octryx.capisco.moduleapi.connector;

/**
 * A failed or refused connector call: {@code status} is the HTTP status the host answers with, and {@code code} a short
 * word ({@code denied}, {@code timeout} ...) that each surface prefixes with its own family for translation. The
 * message is for logs and administrators and never carries a secret.
 */
public class ConnectorException extends RuntimeException {

    public static final int BAD_REQUEST = 400;
    public static final int FORBIDDEN = 403;
    public static final int NOT_FOUND = 404;
    public static final int BAD_GATEWAY = 502;
    public static final int SERVICE_UNAVAILABLE = 503;
    public static final int GATEWAY_TIMEOUT = 504;

    private final int status;
    private final String code;

    public ConnectorException(int status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public int status() {
        return status;
    }

    public String code() {
        return code;
    }

    /** The target's configuration is wrong; only that target is left out. */
    public static ConnectorException misconfigured(String message) {
        return new ConnectorException(SERVICE_UNAVAILABLE, "misconfigured", message);
    }

    /** A parameter value the operation cannot accept. */
    public static ConnectorException invalidParams(String message) {
        return new ConnectorException(BAD_REQUEST, "invalidParams", message);
    }
}
