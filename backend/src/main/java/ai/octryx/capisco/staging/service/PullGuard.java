package ai.octryx.capisco.staging.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;

/**
 * Which local changes a pull would overwrite. A file counts as changed here when it differs from the baseline taken
 * after the last pull; one that no longer exists here is only created again, so it is never a conflict.
 */
public final class PullGuard {

    static final String MANIFEST = "manifest.json";

    private PullGuard() { }

    public static Map<String, String> hashes(Map<String, String> files) {
        Map<String, String> out = new TreeMap<>();
        files.forEach((path, content) -> {
            if (!MANIFEST.equals(path)) out.put(path, sha256(content));
        });
        return out;
    }

    public static List<String> conflicts(Map<String, String> baseline, Map<String, String> current,
                                         Map<String, String> incoming, boolean mirror) {
        Set<String> paths = new TreeSet<>(current.keySet());
        paths.addAll(incoming.keySet());
        if (baseline != null) paths.addAll(baseline.keySet());
        paths.remove(MANIFEST);
        List<String> out = new ArrayList<>();
        for (String path : paths) {
            String here = current.get(path);
            String there = incoming.get(path);
            if (Objects.equals(here, there)) continue;      // the pull changes nothing here
            if (there == null && !mirror) continue;         // without mirror nothing is deleted
            if (here == null) continue;                     // gone here: the pull only creates it again
            boolean changedHere = baseline == null || !Objects.equals(here, baseline.get(path));
            if (changedHere) out.add(path);
        }
        return out;
    }

    public static String sha256(String s) {
        return sha256(s.getBytes(StandardCharsets.UTF_8));
    }

    public static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
