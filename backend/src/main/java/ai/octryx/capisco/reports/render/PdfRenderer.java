package ai.octryx.capisco.reports.render;

import java.io.OutputStream;
import java.time.Duration;

/**
 * Turns the print view at a URL into a PDF, written to {@code out} and stopped at {@code maxBytes}. The production
 * implementation is {@link GotenbergRenderer}.
 */
public interface PdfRenderer {

    /** What the renderer is asked for. */
    record Job(String url, String title, Duration timeout, long maxBytes, String traceId) {
    }

    /** Whether a renderer is configured at all. */
    boolean available();

    /** @return the number of bytes written */
    long render(Job job, OutputStream out) throws RenderException;

    /** A rendering that failed; {@code kind} decides the HTTP answer. */
    final class RenderException extends Exception {
        public enum Kind { UNAVAILABLE, TIMEOUT, TOO_LARGE, FAILED }

        private final Kind kind;

        public RenderException(Kind kind, String message) {
            super(message);
            this.kind = kind;
        }

        public RenderException(Kind kind, String message, Throwable cause) {
            super(message, cause);
            this.kind = kind;
        }

        public Kind kind() {
            return kind;
        }
    }
}
