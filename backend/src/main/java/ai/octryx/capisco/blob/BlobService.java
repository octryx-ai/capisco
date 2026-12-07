package ai.octryx.capisco.blob;

import ai.octryx.capisco.blob.storage.BlobStorage;
import org.springframework.http.HttpStatus;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Stores, lists and serves files under the rules of their owner record. Reading content needs a short download token
 * that was issued after the owner's read check; quarantined files are never served.
 */
@Service
@Transactional
public class BlobService {

    public record Download(StoredBlob blob, byte[] content, boolean inline) {
    }

    public record Link(String url, Instant expiresAt) {
    }

    private final StoredBlobRepository blobs;
    private final BlobStorage storage;
    private final BlobSettings settings;
    private final DownloadTokens tokens;
    private final Map<String, BlobOwnerPolicy> policies;
    private Clock clock = Clock.systemUTC();

    public BlobService(StoredBlobRepository blobs, BlobStorage storage, BlobSettings settings, DownloadTokens tokens,
                       List<BlobOwnerPolicy> policies) {
        this.blobs = blobs;
        this.storage = storage;
        this.settings = settings;
        this.tokens = tokens;
        this.policies = policies.stream().collect(Collectors.toMap(BlobOwnerPolicy::kind, Function.identity()));
    }

    void useClock(Clock clock) {
        this.clock = clock;
    }

    public StoredBlob store(String ownerKind, String ownerRef, String filename, String declaredType, byte[] content,
                            Long pageId, String username) {
        BlobOwnerPolicy policy = policy(ownerKind);
        if (ownerRef == null || ownerRef.isBlank() || !policy.canWrite(ownerRef, pageId)) throw denied();
        return write(policy, ownerKind, ownerRef, filename, declaredType, content, username);
    }

    /** Stores a file for an owner that host code acting for a module has already checked, e.g. a received entry. */
    public StoredBlob storeForCheckedOwner(String ownerKind, String ownerRef, String filename, String declaredType,
                                           byte[] content, String actor) {
        if (ownerRef == null || ownerRef.isBlank()) throw denied();
        return write(policy(ownerKind), ownerKind, ownerRef, filename, declaredType, content, actor);
    }

    /** A servable file of an owner the host code has already checked; empty when deleted, unknown or not servable. */
    @Transactional(readOnly = true)
    public Optional<Download> readForCheckedOwner(String blobUid) {
        return blobs.findByBlobUid(blobUid).filter(b -> !b.isDeleted()).filter(this::servable)
                .map(b -> new Download(b, storage.read(b.getStorageKey()), false));
    }

    /** The owner of a file that is not deleted, for host code that checks access through the owner. */
    @Transactional(readOnly = true)
    public Optional<Owner> ownerOf(String blobUid) {
        return blobs.findByBlobUid(blobUid).filter(b -> !b.isDeleted()).map(b -> new Owner(b.getOwnerKind(), b.getOwnerRef()));
    }

    public record Owner(String kind, String ref) {
    }

