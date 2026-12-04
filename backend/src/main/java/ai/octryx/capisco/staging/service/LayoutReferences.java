package ai.octryx.capisco.staging.service;

import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Local ids inside page layouts and workflow nodes (datasets, pages, lists, dialogs), translated to stable references
 * for the journey and back. An id is a fact about one database and means nothing in the next one.
 */
public final class LayoutReferences {

    /** {@code "dataset": 8} and {@code "dataset": "8"} are the same statement. */
    private static final Pattern REFERENCE =
            Pattern.compile("(\"dataset\"\\s*:\\s*)(\"[^\"]*\"|\\d+)");

    private LayoutReferences() {
    }

    /** Local id to name, for the repository. Unknown ids are left untouched. */
    public static String toNames(String layout, Map<Long, String> namesById) {
        return replace(layout, rawValue -> {
            Long id = asId(rawValue);
            if (id == null) return null;
            String name = namesById.get(id);
            return name == null ? null : quote(name);
        });
    }

    /** Name to local id, for this environment. Unknown names are left untouched. */
    public static String toIds(String layout, Map<String, Long> idsByName) {
        return replace(layout, rawValue -> {
            if (asId(rawValue) != null) return null;      // already an id: leave it alone
            String name = unquote(rawValue);
            if (name == null) return null;
            Long id = idsByName.get(name);
            return id == null ? null : quote(String.valueOf(id));
        });
    }

    /**
     * Names that a layout points at but this environment does not have. Reported rather than guessed at: a tile whose
     * dataset is missing has to be visible in the import result, not silently left pointing at a name.
     */
    public static java.util.Set<String> missingNames(String layout, Map<String, Long> idsByName) {
        java.util.Set<String> missing = new java.util.TreeSet<>();
        if (layout == null) return missing;
        Matcher m = REFERENCE.matcher(layout);
        while (m.find()) {
            String rawValue = m.group(2);
            if (asId(rawValue) != null) continue;
            String name = unquote(rawValue);
            if (name != null && !name.isBlank() && !idsByName.containsKey(name)) missing.add(name);
        }
        return missing;
    }

    // ---- Reference lists (mapping lists) ------------------------------------

    /**
     * {@code "mappingListId": "44"}, {@code referenceListId}, {@code suffixMappingListId}, {@code
     * singlePointMappingListId}, {@code groupReferenceListId}, {@code statusMappingListId} and
     * {@code metricMappingListId} all refer to the same reference-list registry. They also occur
     * inside a widget's fields JSON, itself a string inside the layout, so the quotes come escaped
     * ({@code \"mappingListId\": \"44\"}), once or twice.
     */
    private static final Pattern MAPPING =
            Pattern.compile(
                    "((\\\\*)\"(?:mappingListId|referenceListId|suffixMappingListId|singlePointMappingListId|gr"
                            + "oupReferenceListId|statusMappingListId|metricMappingListId)\\2\"\\s*:\\s*)(\\2\"([^\"\\\\]"
                            + "*)\\2\"|(\\d+))");

    /**
     * The same treatment for any key that holds a local database id: page links (pageId), page-query datasets
     * (datasetId), action dialogs (requestDialogId / responseDialogId), a workflow node's data source (dataSourceId).
     * Out: the id becomes the stable reference (uuid or name); in: the reference becomes this environment's id.
     */
    private static Pattern keyPattern(String key) {
        return Pattern.compile(
                "((\\\\*)\""
                        + Pattern.quote(key)
                        + "\\2\"\\s*:\\s*)(\\2\"([^\"\\\\]*)\\2\"|(\\d+))");
    }

    /**
     * Keys that name an App Builder page by its local id, such as a widget's links to its detail or overview page.
     * They travel as the page's uuid, like {@code pageId}, and come back as strings ("42").
     */
    public static final java.util.List<String> PAGE_KEYS = java.util.List.of(
            "detailPageId", "modelsPageId", "overviewPageId", "publishPageId",
            // A button's "open page" target: a bare page id ("666") or a route ("/orders/overview"). Only the id is
            // translated, a route stays as written.
            "navigateTo");

    /**
     * Keys that name a workflow by its local id: an action's or form's workflow ({@code workflowId}), a widget's
     * start workflow ({@code startWorkflowId}) and a provider parameter ({@code workflow_id}). They travel as the
     * workflow's uuid.
     */
    public static final java.util.List<String> WORKFLOW_KEYS = java.util.List.of(
            "workflowId", "startWorkflowId", "workflow_id");

