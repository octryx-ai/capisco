package ai.octryx.capisco.blob;

import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import java.nio.charset.StandardCharsets;
import java.util.Map;

/**
 * How a file is served. Only plain raster images may show inline; everything else, HTML, SVG and scripts above all,
 * is a forced download as octet-stream with nosniff and a sandbox policy.
 */
public final class BlobResponses {

    private static final Map<String, String> INLINE_IMAGES = Map.of("png", "image/png", "jpg", "image/jpeg",
            "jpeg", "image/jpeg", "gif", "image/gif", "webp", "image/webp");

    private BlobResponses() {
    }

    /** The image type to show inline, or null when the file must be downloaded. */
    public static MediaType inlineType(StoredBlob blob) {
        String type = INLINE_IMAGES.get(BlobFileNames.extension(blob.getFilename()));
        return type != null && type.equalsIgnoreCase(blob.getMediaType()) ? MediaType.parseMediaType(type) : null;
    }

    public static ResponseEntity<ByteArrayResource> serve(StoredBlob blob, byte[] content, boolean inlineWanted) {
        MediaType inline = inlineWanted ? inlineType(blob) : null;
        ContentDisposition disposition = (inline != null ? ContentDisposition.inline() : ContentDisposition.attachment())
                .filename(blob.getFilename(), StandardCharsets.UTF_8).build();
        return ResponseEntity.ok()
                .contentType(inline != null ? inline : MediaType.APPLICATION_OCTET_STREAM)
                .contentLength(content.length)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "sandbox; default-src 'none'")
                .header(HttpHeaders.CACHE_CONTROL, "private, no-store")
                .body(new ByteArrayResource(content));
    }
}