    private StoredBlob write(BlobOwnerPolicy policy, String ownerKind, String ownerRef, String filename,
                             String declaredType, byte[] content, String username) {
        if (content == null || content.length == 0) throw bad("blob.empty");
        if (content.length > settings.maxBytes()) throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE, "blob.tooLarge");
        String key = UUID.randomUUID().toString().replace("-", "");
        storage.write(key, content);
        StoredBlob blob = new StoredBlob();
        blob.setBlobUid(UUID.randomUUID().toString());
        blob.setTenantId(policy.tenantOf(ownerRef));
        blob.setOwnerKind(ownerKind);
        blob.setOwnerRef(ownerRef);
        blob.setFilename(BlobFileNames.normalise(filename));
        blob.setMediaType(mediaType(declaredType));
        blob.setSizeBytes(content.length);
        blob.setSha256(sha256(content));
        blob.setStorage(storage.name());
        blob.setStorageKey(key);
        blob.setCreatedBy(username);
        blob.setCreatedAt(clock.instant());
        return blobs.save(blob);
    }

    @Transactional(readOnly = true)
    public List<StoredBlob> list(String ownerKind, String ownerRef, Long pageId) {
        if (!policy(ownerKind).canRead(ownerRef, pageId)) throw denied();
        return blobs.findByOwnerKindAndOwnerRefAndDeletedFalseOrderByIdAsc(ownerKind, ownerRef);
    }

    /** Files of owners the caller has already been allowed to read, grouped by owner reference. */
    @Transactional(readOnly = true)
    public Map<String, List<StoredBlob>> ofReadOwners(String ownerKind, Collection<String> ownerRefs) {
        if (ownerRefs.isEmpty()) return Map.of();
        return blobs.findByOwnerKindAndOwnerRefInAndDeletedFalseOrderByIdAsc(ownerKind, ownerRefs).stream()
                .collect(Collectors.groupingBy(StoredBlob::getOwnerRef, LinkedHashMap::new, Collectors.toList()));
    }

    /** A download link after the owner's read check. */
    @Transactional(readOnly = true)
    public Link link(String blobUid, Long pageId, boolean inline, String username) {
        StoredBlob blob = blobs.findByBlobUid(blobUid).filter(b -> !b.isDeleted())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "blob.notFound"));
        if (!policy(blob.getOwnerKind()).canRead(blob.getOwnerRef(), pageId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "blob.notFound");
        }
        return linkForReadable(blob, inline, username);
    }

    /** A download link for a file whose owner the caller has just read; refused while the file may not be served. */
    public Link linkForReadable(StoredBlob blob, boolean inline, String username) {
        if (!servable(blob)) throw new ResponseStatusException(HttpStatus.CONFLICT, "blob.notServable");
        Instant expires = clock.instant().plusSeconds(settings.tokenSeconds());
        String token = tokens.issue(new DownloadTokens.Grant(blob.getBlobUid(), username, expires, inline));
        return new Link(settings.basePath() + "/api/blobs/download?token=" + token, expires);
    }

    @Transactional(readOnly = true)
    public Download fetch(String token) {
        DownloadTokens.Grant grant = tokens.verify(token, clock.instant())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "blob.tokenInvalid"));
        StoredBlob blob = blobs.findByBlobUid(grant.blobUid()).filter(b -> !b.isDeleted())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "blob.notFound"));
        if (!servable(blob)) throw new ResponseStatusException(HttpStatus.CONFLICT, "blob.notServable");
        return new Download(blob, storage.read(blob.getStorageKey()), grant.inline());
    }

    public void delete(String blobUid, Long pageId, String username, boolean admin) {
        StoredBlob blob = blobs.findByBlobUid(blobUid).filter(b -> !b.isDeleted())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "blob.notFound"));
        if (!policy(blob.getOwnerKind()).canWrite(blob.getOwnerRef(), pageId)) throw denied();
        if (!admin && !Objects.equals(username, blob.getCreatedBy())) throw denied();
        blob.setDeleted(true);
        blobs.save(blob);
        storage.delete(blob.getStorageKey());
    }

    /** Set by an administrator or a scanner; QUARANTINED stops every download at once. */
    public StoredBlob setScanStatus(String blobUid, ScanStatus status) {
        StoredBlob blob = blobs.findByBlobUid(blobUid)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "blob.notFound"));
        blob.setScanStatus(status);
        return blobs.save(blob);
    }

    public boolean servable(StoredBlob blob) {
        return blob.getScanStatus() == ScanStatus.CLEAN
                || (blob.getScanStatus() == ScanStatus.UNSCANNED && !settings.requireScan());
    }

    private BlobOwnerPolicy policy(String kind) {
        BlobOwnerPolicy policy = kind == null ? null : policies.get(kind);
        if (policy == null) throw bad("blob.unknownOwnerKind");
        return policy;
    }

    private static String mediaType(String declared) {
        if (declared == null || declared.isBlank()) return MediaType.APPLICATION_OCTET_STREAM_VALUE;
        try {
            MediaType type = MediaType.parseMediaType(declared);
            return (type.getType() + "/" + type.getSubtype()).toLowerCase(Locale.ROOT);
        } catch (InvalidMediaTypeException e) {
            return MediaType.APPLICATION_OCTET_STREAM_VALUE;
        }
    }

    private static String sha256(byte[] content) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static ResponseStatusException denied() {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, "blob.denied");
    }

    private static ResponseStatusException bad(String code) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, code);
    }
}