    /** {@link #idsToStable} for several keys pointing into the same registry. */
    public static String idsToStable(String json, java.util.Collection<String> keys, Map<Long, String> stableById) {
        String out = json;
        for (String key : keys) out = idsToStable(out, key, stableById);
        return out;
    }

    /** {@link #stableToIds} for several keys pointing into the same registry. */
    public static String stableToIds(String json, java.util.Collection<String> keys, Map<String, Long> idByStable,
                                     boolean asNumber) {
        String out = json;
        for (String key : keys) out = stableToIds(out, key, idByStable, asNumber);
        return out;
    }

    // ---- Page paths (/appbuilder/<page>/view) ------------------------------

    /**
     * A page route: {@code /appbuilder/42/view}, {@code /appbuilder/42/edit}, {@code /appbuilder/42/view?tenant_id=7}
     * or just {@code /appbuilder/42}. Menu entries, an application's start path and a layout's navigation carry them,
     * and the number is the page's local id - a menu imported verbatim opened whichever page carried that number in
     * the target.
     */
    private static final Pattern APPBUILDER_ID =
            Pattern.compile("(/appbuilder/)(\\d{1,18})(?=[/?#\"\\\\]|$)");

    private static final Pattern APPBUILDER_UUID =
            Pattern.compile(
                    "(/appbuilder/)([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(?=[/?#\"\\\\]|$)");

    /** Does the text still route to a page by a local id? Used by {@link IdLeakCheck}. */
    public static boolean hasAppbuilderPageId(String text) {
        return text != null && APPBUILDER_ID.matcher(text).find();
    }

    /** Page routes by local id to routes by page uuid. Unknown ids stay as they are. */
    public static String appbuilderPathsToUuids(String text, Map<Long, String> uuidById) {
        return replacePath(
                text,
                APPBUILDER_ID,
                value -> {
                    String uuid = uuidById.get(Long.valueOf(value));
                    return uuid == null || !APPBUILDER_UUID.matcher("/appbuilder/" + uuid).matches()
                            ? null
                            : uuid;
                });
    }

    /** Page routes by uuid back to this environment's id. Unknown uuids and numbers (older exports) stay. */
    public static String appbuilderPathsToIds(String text, Map<String, Long> idByUuid) {
        return replacePath(text, APPBUILDER_UUID, value -> {
            Long id = idByUuid.get(value);
            if (id == null) id = idByUuid.get(value.toLowerCase(java.util.Locale.ROOT));
            return id == null ? null : String.valueOf(id);
        });
    }

    /** Page uuids a text routes to that this environment does not have. */
    public static java.util.Set<String> unknownAppbuilderPages(String text, Map<String, Long> idByUuid) {
        java.util.Set<String> out = new java.util.TreeSet<>();
        if (text == null) return out;
        Matcher m = APPBUILDER_UUID.matcher(text);
        while (m.find()) {
            String v = m.group(2);
            if (!idByUuid.containsKey(v) && !idByUuid.containsKey(v.toLowerCase(java.util.Locale.ROOT))) out.add(v);
        }
        return out;
    }

