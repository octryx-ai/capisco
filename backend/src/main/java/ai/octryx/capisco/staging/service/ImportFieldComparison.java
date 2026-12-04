package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Field-by-field comparison of a file with its row here: columns, references, attachments, texts. */
final class ImportFieldComparison {

    private final ImportDb db;
    private final ImportRun run;

    ImportFieldComparison(ImportDb db, ImportRun run) {
        this.db = db;
        this.run = run;
    }

    /**
     * Compare references: the file carries a name, the table an id. The comparison therefore runs over the id
     * resolved here - otherwise every synchronisation would report a difference that does not exist.
     */
    List<String> compareReferences(ImportKind importKind, Long id, JsonNode content) {
        List<String> differing = new ArrayList<>();
        for (Reference v : importKind.references()) {
            if (!content.has(v.key())) continue;
            Long remote = db.firstId(v.sql(), text(content, v.key()));
            // The lookups below are Map.of() outside a comparison (the import itself), and Map.of().get(null) throws:
            // a top-level menu entry ("parentUuid": null) failed with a bare NullPointerException and was skipped. A
            // null reference has nothing to look up.
            String reference = text(content, v.key());
            if (remote == null && reference != null && v.key().equals("datasourceName")) {
                // The source under its new name - found here by its uuid.
                remote = run.renamedSources.get().get(reference);
            }
            if (remote == null && reference != null && v.key().equals("datasetName")) {
                remote = run.renamedDatasets.get().get(reference);
            }
            if (remote == null && reference != null && v.key().equals("parentUuid") && "menu_items".equals(importKind.table())) {
                // A parent recognised as the repository's still carries this installation's uuid.
                remote = run.adoptedMenus.get().get(reference);
            }
            try {
                Object local = db.em()
                        .createNativeQuery("SELECT " + v.column() + " FROM " + importKind.table() + " WHERE id = :id")
                        .setParameter("id", id).getSingleResult();
                Long da = local == null ? null : ((Number) local).longValue();
                if (!Objects.equals(da, remote)) {
                    differing.add(v.key() + ": -> " + shorten(text(content, v.key()))
                            + (remote == null ? " (not found here)" : ""));
                }
            } catch (Exception ignored) {
                // No field, no difference - see compareFields().
            }
        }
        return differing;
    }

    /**
     * What hangs on the object and still belongs to it: the entries of a mapping list, the roles of a menu item.
     * Compared as a whole - with three thousand entries nobody is interested in which one, only THAT.
     */
    List<String> compareAttachments(String area, Long id, JsonNode content) {
        List<String> differing = new ArrayList<>();
        if (area.equals("mapping-lists") && content.has("items")) {
            long local = db.countWhere("mapping_items", "mapping_list_id", id);
            int remote = content.get("items").size();
            if (local != remote || !entriesEqual(id, content.get("items"))) {
                differing.add("items: " + local + " -> " + remote);
            }
        }
        if (area.equals("list-definitions")) {
            /*
             * Counted and compared, so a column added at the source or a release taken away shows up in the diff.
             * Without this a list would read as unchanged while the thing that decides who sees it had moved.
             */
            long columnsHere = db.countWhere("listmanager_column_definitions", "list_definition_id", id);
            int columnsThere = content.has("columns") ? content.get("columns").size() : 0;
            if (columnsHere != columnsThere) {
                differing.add("columns: " + columnsHere + " -> " + columnsThere);
            }
            long releasesHere = db.countWhere("listmanager_list_availability", "list_definition_id", id);
            int releasesThere = content.has("releases") ? content.get("releases").size() : 0;
            if (releasesHere != releasesThere) {
                differing.add("releases: " + releasesHere + " -> " + releasesThere);
            }
        }
        if (area.equals("applications") && content.has("roles")) {
            Set<String> local = new TreeSet<>(db.rolesOf("application_roles", "application_id", id));
            Set<String> remote = new TreeSet<>();
            content.get("roles").forEach(n -> remote.add(n.asText()));
            if (!local.equals(remote)) {
                differing.add("roles: " + (local.isEmpty() ? "(everyone)" : String.join(",", local))
                        + " -> " + (remote.isEmpty() ? "(everyone)" : String.join(",", remote)));
            }
        }
        // Only when the file says, as for applications: a file without "roles" (an older export, a module's own
        // section) keeps the roles here. Reading it as "no roles" cleared them - and a menu entry without roles is
        // open to more people, not fewer.
        if (area.equals("menu") && content.has("roles")) {
            Set<String> local = new TreeSet<>(db.rolesToMenu(id));
            Set<String> remote = new TreeSet<>();
            content.get("roles").forEach(n -> remote.add(n.asText()));
            if (!local.equals(remote)) {
                differing.add("roles: " + (local.isEmpty() ? "(none)" : String.join(",", local))
                        + " -> " + (remote.isEmpty() ? "(none)" : String.join(",", remote)));
            }
        }
        return differing;
    }

