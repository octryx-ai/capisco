package ai.octryx.capisco.workspace.ownership;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Finds the objects a page layout or workflow graph names, by id or by name. Works on the JSON text, so it also sees
 * keys inside JSON strings nested in the layout (escaped quotes); template expressions are left out.
 */
public final class ReferenceScanner {

    /** One named object: by numeric id when {@code byName} is false, else by its name. */
    public record Reference(OwnedKind kind, String value, boolean byName) {}

    private record Keys(OwnedKind kind, List<String> idKeys, List<String> nameKeys, List<String> mixedKeys) {}

    private static final List<Keys> LAYOUT_KEYS = List.of(
            new Keys(OwnedKind.DATASET, List.of("datasetId"), List.of("datasetName"), List.of("dataset")),
            new Keys(OwnedKind.WORKFLOW, List.of("workflowId", "startWorkflowId", "workflow_id"),
                    List.of("workflowName"), List.of("workflow")),
            new Keys(OwnedKind.MAPPING_LIST, List.of("mappingListId", "referenceListId", "suffixMappingListId",
                    "singlePointMappingListId", "groupReferenceListId", "statusMappingListId",
                    "metricMappingListId"), List.of(), List.of()),
            new Keys(OwnedKind.DATA_SOURCE, List.of("dataSourceId", "datasourceId"), List.of("datasourceName"),
                    List.of()));

    private static final Keys GRAPH_CONNECTIONS = new Keys(OwnedKind.SERVICE_CONNECTION, List.of(),
            List.of("connection", "serviceConnection"), List.of());

    private ReferenceScanner() {}

    /** References in a page layout. */
    public static Set<Reference> inLayout(String json) {
        Set<Reference> out = new LinkedHashSet<>();
        for (Keys keys : LAYOUT_KEYS) scan(json, keys, out);
        return out;
    }

    /** References in a workflow graph: like a layout, plus the service connections of HTTP nodes. */
    public static Set<Reference> inGraph(String json) {
        Set<Reference> out = inLayout(json);
        scan(json, GRAPH_CONNECTIONS, out);
        return out;
    }

    /** The keys under which a layout or graph names objects of a kind by id. */
    public static List<String> idKeys(OwnedKind kind) {
        List<String> out = new ArrayList<>();
        for (Keys keys : LAYOUT_KEYS) {
            if (keys.kind() != kind) continue;
            out.addAll(keys.idKeys());
            out.addAll(keys.mixedKeys());
        }
        return out;
    }

    /** Replaces numeric ids under the given keys (old -> new), keeping whether each was quoted. */
    public static String remap(String json, Collection<String> keys, Map<String, String> ids) {
        if (json == null || ids.isEmpty()) return json;
        String out = json;
        for (String key : keys) {
            Matcher m = pattern(key).matcher(out);
            StringBuilder sb = new StringBuilder();
            while (m.find()) {
                String value = m.group(4) != null ? m.group(4) : m.group(5);
                String fresh = value == null ? null : ids.get(value.trim());
                String replacement = fresh == null ? m.group(0)
                        : m.group(1) + (m.group(4) != null ? m.group(2) + "\"" + fresh + m.group(2) + "\"" : fresh);
                m.appendReplacement(sb, Matcher.quoteReplacement(replacement));
            }
            m.appendTail(sb);
            out = sb.toString();
        }
        return out;
    }

    private static void scan(String json, Keys keys, Set<Reference> out) {
        if (json == null || json.isEmpty()) return;
        for (String key : keys.idKeys()) values(json, key, value -> {
            if (isNumber(value)) out.add(new Reference(keys.kind(), value, false));
        });
        for (String key : keys.nameKeys()) values(json, key, value -> {
            if (!isNumber(value)) out.add(new Reference(keys.kind(), value, true));
        });
        for (String key : keys.mixedKeys()) values(json, key, value ->
                out.add(new Reference(keys.kind(), value, !isNumber(value))));
    }

    private static void values(String json, String key, java.util.function.Consumer<String> sink) {
        Matcher m = pattern(key).matcher(json);
        while (m.find()) {
            String value = m.group(4) != null ? m.group(4) : m.group(5);
            if (value == null) continue;
            value = value.trim();
            if (value.isEmpty() || value.contains("{{") || value.contains("${") || value.startsWith("/")) continue;
            sink.accept(value);
        }
    }

    private static final Map<String, Pattern> PATTERNS = new java.util.concurrent.ConcurrentHashMap<>();

    private static Pattern pattern(String key) {
        return PATTERNS.computeIfAbsent(key, k -> Pattern.compile(
                "((\\\\*)\"" + Pattern.quote(k) + "\\2\"\\s*:\\s*)(\\2\"([^\"\\\\]*)\\2\"|(\\d+))"));
    }

    private static boolean isNumber(String value) {
        return value.length() <= 18 && value.chars().allMatch(Character::isDigit);
    }
}
