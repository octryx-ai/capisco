package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Imports languages, glossaries, translation namespaces and translation blocks. */
final class ImportTexts {

    private final ImportDb db;
    private final ImportFieldComparison fields;
    private final ImportRun run;

    ImportTexts(ImportDb db, ImportFieldComparison fields, ImportRun run) {
        this.db = db;
        this.fields = fields;
        this.run = run;
    }

    /** Register a language - without it its text could not be selected. */
    String language(JsonNode content) {
        String code = text(content, "languageCode");
        if (code == null) return "skipped";
        Long id = db.firstId("SELECT id FROM languages WHERE language_code = :w", code);
        if (id == null) {
            db.em().createNativeQuery("INSERT INTO languages "
                            + "(language_code, language_name, is_active, is_default, created_at) "
                            + "VALUES (:c, :n, :a, :d, now())")
                    .setParameter("c", code)
                    .setParameter("n", text(content, "languageName"))
                    .setParameter("a", flag(content, "isActive", true))
                    .setParameter("d", flag(content, "isDefault", false))
                    .executeUpdate();
            glossary(code, content);
            return "created";
        }
        boolean glossaryChanged = glossary(code, content);
        if (fields.compareColumns("languages", id, content, COLUMNS_LANGUAGE).isEmpty()) {
            return glossaryChanged ? "changed" : "unchanged";
        }
        db.em().createNativeQuery("UPDATE languages SET language_name = :n, is_active = :a, "
                        + "is_default = :d, updated_at = now() WHERE id = :id")
                .setParameter("n", text(content, "languageName"))
                .setParameter("a", flag(content, "isActive", true))
                .setParameter("d", flag(content, "isDefault", false))
                .setParameter("id", id).executeUpdate();
        return "changed";
    }

    /**
     * The glossary of a language (field "glossary" of its file: term -> translation). The file is the truth: terms
     * missing there are removed here.
     */
    @SuppressWarnings("unchecked")
    boolean glossary(String language, JsonNode content) {
        JsonNode terms = content.get("glossary");
        if (terms == null || !terms.isObject()) return false;
        Map<String, String> here = new HashMap<>();
        for (Object[] g : (List<Object[]>) db.em().createNativeQuery(
                "SELECT term, translation FROM translation_glossary WHERE language_code = :l")
                .setParameter("l", language).getResultList()) {
            here.put(String.valueOf(g[0]), String.valueOf(g[1]));
        }
        Map<String, String> there = new HashMap<>();
        terms.fields().forEachRemaining(t -> there.put(t.getKey(), t.getValue().asText()));
        if (here.equals(there)) return false;
        db.em().createNativeQuery("DELETE FROM translation_glossary WHERE language_code = :l")
                .setParameter("l", language).executeUpdate();
        for (var t : there.entrySet()) {
            db.em().createNativeQuery("INSERT INTO translation_glossary (term, language_code, translation) "
                            + "VALUES (:t, :l, :x)")
                    .setParameter("t", t.getKey()).setParameter("l", language).setParameter("x", t.getValue())
                    .executeUpdate();
        }
        return true;
    }

    /**
     * A translation namespace. {@code isPublic} decides whether its texts are already delivered before login - which
     * is why this field is aligned and not only set on creation.
     */
    String translationArea(JsonNode content) {
        String key = text(content, "namespaceKey");
        if (key == null) return "skipped";
        Long id = db.firstId("SELECT id FROM translation_namespaces WHERE namespace_key = :w", key);
        if (id == null) {
            db.em().createNativeQuery("INSERT INTO translation_namespaces "
                            + "(namespace_key, display_name, description, is_public, is_active, created_at) "
                            + "VALUES (:k, :n, :b, :p, :a, now())")
                    .setParameter("k", key)
                    .setParameter("n", text(content, "displayName"))
                    .setParameter("b", text(content, "description"))
                    .setParameter("p", flag(content, "isPublic", false))
                    .setParameter("a", flag(content, "isActive", true))
                    .executeUpdate();
            return "created";
        }
        if (fields.compareColumns("translation_namespaces", id, content, COLUMNS_AREA).isEmpty()) {
            return "unchanged";
        }
        db.em().createNativeQuery("UPDATE translation_namespaces SET display_name = :n, "
                        + "description = :b, is_public = :p, is_active = :a, updated_at = now() "
                        + "WHERE id = :id")
                .setParameter("n", text(content, "displayName"))
                .setParameter("b", text(content, "description"))
                .setParameter("p", flag(content, "isPublic", false))
                .setParameter("a", flag(content, "isActive", true))
                .setParameter("id", id).executeUpdate();
        return "changed";
    }

