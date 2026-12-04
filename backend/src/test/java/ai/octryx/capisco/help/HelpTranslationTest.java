package ai.octryx.capisco.help;

import ai.octryx.capisco.i18n.service.TranslationService;
import ai.octryx.capisco.i18n.sync.TextRegistry;
import ai.octryx.capisco.i18n.sync.TranslationEntryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** Help pages in the language management: registration, machine translation, manual edits. */
class HelpTranslationTest extends HelpPublicationFixture {

    static final String RICH =
            "<h2>Working a ticket</h2><p>Click <strong>Assign</strong> to take the ticket.</p><div"
                + " data-callout=\"info\"><p>Set <code>max_rows</code> to 500.</p></div><div"
                + " data-roles=\"REVIEWER\"><p>Approve changes.</p></div><p><img"
                + " src=\"/api/help/assets/00000000-0000-4000-8000-000000000009\" alt=\"Ticket"
                + " list\"></p><pre><code>curl /api/tickets</code></pre>";

    void awaitJob(String uuid) throws InterruptedException {
        for (int i = 0; i < 250; i++) {
            var job = admin.translationJob(uuid).getBody();
            if (job != null && ("done".equals(job.state()) || "failed".equals(job.state()))) {
                assertEquals("done", job.state(), job.message());
                return;
            }
            Thread.sleep(20);
        }
        fail("translation did not finish");
    }

    ai.octryx.capisco.i18n.model.TranslationEntry entry(String language, String key) {
        return translations.findByLanguageCodeAndTranslationKeyIn(language, List.of(key)).stream().findFirst().orElse(null);
    }

    String keyOf(String slug, String html, int index) {
        return TextRegistry.helpKey(slug, HelpTexts.texts(null, html).get(index).location());
    }

    @Test
    void publishingRegistersEnglishAndTranslatesWithStructureIntact() throws Exception {
        TRANSLATOR.on = true;
        String uuid =
                published(
                        "tickets",
                        false,
                        List.of(on(HelpTargetType.APPLICATION, 6)),
                        "en",
                        "Tickets",
                        RICH);
        awaitJob(uuid);

        // English source keys in the help namespace, used by this page.
        var title = entry("en", TextRegistry.helpKey("tickets", HelpTexts.TITLE));
        assertEquals("Tickets", title.getTranslationValue());
        assertEquals(TextRegistry.HELP_NAMESPACE, title.getNamespace());
        assertEquals("source", title.getStatus());
        assertEquals(
                "Click {{1}}Assign{{2}} to take the ticket.",
                entry("en", keyOf("tickets", RICH, 1)).getTranslationValue());
        assertTrue(
                TRANSLATOR.seen.stream().noneMatch(t -> t.contains("<") || t.contains("curl")),
                "no HTML, no code to the model");

        var french = entry("fr", keyOf("tickets", RICH, 1));
        assertEquals("CLICK {{1}}ASSIGN{{2}} TO TAKE THE TICKET.", french.getTranslationValue());
        assertEquals("machine", french.getStatus());

        // Readers get the English structure with the French words; sections, callouts, images and code untouched.
        login("mia", "REVIEWER");
        var fr = help.page("tickets", "fr", null);
        assertEquals("TICKETS", fr.title());
        assertEquals("fr", fr.language());
        assertFalse(fr.fallback());
        assertEquals(HelpTexts.skeleton(RICH), HelpTexts.skeleton(fr.html()));
        assertTrue(
                fr.html()
                        .contains(
                                "<div data-callout=\"info\"><p>SET <code>max_rows</code> TO"
                                    + " 500.</p></div>"),
                fr.html());
        assertTrue(
                fr.html().contains("<div data-roles=\"REVIEWER\"><p>APPROVE CHANGES.</p></div>"));
        assertTrue(
                fr.html()
                        .contains(
                                "src=\"/api/help/assets/00000000-0000-4000-8000-000000000009\""
                                    + " alt=\"TICKET LIST\""));
        assertTrue(fr.html().contains("<pre><code>curl /api/tickets</code></pre>"));
        assertEquals(
                List.of("tickets"),
                help.search("approve changes", "fr", null).stream()
                        .map(HelpApi.SearchHit::slug)
                        .toList(),
                "the search reads the translated text");

        // The role cut happens after the assembly: a USER never gets the section, in any language.
        login("alice", "USER");
        assertFalse(help.page("tickets", "fr", null).html().contains("APPROVE"));

        login("root", "ADMIN");
        var status = admin.translationStatus(uuid).get("fr");
        assertEquals("machine", status.origin());
        assertTrue(status.published());
        assertEquals(status.texts().total(), status.texts().machine());
        assertEquals(0, status.texts().missing());

        // Idempotent: nothing left to translate.
        TRANSLATOR.seen.clear();
        admin.translate(uuid, null);
        awaitJob(uuid);
        assertEquals(List.of(), TRANSLATOR.seen);

        // Help texts never travel in the bundles a browser loads.
        var bundles = new TranslationService(translations, null).getTranslationsForLanguage("fr");
        assertFalse(bundles.containsKey(TextRegistry.HELP_NAMESPACE));
    }

