package ai.octryx.capisco.staging.service;

import org.apache.commons.compress.archivers.zip.ZipArchiveEntry;
import org.apache.commons.compress.archivers.zip.ZipArchiveOutputStream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class StagingZipTest {

    private static final Set<String> KNOWN = Set.of("pages", "datasets", "workflows");

    private static byte[] zip(Map<String, String> entries) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipArchiveOutputStream z = new ZipArchiveOutputStream(out)) {
            for (var e : entries.entrySet()) {
                z.putArchiveEntry(new ZipArchiveEntry(e.getKey()));
                z.write(e.getValue().getBytes(StandardCharsets.UTF_8));
                z.closeArchiveEntry();
            }
        }
        return out.toByteArray();
    }

    /** Names exactly as given - commons-compress would turn a backslash into a slash. */
    private static byte[] rawZip(Map<String, String> entries) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (java.util.zip.ZipOutputStream z = new java.util.zip.ZipOutputStream(out)) {
            for (var e : entries.entrySet()) {
                z.putNextEntry(new java.util.zip.ZipEntry(e.getKey()));
                z.write(e.getValue().getBytes(StandardCharsets.UTF_8));
                z.closeEntry();
            }
        }
        return out.toByteArray();
    }

    private static Map<String, String> valid() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("capisco/manifest.json", "{}");
        m.put("capisco/pages/layout/a.json", "{\"x\":1}");
        return m;
    }

    @Test
    @DisplayName("What write produces, read returns - report beside the prefix ignored")
    void roundTrip() throws Exception {
        Map<String, String> files = Map.of("manifest.json", "{}", "pages/layout/a.json", "{\"ä\":1}");
        byte[] z = StagingZip.write(files, "capisco", "{\"failed\":[]}");
        assertEquals(files, StagingZip.read(z, "capisco", KNOWN));
    }

    @Test
    @DisplayName("Zip slip: '..' anywhere in a path is refused")
    void zipSlip() throws Exception {
        for (String evil : new String[]{"capisco/../etc/passwd.json", "capisco/pages/../../x.json",
                "../capisco/pages/a.json", "capisco/./pages/a.json"}) {
            Map<String, String> m = valid();
            m.put(evil, "{}");
            var e = assertThrows(IllegalArgumentException.class, () -> StagingZip.read(rawZip(m), "capisco", KNOWN), evil);
            assertTrue(e.getMessage().contains("not allowed"), e.getMessage());
        }
    }

    @Test
    @DisplayName("Absolute, drive-letter and backslash paths are refused")
    void absolutePaths() throws Exception {
        for (String evil : new String[]{"/capisco/pages/a.json", "C:/capisco/pages/a.json", "capisco\\pages\\a.json"}) {
            Map<String, String> m = valid();
            m.put(evil, "{}");
            assertThrows(IllegalArgumentException.class, () -> StagingZip.read(rawZip(m), "capisco", KNOWN), evil);
        }
    }

    @Test
    @DisplayName("Symlinks are refused")
    void symlink() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipArchiveOutputStream z = new ZipArchiveOutputStream(out)) {
            for (var e : valid().entrySet()) {
                z.putArchiveEntry(new ZipArchiveEntry(e.getKey()));
                z.write(e.getValue().getBytes(StandardCharsets.UTF_8));
                z.closeArchiveEntry();
            }
            ZipArchiveEntry link = new ZipArchiveEntry("capisco/pages/link.json");
            link.setUnixMode(0120777);
            z.putArchiveEntry(link);
            z.write("/etc/passwd".getBytes(StandardCharsets.UTF_8));
            z.closeArchiveEntry();
        }
        var e = assertThrows(IllegalArgumentException.class, () -> StagingZip.read(out.toByteArray(), "capisco", KNOWN));
        assertTrue(e.getMessage().startsWith("Symlink"), e.getMessage());
    }

    @Test
    @DisplayName("Outside the prefix, unknown kinds, non-JSON and a missing manifest are refused")
    void shape() throws Exception {
        Map<String, String> outside = valid();
        outside.put("dags/etl.json", "{}");
        assertThrows(IllegalArgumentException.class, () -> StagingZip.read(zip(outside), "capisco", KNOWN));

        Map<String, String> unknown = valid();
        unknown.put("capisco/secrets/a.json", "{}");
        assertThrows(IllegalArgumentException.class, () -> StagingZip.read(zip(unknown), "capisco", KNOWN));

        Map<String, String> script = valid();
        script.put("capisco/pages/run.sh", "rm -rf /");
        assertThrows(IllegalArgumentException.class, () -> StagingZip.read(zip(script), "capisco", KNOWN));

        Map<String, String> noManifest = new LinkedHashMap<>(valid());
        noManifest.remove("capisco/manifest.json");
        assertThrows(IllegalArgumentException.class, () -> StagingZip.read(zip(noManifest), "capisco", KNOWN));

        assertThrows(IllegalArgumentException.class,
                () -> StagingZip.read("not a zip".getBytes(StandardCharsets.UTF_8), "capisco", KNOWN));
    }

    @Test
    @DisplayName("A ZIP bomb stops at the unpacked limit")
    void unpackedLimit() throws Exception {
        Map<String, String> m = valid();
        m.put("capisco/pages/big.json", "0".repeat((int) StagingZip.MAX_UNPACKED_BYTES + 1));
        var e = assertThrows(IllegalArgumentException.class, () -> StagingZip.read(zip(m), "capisco", KNOWN));
        assertTrue(e.getMessage().contains("exceeds"), e.getMessage());
    }
}