    private static String replacePath(String text, Pattern pattern, java.util.function.UnaryOperator<String> replacement) {
        if (text == null || text.isEmpty()) return text;
        Matcher m = pattern.matcher(text);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            String fresh = replacement.apply(m.group(2));
            m.appendReplacement(out, Matcher.quoteReplacement(m.group(1) + (fresh == null ? m.group(2) : fresh)));
        }
        m.appendTail(out);
        return out.toString();
    }

    public static String idsToStable(String json, String key, Map<Long, String> stableById) {
        return replaceKey(json, key, (value, esc) -> {
            Long id = asNumber(value);
            if (id == null) return null;
            String stable = stableById.get(id);
            // uuids and plain names only: anything needing escapes stays a number
            if (stable == null || stable.contains("\"") || stable.contains("\\")) return null;
            return esc + "\"" + stable + esc + "\"";
        });
    }

    /**
     * dialog ids, dataSourceId) rather than a string (datasetId) - it comes back in the same form, so nothing reading
     * it notices.
     */
    public static String stableToIds(String json, String key, Map<String, Long> idByStable, boolean asNumber) {
        return replaceKey(json, key, (value, esc) -> {
            if (value == null || asNumber(value) != null) return null;
            Long id = idByStable.get(value);
            if (id == null) return null;
            return asNumber ? String.valueOf(id) : esc + "\"" + id + esc + "\"";
        });
    }

    /** Values under {@code key} that point at nothing here (unknown reference or id). */
    public static java.util.Set<String> brokenKey(String json, String key, Map<String, Long> idByStable,
                                                  java.util.Set<Long> existingIds) {
        java.util.Set<String> out = new java.util.TreeSet<>();
        if (json == null) return out;
        Matcher m = keyPattern(key).matcher(json);
        while (m.find()) {
            String value = m.group(4) != null ? m.group(4) : m.group(5);
            if (value == null || value.isBlank() || value.startsWith("/"))
                continue; // a route, not a reference
            Long id = asNumber(value);
            if (id != null ? !existingIds.contains(id) : !idByStable.containsKey(value)) out.add(value);
        }
        return out;
    }

    private static String replaceKey(String json, String key, MappingReplacement replacement) {
        if (json == null || json.isEmpty()) return json;
        Matcher m = keyPattern(key).matcher(json);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            String value = m.group(4) != null ? m.group(4) : m.group(5);
            String fresh = replacement.replacementFor(value, m.group(2));
            m.appendReplacement(out, Matcher.quoteReplacement(m.group(1) + (fresh == null ? m.group(3) : fresh)));
        }
        m.appendTail(out);
        return out.toString();
    }

    /** Local list id to uuid, for the repository. Unknown ids stay as they are. */
    public static String mappingToUuids(String layout, Map<Long, String> uuidById) {
        return replaceMapping(layout, (value, esc) -> {
            Long id = asNumber(value);
            if (id == null) return null;
            String uuid = uuidById.get(id);
            return uuid == null ? null : esc + "\"" + uuid + esc + "\"";
        });
    }

    /** Uuid to local list id, for this environment. Numbers (older exports) stay. */
    public static String mappingToIds(String layout, Map<String, Long> idByUuid) {
        return replaceMapping(layout, (value, esc) -> {
            if (asNumber(value) != null) return null;
            Long id = idByUuid.get(value);
            return id == null ? null : esc + "\"" + id + esc + "\"";
        });
    }

    /**
     * References that point at no list: a uuid this environment does not have, or a number with no list behind it.
     * Such a column shows raw codes - or, worse, another list's texts and icons - so it has to be reported.
     */
    public static java.util.Set<String> brokenMappings(String layout, Map<String, Long> idByUuid,
                                                       java.util.Set<Long> existingIds) {
        java.util.Set<String> out = new java.util.TreeSet<>();
        if (layout == null) return out;
        Matcher m = MAPPING.matcher(layout);
        while (m.find()) {
            String value = m.group(4) != null ? m.group(4) : m.group(5);
            if (value == null || value.isBlank() || value.startsWith("/"))
                continue; // a route, not a reference
            Long id = asNumber(value);
            if (id != null ? !existingIds.contains(id) : !idByUuid.containsKey(value)) out.add(value);
        }
        return out;
    }

    private interface MappingReplacement {
        /** The new literal (with its escaping), or null to keep what is there. */
        String replacementFor(String value, String escape);
    }

    private static String replaceMapping(String layout, MappingReplacement replacement) {
        if (layout == null || layout.isEmpty()) return layout;
        Matcher m = MAPPING.matcher(layout);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            String value = m.group(4) != null ? m.group(4) : m.group(5);
            String fresh = replacement.replacementFor(value, m.group(2));
            m.appendReplacement(out, Matcher.quoteReplacement(m.group(1) + (fresh == null ? m.group(3) : fresh)));
        }
        m.appendTail(out);
        return out.toString();
    }

    private static Long asNumber(String value) {
        if (value == null || !value.matches("\\d{1,18}")) return null;
        return Long.valueOf(value);
    }

    private interface Replacement {
        /** The new literal, or null to keep what is there. */
        String replacementFor(String rawValue);
    }

    private static String replace(String layout, Replacement replacement) {
        if (layout == null || layout.isEmpty()) return layout;
        Matcher m = REFERENCE.matcher(layout);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            String fresh = replacement.replacementFor(m.group(2));
            m.appendReplacement(out, Matcher.quoteReplacement(m.group(1) + (fresh == null ? m.group(2) : fresh)));
        }
        m.appendTail(out);
        return out.toString();
    }

    private static Long asId(String rawValue) {
        String raw = unquote(rawValue);
        if (raw == null) raw = rawValue;
        try {
            return raw.isBlank() ? null : Long.valueOf(raw.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String unquote(String rawValue) {
        if (rawValue == null || rawValue.length() < 2) return null;
        if (rawValue.charAt(0) != '"' || rawValue.charAt(rawValue.length() - 1) != '"') return null;
        return rawValue.substring(1, rawValue.length() - 1);
    }

    private static String quote(String rawValue) {
        return '"' + rawValue.replace("\\", "\\\\").replace("\"", "\\\"") + '"';
    }
}
