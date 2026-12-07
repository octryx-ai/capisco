package ai.octryx.capisco.blob;

import ai.octryx.capisco.blob.storage.BlobContentRepository;
import ai.octryx.capisco.blob.storage.BlobStorage;
import ai.octryx.capisco.blob.storage.DatabaseBlobStorage;
import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.web.server.ResponseStatusException;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(BlobServiceTest.Config.class)
class BlobServiceTest {

    /** Owner kind "record": the test decides which references the caller may read and write. */
    static class RecordPolicy implements BlobOwnerPolicy {
        final Set<String> readable = new HashSet<>();
        final Set<String> writable = new HashSet<>();

        @Override public String kind() { return "record"; }
        @Override public boolean canRead(String ref, Long pageId) { return readable.contains(ref); }
        @Override public boolean canWrite(String ref, Long pageId) { return writable.contains(ref); }
        @Override public Long tenantOf(String ref) { return 5L; }
    }

    @Configuration
    @EnableTransactionManagement
    @EnableJpaRepositories(basePackageClasses = {StoredBlobRepository.class, BlobContentRepository.class})
    static class Config {
        @Bean DataSource dataSource() {
            return new DriverManagerDataSource("jdbc:h2:mem:blobs-" + UUID.randomUUID() + ";DB_CLOSE_DELAY=-1", "sa", "");
        }

        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var f = new LocalContainerEntityManagerFactoryBean();
            f.setDataSource(ds);
            f.setPackagesToScan("ai.octryx.capisco.blob");
            f.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            f.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "create-drop"));
            return f;
        }

        @Bean PlatformTransactionManager transactionManager(EntityManagerFactory f) { return new JpaTransactionManager(f); }
        @Bean BlobStorage blobStorage(BlobContentRepository contents) { return new DatabaseBlobStorage(contents); }
        @Bean BlobSettings blobSettings() { return new BlobSettings("database", "", 64, 60, false, ""); }
        @Bean DownloadTokens downloadTokens() { return new DownloadTokens("test-download-key", ""); }
        @Bean RecordPolicy recordPolicy() { return new RecordPolicy(); }
        @Bean BlobService blobService(StoredBlobRepository blobs, BlobStorage storage, BlobSettings settings,
                                      DownloadTokens tokens, RecordPolicy policy) {
            return new BlobService(blobs, storage, settings, tokens, List.of(policy));
        }
    }

    @Autowired BlobService blobs;
    @Autowired RecordPolicy policy;
    @Autowired DownloadTokens tokens;

    Instant now = Instant.parse("2026-12-01T10:00:00Z");

    @BeforeEach
    void reset() {
        policy.readable.clear();
        policy.writable.clear();
        blobs.useClock(Clock.fixed(now, ZoneOffset.UTC));
    }

    StoredBlob upload(String ref, String name, String type, String text) {
        policy.writable.add(ref);
        return blobs.store("record", ref, name, type, text.getBytes(StandardCharsets.UTF_8), null, "alice");
    }

    static String token(String url) {
        return url.substring(url.indexOf("token=") + 6);
    }

    static HttpStatus status(Runnable call) {
        var e = assertThrows(ResponseStatusException.class, call::run);
        return HttpStatus.valueOf(e.getStatusCode().value());
    }

    @Test
    @DisplayName("Files follow their owner: no write right, no upload; no read right, no list and no link")
    void ownerAcl() {
        assertEquals(HttpStatus.FORBIDDEN, status(() -> blobs.store("record", "r1", "a.txt", "text/plain",
                new byte[]{1}, null, "alice")));
        StoredBlob blob = upload("r1", "a.txt", "text/plain", "hello");
        assertEquals(5L, blob.getTenantId());
        assertEquals(HttpStatus.FORBIDDEN, status(() -> blobs.list("record", "r1", null)));
        assertEquals(HttpStatus.NOT_FOUND, status(() -> blobs.link(blob.getBlobUid(), null, false, "bob")));
        policy.readable.add("r1");
        assertEquals(1, blobs.list("record", "r1", null).size());
        assertEquals(HttpStatus.BAD_REQUEST, status(() -> blobs.list("unknown-kind", "r1", null)));
        policy.writable.add("r1");
        assertEquals(HttpStatus.FORBIDDEN, status(() -> blobs.delete(blob.getBlobUid(), null, "bob", false)),
                "only the uploader or an administrator deletes");
    }

    @Test
    @DisplayName("A short token fetches exactly its file until it expires; tampering or another file fails")
    void tokens() {
        StoredBlob one = upload("r2", "one.txt", "text/plain", "one");
        StoredBlob two = upload("r2", "two.txt", "text/plain", "two");
        policy.readable.add("r2");
        String token = token(blobs.link(one.getBlobUid(), null, false, "bob").url());
        assertEquals("one", new String(blobs.fetch(token).content(), StandardCharsets.UTF_8));

        String forged = tokens.issue(new DownloadTokens.Grant(two.getBlobUid(), "bob", now.plusSeconds(30), false));
        String[] parts = token.split("\\.");
        String swapped = forged.split("\\.")[0] + "." + parts[1];
        assertEquals(HttpStatus.FORBIDDEN, status(() -> blobs.fetch(swapped)));
        assertEquals(HttpStatus.FORBIDDEN, status(() -> blobs.fetch(token + "x")));
        assertEquals(HttpStatus.FORBIDDEN, status(() -> blobs.fetch("not-a-token")));
        var otherKey = new DownloadTokens("another-key", "");
        String foreign = otherKey.issue(new DownloadTokens.Grant(one.getBlobUid(), "bob", now.plusSeconds(30), false));
        assertEquals(HttpStatus.FORBIDDEN, status(() -> blobs.fetch(foreign)));

        blobs.useClock(Clock.offset(Clock.fixed(now, ZoneOffset.UTC), Duration.ofSeconds(61)));
        assertEquals(HttpStatus.FORBIDDEN, status(() -> blobs.fetch(token)), "expired after the configured 60 s");
    }

    @Test
    @DisplayName("Quarantined files are never served, also with a token issued before")
    void quarantine() {
        StoredBlob blob = upload("r3", "report.pdf", "application/pdf", "%PDF");
        policy.readable.add("r3");
        String token = token(blobs.link(blob.getBlobUid(), null, false, "bob").url());
        blobs.setScanStatus(blob.getBlobUid(), ScanStatus.QUARANTINED);
        assertEquals(HttpStatus.CONFLICT, status(() -> blobs.fetch(token)));
        assertEquals(HttpStatus.CONFLICT, status(() -> blobs.link(blob.getBlobUid(), null, false, "bob")));
        blobs.setScanStatus(blob.getBlobUid(), ScanStatus.CLEAN);
        assertNotNull(blobs.fetch(token).content());
    }

    @Test
    @DisplayName("Size limit, empty files, normalised names and the content hash")
    void limitsAndNames() {
        policy.writable.add("r4");
        assertEquals(HttpStatus.CONTENT_TOO_LARGE, status(() -> blobs.store("record", "r4", "big.bin", null,
                new byte[65], null, "alice")));
        assertEquals(HttpStatus.BAD_REQUEST, status(() -> blobs.store("record", "r4", "empty.txt", null,
                new byte[0], null, "alice")));
        StoredBlob blob = upload("r4", "../../etc/\u0000pass\"wd.txt", "text/plain; charset=utf-8", "abc");
        assertEquals("passwd.txt", blob.getFilename());
        assertEquals("text/plain", blob.getMediaType());
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", blob.getSha256());
    }

    @Test
    @DisplayName("Active types are forced downloads as octet-stream; only matching raster images may show inline")
    void forcedDownload() {
        StoredBlob html = upload("r5", "page.html", "text/html", "<script>alert(1)</script>");
        var response = BlobResponses.serve(html, new byte[]{1}, true);
        assertEquals("application/octet-stream", response.getHeaders().getContentType().toString());
        assertTrue(response.getHeaders().getContentDisposition().isAttachment());
        assertEquals("nosniff", response.getHeaders().getFirst("X-Content-Type-Options"));
        assertTrue(response.getHeaders().getFirst("Content-Security-Policy").contains("sandbox"));

        StoredBlob svg = upload("r5", "logo.svg", "image/svg+xml", "<svg/>");
        assertTrue(BlobResponses.serve(svg, new byte[]{1}, true).getHeaders().getContentDisposition().isAttachment());
        StoredBlob disguised = upload("r5", "photo.png", "text/html", "x");
        assertNull(BlobResponses.inlineType(disguised), "the declared type must match the extension");
        StoredBlob png = upload("r5", "photo.png", "image/png", "x");
        assertTrue(BlobResponses.serve(png, new byte[]{1}, true).getHeaders().getContentDisposition().isInline());
        assertTrue(BlobResponses.serve(png, new byte[]{1}, false).getHeaders().getContentDisposition().isAttachment());
    }

    @Test
    @DisplayName("With a required scan only CLEAN files are served")
    void requiredScan() {
        StoredBlob blob = upload("r6", "a.txt", "text/plain", "a");
        var strict = new BlobService(null, null, new BlobSettings("database", "", 64, 60, true, ""), tokens, List.of(policy));
        assertFalse(strict.servable(blob));
        blob.setScanStatus(ScanStatus.CLEAN);
        assertTrue(strict.servable(blob));
    }
}
