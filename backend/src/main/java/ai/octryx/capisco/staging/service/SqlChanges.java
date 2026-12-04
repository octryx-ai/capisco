package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.*;
import java.util.regex.Pattern;

/**
 * The SQL that an import would change, as line diffs - what a reviewer wants to see before replacing a tuned query,
 * and what "changed: layout" does not tell. SQL is found by looking, not by knowing the formats: every string in the
 * file (layouts are JSON inside a JSON string, so those are opened too) that reads like a statement, compared by its
 * position in the document.
 */
public final class SqlChanges {

    private static final Pattern SQL = Pattern.compile("(?is)^\\s*(--[^\\n]*\\n\\s*)*(select|with)\\b.*\\bfrom\\b.*");
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final int MAX_CHANGES = 200;

    public record Change(String file, String location, String diff) { }

    private SqlChanges() { }

    public static List<Change> between(Map<String, String> current, Map<String, String> incoming) {
        List<Change> out = new ArrayList<>();
        Set<String> paths = new TreeSet<>(incoming.keySet());
        paths.addAll(current.keySet());
        for (String path : paths) {
            if (path.equals(PullGuard.MANIFEST)) continue;
            String before = current.get(path);
            String after = incoming.get(path);
            if (Objects.equals(before, after)) continue;
            Map<String, String> a = statements(before);
            Map<String, String> b = statements(after);
            Set<String> locations = new TreeSet<>(a.keySet());
            locations.addAll(b.keySet());
            for (String loc : locations) {
                String x = a.getOrDefault(loc, "");
                String y = b.getOrDefault(loc, "");
                if (x.equals(y)) continue;
                out.add(new Change(path, loc, diff(x, y)));
                if (out.size() >= MAX_CHANGES) return out;
            }
        }
        return out;
    }

    static Map<String, String> statements(String json) {
        Map<String, String> out = new TreeMap<>();
        if (json == null) return out;
        try {
            collect(MAPPER.readTree(json), "", out);
        } catch (Exception e) {
            // not JSON: nothing to show, the regular diff still names the file
        }
        return out;
    }

    private static void collect(JsonNode node, String at, Map<String, String> out) {
        if (node.isObject()) {
            node.properties().forEach(e -> collect(e.getValue(), at + "/" + e.getKey(), out));
        } else if (node.isArray()) {
            for (int i = 0; i < node.size(); i++) {
                JsonNode child = node.get(i);
                String key = child.hasNonNull("id") ? "[" + child.get("id").asText() + "]" : "[" + i + "]";
                collect(child, at + key, out);
            }
        } else if (node.isTextual()) {
            String s = node.asText();
            String t = s.stripLeading();
            if (t.startsWith("{") || t.startsWith("[")) {
                try {
                    collect(MAPPER.readTree(s), at + "#", out);
                    return;
                } catch (Exception ignored) {
                    // a string that merely starts like JSON
                }
            }
            if (SQL.matcher(s).matches()) out.put(at, s);
        }
    }

    /**
     * A line diff ("-" before, "+" after, " " both) via LCS, cut to the changed lines with two lines of context - a
     * 300-line query with one changed join should read as that join.
     */
    static String diff(String before, String after) {
        String[] a = before.isEmpty() ? new String[0] : before.split("\n", -1);
        String[] b = after.isEmpty() ? new String[0] : after.split("\n", -1);
        int[][] lcs = new int[a.length + 1][b.length + 1];
        for (int i = a.length - 1; i >= 0; i--)
            for (int j = b.length - 1; j >= 0; j--)
                lcs[i][j] = a[i].equals(b[j]) ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
        List<String> lines = new ArrayList<>();
        int i = 0, j = 0;
        while (i < a.length || j < b.length) {
            if (i < a.length && j < b.length && a[i].equals(b[j])) {
                lines.add("  " + a[i]); i++; j++;
            } else if (j < b.length && (i == a.length || lcs[i][j + 1] > lcs[i + 1][j])) {
                lines.add("+ " + b[j]); j++;
            } else {
                lines.add("- " + a[i]); i++;
            }
        }
        boolean[] keep = new boolean[lines.size()];
        for (int k = 0; k < lines.size(); k++) {
            if (lines.get(k).startsWith("  ")) continue;
            for (int c = Math.max(0, k - 2); c <= Math.min(lines.size() - 1, k + 2); c++) keep[c] = true;
        }
        StringBuilder sb = new StringBuilder();
        boolean gap = false;
        for (int k = 0; k < lines.size(); k++) {
            if (keep[k]) {
                if (gap) sb.append("...\n");
                sb.append(lines.get(k)).append('\n');
                gap = false;
            } else {
                gap = true;
            }
        }
        if (gap) sb.append("...\n");
        return sb.toString();
    }
}
