package ai.octryx.capisco.staging.service;

import org.apache.commons.compress.archivers.zip.ZipArchiveEntry;
import org.apache.commons.compress.archivers.zip.ZipFile;
import org.apache.commons.compress.utils.SeekableInMemoryByteChannel;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * A staging export as a ZIP - the way configuration leaves and enters an environment that has no repository it may
 * write to. Reading is the part that needs care: the ZIP comes from a person's download folder.
 */
public final class StagingZip {

    /** Lies next to the prefix, not in it: a report about the export, not configuration. */
    public static final String REPORT = "export-report.json";

    public static final int MAX_FILES = 10_000;
    public static final long MAX_UNPACKED_BYTES = 100L * 1024 * 1024;

    private StagingZip() { }

    public static byte[] write(Map<String, String> files, String prefix, String reportJson) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out, StandardCharsets.UTF_8)) {
            for (var file : files.entrySet()) {
                zip.putNextEntry(new ZipEntry(prefix.isEmpty() ? file.getKey() : prefix + "/" + file.getKey()));
                zip.write(file.getValue().getBytes(StandardCharsets.UTF_8));
                zip.closeEntry();
            }
            if (reportJson != null) {
                zip.putNextEntry(new ZipEntry(REPORT));
                zip.write(reportJson.getBytes(StandardCharsets.UTF_8));
                zip.closeEntry();
            }
        }
        return out.toByteArray();
    }

    public static Map<String, String> read(byte[] zipBytes, String prefix, Set<String> knownTopFolders)
            throws IOException {
        String head = prefix.isEmpty() ? "" : prefix + "/";
        Map<String, String> files = new TreeMap<>();
        long unpacked = 0;
        int count = 0;
        try (ZipFile zip = ZipFile.builder().setSeekableByteChannel(new SeekableInMemoryByteChannel(zipBytes)).get()) {
            for (ZipArchiveEntry entry : Collections.list(zip.getEntries())) {
                String name = entry.getName();
                if (++count > MAX_FILES) {
                    throw new IllegalArgumentException("More than " + MAX_FILES + " entries");
                }
                // The name as stored: the library turns a backslash into a slash, and a ZIP built to slip out should
                // be refused, not repaired.
                checkName(new String(entry.getRawName(), StandardCharsets.UTF_8));
                checkName(name);
                if (entry.isUnixSymlink()) {
                    throw new IllegalArgumentException("Symlink not allowed: " + name);
                }
                if (entry.isDirectory()) continue;
                if (name.equals(REPORT)) continue;
                if (!name.startsWith(head)) {
                    throw new IllegalArgumentException("Outside of '" + prefix + "/': " + name);
                }
                String path = name.substring(head.length());
                String top = path.contains("/") ? path.substring(0, path.indexOf('/')) : path;
                if (!path.equals(PullGuard.MANIFEST) && (!path.contains("/") || !knownTopFolders.contains(top))) {
                    throw new IllegalArgumentException("Unknown kind of configuration: " + name);
                }
                if (!path.endsWith(".json")) {
                    throw new IllegalArgumentException("Only .json files are expected: " + name);
                }
                byte[] content;
                try (InputStream in = zip.getInputStream(entry)) {
                    content = readLimited(in, MAX_UNPACKED_BYTES - unpacked, name);
                }
                unpacked += content.length;
                if (files.put(path, utf8(content, name)) != null) {
                    throw new IllegalArgumentException("Entry twice: " + name);
                }
            }
        } catch (IOException e) {
            throw new IllegalArgumentException("Not a readable ZIP: " + e.getMessage(), e);
        }
        if (!files.containsKey(PullGuard.MANIFEST)) {
            throw new IllegalArgumentException("No " + head + PullGuard.MANIFEST + " - not a staging export");
        }
        return files;
    }

    static void checkName(String name) {
        if (name.isEmpty() || name.startsWith("/") || name.contains("\\") || name.indexOf('\0') >= 0
                || name.matches("^[A-Za-z]:.*")) {
            throw new IllegalArgumentException("Path not allowed: " + name);
        }
        String trimmed = name.endsWith("/") ? name.substring(0, name.length() - 1) : name;
        for (String segment : trimmed.split("/", -1)) {
            if (segment.isEmpty() || segment.equals(".") || segment.equals("..")) {
                throw new IllegalArgumentException("Path not allowed: " + name);
            }
        }
    }

    private static byte[] readLimited(InputStream in, long budget, String name) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        long total = 0;
        int n;
        while ((n = in.read(buf)) > 0) {
            total += n;
            if (total > budget) {
                throw new IllegalArgumentException("Unpacked content exceeds "
                        + (MAX_UNPACKED_BYTES / 1024 / 1024) + " MB (at " + name + ")");
            }
            out.write(buf, 0, n);
        }
        return out.toByteArray();
    }

    private static String utf8(byte[] content, String name) {
        try {
            return StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(content)).toString();
        } catch (CharacterCodingException e) {
            throw new IllegalArgumentException("Not UTF-8 text: " + name);
        }
    }
}
