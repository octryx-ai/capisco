package ai.octryx.capisco.blob;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Settings of the attachment store, below {@code app.attachments.}. */
@Component
public class BlobSettings {

    private final String storage;
    private final String path;
    private final long maxBytes;
    private final long tokenSeconds;
    private final boolean requireScan;
    private final String basePath;

    public BlobSettings(@Value("${app.attachments.storage:database}") String storage,
                        @Value("${app.attachments.path:}") String path,
                        @Value("${app.attachments.max-bytes:26214400}") long maxBytes,
                        @Value("${app.attachments.token-seconds:300}") long tokenSeconds,
                        @Value("${app.attachments.require-scan:false}") boolean requireScan,
                        @Value("${server.servlet.context-path:}") String basePath) {
        this.storage = storage == null ? "database" : storage.trim().toLowerCase(java.util.Locale.ROOT);
        this.path = path == null ? "" : path.trim();
        this.maxBytes = Math.max(1, maxBytes);
        this.tokenSeconds = Math.max(10, Math.min(tokenSeconds, 3600));
        this.requireScan = requireScan;
        this.basePath = ai.octryx.capisco.ui.BasePath.normalize(basePath);
    }

    public String storage() { return storage; }

    public String path() { return path; }

    public long maxBytes() { return maxBytes; }

    public long tokenSeconds() { return tokenSeconds; }

    /** When set, only CLEAN files are served; unscanned ones wait for a scanner. */
    public boolean requireScan() { return requireScan; }

    /** The servlet context path ("" or "/prefix") that download links start with. */
    public String basePath() { return basePath; }
}