    @Test
    void manualTranslationIsNeverOverwrittenAndEditsShowAsSourceChanged() throws Exception {
        String v1 = "<p>Open the ticket list.</p><p>Assign the ticket to yourself.</p>";
        TRANSLATOR.on = true;
        String uuid = published("work", false, List.of(), "en", "Work", v1);
        awaitJob(uuid);
        TRANSLATOR.on = false;

        // A person writes the French of the first paragraph in the language management.
        String first = keyOf("work", v1, 0);
        var entries = new TranslationEntryService(translations, usages);
        entries.update("fr", first, "Ouvrez la liste des tickets.", "anna");
        assertThrows(
                IllegalArgumentException.class,
                () -> entries.update("en", first, "Changed", "anna"),
                "the English of a help page is written in the help editor");

        // Both paragraphs are rewritten and published; the translator is off, nothing is renewed yet.
        String v2 = "<p>Open the ticket list now.</p><p>Assign the ticket to yourself first.</p>";
        long revision = admin.get(uuid).revision();
        admin.update(uuid, page("work", false, List.of(), revision, "en", "Work", v2));
        admin.publish(uuid);

        String firstNew = keyOf("work", v2, 0), secondNew = keyOf("work", v2, 1);
        assertNull(entry("fr", first), "the translations moved to the keys of the rewritten texts");
        assertEquals("Ouvrez la liste des tickets.", entry("fr", firstNew).getTranslationValue());
        var status = admin.translationStatus(uuid).get("fr");
        assertEquals(1, status.texts().manualOutdated(), "manual, made from an older English text");
        assertEquals(1, status.texts().outdated(), "machine, made from an older English text");
        assertTrue(status.stale());
        assertEquals("mixed", status.origin());

        // Readers: the person's text stays; the machine text of an older English is not shown - English instead.
        var fr = help.page("work", "fr", null);
        assertTrue(fr.html().contains("<p>Ouvrez la liste des tickets.</p>"), fr.html());
        assertTrue(fr.html().contains("<p>Assign the ticket to yourself first.</p>"), fr.html());
        assertTrue(fr.fallback());

        // Translating again (even forced) renews the machine text and leaves the manual one alone.
        TRANSLATOR.on = true;
        admin.translate(uuid, new HelpApi.TranslateRequest(List.of("fr"), true));
        awaitJob(uuid);
        assertEquals("Ouvrez la liste des tickets.", entry("fr", firstNew).getTranslationValue());
        assertEquals("manual", entry("fr", firstNew).getStatus());
        assertEquals(
                "ASSIGN THE TICKET TO YOURSELF FIRST.",
                entry("fr", secondNew).getTranslationValue());
        assertEquals(0, admin.translationStatus(uuid).get("fr").texts().outdated());

        // A manual text must keep the formatting markers.
        String rich = "<p>Click <b>Save</b> now.</p>";
        String other = published("markers", false, List.of(), "en", "Markers", rich);
        awaitJob(other);
        assertThrows(
                IllegalArgumentException.class,
                () ->
                        entries.update(
                                "fr",
                                keyOf("markers", rich, 0),
                                "Enregistrer maintenant.",
                                "anna"));
        entries.update(
                "fr",
                keyOf("markers", rich, 0),
                "Cliquez maintenant sur {{1}}Enregistrer{{2}}.",
                "anna");
        assertEquals(
                "<p>Cliquez maintenant sur <b>Enregistrer</b>.</p>",
                help.page("markers", "fr", null).html());
    }

    @Test
    void renamingAPageTakesItsTranslationsAlong() throws Exception {
        TRANSLATOR.on = true;
        String uuid = published("old-name", false, List.of(), "en", "Name", "<p>Some text.</p>");
        awaitJob(uuid);
        admin.update(
                uuid,
                page(
                        "new-name",
                        false,
                        List.of(),
                        admin.get(uuid).revision(),
                        "en",
                        "Name",
                        "<p>Some text.</p>"));
        assertEquals(
                "SOME TEXT.",
                entry("fr", keyOf("new-name", "<p>Some text.</p>", 0)).getTranslationValue());
        assertEquals("<p>SOME TEXT.</p>", help.page("new-name", "fr", null).html());
    }

    @Autowired HelpTranslations helpTranslations;

    @Test
    void pagesPublishedBeforeAreRegisteredOnceOnStart() {
        String uuid =
                published("earlier", false, List.of(), "en", "Earlier", "<p>Written before.</p>");
        usages.deleteAll();
        translations.deleteAll(); // a page without any translation keys
        var backfill = new HelpSourceBackfill(pages, contents, helpTranslations);
        backfill.run(null);
        Long id = pages.findByUuid(uuid).get().getId();
        assertEquals(2, helpTranslations.keys(id).size());
        assertEquals(
                "Written before.",
                entry("en", keyOf("earlier", "<p>Written before.</p>", 0)).getTranslationValue());
        backfill.run(null);
        assertEquals(2, helpTranslations.keys(id).size(), "a second start changes nothing");
    }

    @Test
    void translateNeedsAPublishedPageAndATranslator() {
        String uuid =
                admin.create(page("unpublished", false, List.of(), null, "en", "Draft", "<p>d</p>"))
                        .getBody()
                        .uuid();
        TRANSLATOR.on = true;
        assertEquals(400, assertThrows(HelpException.class, () -> admin.translate(uuid, null)).getStatus().value());
        assertEquals(
                400,
                assertThrows(
                                HelpException.class,
                                () ->
                                        admin.translate(
                                                uuid,
                                                new HelpApi.TranslateRequest(List.of("it"), false)))
                        .getStatus()
                        .value());
        TRANSLATOR.on = false;
        admin.publish(uuid);
        var e = assertThrows(HelpException.class, () -> admin.translate(uuid, null));
        assertEquals("TRANSLATOR_UNAVAILABLE", e.getCode());

        // The preview assembles the English draft: not yet translated texts stay English.
        var preview = admin.preview(uuid, "fr");
        assertEquals("<p>d</p>", preview.html());
        assertEquals(0, preview.translated());
        assertEquals(2, preview.total());
    }
}