    boolean entriesEqual(Long listId, JsonNode entries) {
        Set<String> local = new TreeSet<>();
        for (Object[] z : db.entriesHere(listId)) {
            // NOT String.valueOf: a NULL would become "null", and the list would count as changed forever.
            local.add(shortForm(textOf(z[0]), textOf(z[1]), textOf(z[2])));
        }
        Set<String> remote = new TreeSet<>();
        for (JsonNode n : entries) {
            remote.add(shortForm(text(n, "sourceValue"), text(n, "displayValue"), text(n, "textValue")));
        }
        return local.equals(remote);
    }

    /** Like {@link #compareFields}, but without an ImportKind: field name -> column name. */
    List<String> compareColumns(String table, Long id, JsonNode content,
                                            Map<String, String> fieldToColumn) {
        List<String> differing = new ArrayList<>();
        for (var e : new TreeMap<>(fieldToColumn).entrySet()) {
            if (!content.has(e.getKey())) continue;
            try {
                Object local = db.em()
                        .createNativeQuery("SELECT " + e.getValue() + " FROM " + table + " WHERE id = :id")
                        .setParameter("id", id).getSingleResult();
                String da = local == null ? null : String.valueOf(local);
                String remote = text(content, e.getKey());
                if (!Objects.equals(normal(da), normal(remote))) {
                    differing.add(e.getKey() + ": " + shorten(da) + " -> " + shorten(remote));
                }
            } catch (Exception ignored) {
                // The column does not exist here - a schema difference, not content.
            }
        }
        return differing;
    }

    /**
     * One block of translations (one namespace, one language) against the local one. What gets reported are NUMBERS,
     * not keys: with two hundred texts nobody wants to read two hundred lines, they want to know whether and how much
     * moved.
     */
    List<String> compareTranslations(JsonNode content, boolean mirror) {
        String area = text(content, "namespace");
        String language = text(content, "languageCode");
        JsonNode entries = content.get("entries");
        if (area == null || language == null || entries == null) return List.of();

        Map<String, String> local = translationsHere(area, language);
        int fresh = 0, changed = 0;
        Set<String> keyThere = new HashSet<>();
        var names = entries.fieldNames();
        while (names.hasNext()) {
            String k = names.next();
            keyThere.add(k);
            String value = text(entries, k);
            if (!local.containsKey(k)) fresh++;
            else if (!Objects.equals(normal(local.get(k)), normal(value))) changed++;
        }
        int dropped = 0;
        for (String k : local.keySet()) if (!keyThere.contains(k)) dropped++;
        if (content.has("manual") && !keyList(content, "manual").equals(manualHere(area, language))) changed++;

        List<String> differing = new ArrayList<>();
        if (fresh > 0) differing.add("added: " + fresh);
        if (changed > 0) differing.add("changed: " + changed);
        // Only a mirror removes: without it an import adds and updates, as the UI promises - and the keys a newer
        // release seeds at startup survive a pull of a repository that does not have them yet.
        if (mirror && dropped > 0) differing.add("removed here: " + dropped);
        return differing;
    }