    /**
     * The texts of a namespace in one language. The whole block is REPLACED, as with the entries of a mapping list
     * and for the same reason: if it were only merged, a key deleted at the source would stay here forever, and
     * nobody could ever get rid of a text again.
     */
    String translations(JsonNode content) {
        String area = text(content, "namespace");
        String language = text(content, "languageCode");
        JsonNode entries = content.get("entries");
        if (area == null || language == null || entries == null) return "skipped";

        boolean fresh = fields.translationsHere(area, language).isEmpty();
        if (fields.compareTranslations(content, run.mirrorRun).isEmpty()) return "unchanged";

        if (run.mirrorRun) {
            db.em().createNativeQuery("DELETE FROM translation_entries "
                            + "WHERE namespace = :n AND language_code = :s")
                    .setParameter("n", area).setParameter("s", language).executeUpdate();
        }
        Set<String> manual = keyList(content, "manual");
        Set<String> outdated = keyList(content, "outdated");
        boolean english = "en".equals(language);
        var names = entries.fieldNames();
        while (names.hasNext()) {
            String key = names.next();
            db.em().createNativeQuery("DELETE FROM translation_entries "
                            + "WHERE language_code = :s AND translation_key = :k")
                    .setParameter("s", language).setParameter("k", key).executeUpdate();
            // Status as in the source environment; the fingerprint follows after the run (see sourceHashes), an
            // outdated entry keeps a marker that never equals a real one.
            db.em().createNativeQuery("INSERT INTO translation_entries "
                            + "(language_code, namespace, translation_key, translation_value, status, source_hash, "
                            + "updated_by, created_at, updated_at) VALUES (:s, :n, :k, :v, :st, :h, 'staging', now(), now())")
                    .setParameter("s", language).setParameter("n", area)
                    .setParameter("k", key)
                    .setParameter("v", text(entries, key))
                    .setParameter("st", manual.contains(key) ? "manual" : english ? "source" : "machine")
                    .setParameter("h", !english && outdated.contains(key) ? "outdated" : null)
                    .executeUpdate();
        }
        return fresh ? "created" : "changed";
    }

    /**
     * Fingerprints of imported translations: the English text each one belongs to, computed here after all files are
     * in (the files come in path order, so a language can arrive before English).
     */
    @SuppressWarnings("unchecked")
    void sourceHashes() {
        Map<String, String> english = new HashMap<>();
        for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                "SELECT translation_key, translation_value FROM translation_entries WHERE language_code = 'en'").getResultList()) {
            english.put(String.valueOf(z[0]), ai.octryx.capisco.i18n.model.TranslationStatus.hash(
                    z[1] == null ? "" : String.valueOf(z[1])));
        }
        for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                "SELECT id, translation_key FROM translation_entries WHERE language_code <> 'en' AND source_hash IS NULL")
                .getResultList()) {
            String hash = english.get(String.valueOf(z[1]));
            if (hash == null) continue;
            db.em().createNativeQuery("UPDATE translation_entries SET source_hash = :h WHERE id = :id")
                    .setParameter("h", hash).setParameter("id", ((Number) z[0]).longValue()).executeUpdate();
        }
    }
}