    @SuppressWarnings("unchecked")
    Set<String> manualHere(String area, String language) {
        Set<String> keys = new HashSet<>();
        try {
            for (Object k : db.em().createNativeQuery("SELECT translation_key FROM translation_entries "
                    + "WHERE namespace = :n AND language_code = :s AND status = 'manual'")
                    .setParameter("n", area).setParameter("s", language).getResultList()) keys.add(String.valueOf(k));
        } catch (Exception noColumn) {
            // Before the status column exists there is nothing manual.
        }
        return keys;
    }

    @SuppressWarnings("unchecked")
    Map<String, String> translationsHere(String area, String language) {
        Map<String, String> present = new HashMap<>();
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT translation_key, translation_value FROM translation_entries "
                            + "WHERE namespace = :n AND language_code = :s")
                    .setParameter("n", area).setParameter("s", language).getResultList()) {
                present.put(String.valueOf(z[0]), z[1] == null ? null : String.valueOf(z[1]));
            }
        } catch (Exception ignored) {
            // Without a table there is nothing to compare.
        }
        return present;
    }

    /**
     * Compare the settings of a connection. Only what stands in the file is compared - and only what is a setting
     * stands there.
     */
    List<String> compareConnectionFields(String table, Long id, JsonNode content) {
        List<String> differing = new ArrayList<>();
        content.fieldNames().forEachRemaining(field -> {
            if (field.startsWith("_") || field.equals("name") || !travels(content, field)) return;
            String column = COLUMNS_CONNECTION.get(field);
            if (column == null) return;
            try {
                Object local = db.em()
                        .createNativeQuery("SELECT " + column + " FROM " + table + " WHERE id = :id")
                        .setParameter("id", id).getSingleResult();
                String da = local == null ? null : String.valueOf(local);
                String remote = text(content, field);
                if (!Objects.equals(comparable(field, da), comparable(field, remote))) {
                    differing.add(field + ": " + shorten(da) + " -> " + shorten(remote));
                }
            } catch (Exception ignored) {
                // The column does not exist here - not a difference, a schema difference.
            }
        });
        return differing;
    }

    /** Which fields need a value of their own in the target environment. */
    List<String> openFields(JsonNode content) {
        List<String> pending = new ArrayList<>();
        if (content.has("_needsValueHere")) {
            content.get("_needsValueHere").forEach(n -> pending.add(n.asText() + ": (needs a value here)"));
        }
        for (String v : missingVariables(content)) pending.add("variable " + v + ": (not set here)");
        return pending;
    }

    /** ${NAME} in the file for which there is no value here yet. */
    List<String> missingVariables(JsonNode content) {
        Set<String> names = new LinkedHashSet<>();
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("\\$\\{([A-Za-z0-9_.\\-]+)}").matcher(content.toString());
        while (m.find()) names.add(m.group(1));
        List<String> pending = new ArrayList<>();
        for (String n : names) if (!db.assignedVariable(n)) pending.add(n);
        return pending;
    }

    /** Which fields differ - that is the question before the button. */
    List<String> compareFields(ImportKind importKind, Long id, JsonNode content) {
        List<String> differing = new ArrayList<>();
        for (String field : importKind.fields()) {
            // An entry recognised as the repository's takes its uuid over: that is the recognition, not a change of
            // content (see menuAdoptions).
            if (field.equals(importKind.idField()) && "menu_items".equals(importKind.table())
                    && text(content, field) != null && run.adoptedMenus.get().containsKey(text(content, field))) continue;
            try {
                Object local = db.em()
                        .createNativeQuery("SELECT " + field
                                + (JSON_COLUMNS.contains(importKind.table() + "." + field) ? "::text" : "")
                                + " FROM " + importKind.table() + " WHERE id = :id")
                        .setParameter("id", id).getSingleResult();
                Object localValue = db.localValue(importKind, content, field);
                String remote = localValue == null ? null : String.valueOf(localValue);
                String da = local == null ? null : String.valueOf(local);
                if (!Objects.equals(normal(da), normal(remote))) {
                    differing.add(field + ": " + shorten(da) + " -> " + shorten(remote));
                }
            } catch (Exception ignored) {
                // A field that does not exist here is not a difference - it is a schema difference, and no
                // synchronisation resolves that.
            }
        }
        return differing;
    }
}
