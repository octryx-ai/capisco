package ai.octryx.capisco.help;

import ai.octryx.capisco.i18n.translate.TextSegments;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Translating a help page may change its words and nothing else: callouts, role sections, images, links and code
 * come out exactly as the English page has them.
 */
class HelpTextsTest {

    static final String IMG = "/api/help/assets/00000000-0000-4000-8000-000000000009";
    static final String PAGE =
            "<h2>Working a ticket</h2><p>Click <strong>Assign</strong> to take the ticket, then"
                + " open the <a href=\"/help/tickets\" rel=\"noopener noreferrer\">ticket"
                + " list</a>.</p><div data-callout=\"warning\"><p>Set <code>max_rows</code> to 500"
                + " at most.</p></div><div data-roles=\"ADMIN,MODEL_ADMIN\"><p>Only model admins"
                + " approve a switch.</p></div><p><img src=\""
                    + IMG
                    + "\" alt=\"The ticket list\"></p>"
                    + "<pre><code>curl -X POST /api/tickets</code></pre>"
                    + "<ul><li><p>First step</p></li><li><p>42</p></li></ul>";

    /** The fake translator: upper case, markers kept - so every word that changed is visible. */
    static String upper(String source) {
        return TextSegments.join(TextSegments.split(source).stream().map(p -> p.toUpperCase()).toList());
    }

    static Map<String, String> translateAll(String title, String html) {
        Map<String, String> out = new HashMap<>();
        for (HelpTexts.Text t : HelpTexts.texts(title, html)) out.put(t.location(), upper(t.source()));
        return out;
    }

    @Test
    @DisplayName(
            "Texts are cut per block, formatting becomes markers, code and numbers are left out")
    void cutsTextsWithMarkers() {
        List<String> sources =
                HelpTexts.texts("Tickets", PAGE).stream().map(HelpTexts.Text::source).toList();
        assertEquals(List.of(
                "Tickets",
                "Working a ticket",
                "Click {{1}}Assign{{2}} to take the ticket, then open the {{3}}ticket list{{4}}.",
                "Set {{1}} to 500 at most.",
                "Only model admins approve a switch.",
                "The ticket list",
                "First step"), sources);
        // The id is the fingerprint of the English text: the same text has the same key everywhere.
        assertEquals(HelpTexts.texts(null, PAGE), HelpTexts.texts(null, PAGE));
        assertEquals("title", HelpTexts.texts("Tickets", PAGE).get(0).location());
    }

    @Test
    @DisplayName(
            "Only the words change: callouts, roles, image source, link target and code stay"
                + " exactly as they are")
    void structureIsPreserved() {
        HelpTexts.Assembled a = HelpTexts.assemble("Tickets", PAGE, translateAll("Tickets", PAGE));
        assertEquals(a.total(), a.translated());
        assertTrue(a.complete());
        assertEquals("TICKETS", a.title());
        assertEquals(
                HelpTexts.skeleton(PAGE),
                HelpTexts.skeleton(a.html()),
                "same tags and attributes, same code");
        assertTrue(
                a.html()
                        .contains(
                                "<p>CLICK <strong>ASSIGN</strong> TO TAKE THE TICKET, THEN OPEN THE"
                                    + " <a href=\"/help/tickets\" rel=\"noopener"
                                    + " noreferrer\">TICKET LIST</a>.</p>"),
                a.html());
        assertTrue(
                a.html()
                        .contains(
                                "<div data-callout=\"warning\"><p>SET <code>max_rows</code> TO 500"
                                    + " AT MOST.</p></div>"),
                a.html());
        assertTrue(
                a.html()
                        .contains(
                                "<div data-roles=\"ADMIN,MODEL_ADMIN\"><p>ONLY MODEL ADMINS APPROVE"
                                    + " A SWITCH.</p></div>"));
        assertTrue(
                a.html().contains("<img src=\"" + IMG + "\" alt=\"THE TICKET LIST\">"),
                "the alt text is translated, the source not");
        assertTrue(
                a.html().contains("<pre><code>curl -X POST /api/tickets</code></pre>"),
                "code is never translated");
        assertTrue(a.html().contains("<li><p>42</p></li>"));
    }

    @Test
    @DisplayName(
            "A translation that does not fit its markers is not used - that text stays English, the"
                + " rest is translated")
    void brokenMarkersFallBackToEnglish() {
        Map<String, String> t = translateAll("Tickets", PAGE);
        String linkText = HelpTexts.texts(null, PAGE).get(1).location();
        t.put(linkText, "{{2}}CLIQUEZ{{1}} SUR {{3}}LISTE{{4}}."); // markers out of order
        t.put(
                HelpTexts.texts(null, PAGE).get(2).location(),
                "Réglez la valeur sur 500."); // marker dropped
        HelpTexts.Assembled a = HelpTexts.assemble("Tickets", PAGE, t);
        assertEquals(a.total() - 2, a.translated());
        assertFalse(a.complete());
        assertTrue(
                a.html().contains("<p>Click <strong>Assign</strong> to take the ticket"), a.html());
        assertTrue(a.html().contains("<p>Set <code>max_rows</code> to 500 at most.</p>"));
        assertTrue(a.html().contains("ONLY MODEL ADMINS"));
        assertEquals(HelpTexts.skeleton(PAGE), HelpTexts.skeleton(a.html()));
    }

    @Test
    @DisplayName("Text that tries to be HTML stays text")
    void translatedMarkupIsEscaped() {
        String html = "<p>Hello</p>";
        String id = HelpTexts.texts(null, html).get(0).location();
        HelpTexts.Assembled a =
                HelpTexts.assemble(null, html, Map.of(id, "<img src=x onerror=alert(1)>Bonjour"));
        assertEquals("<p>&lt;img src=x onerror=alert(1)&gt;Bonjour</p>", a.html());
        assertEquals(HelpTexts.skeleton(html), HelpTexts.skeleton(a.html()));
    }

    @Test
    @DisplayName(
            "The spaces at the ends of a text belong to the HTML and stay, even though the"
                + " translator trims")
    void spacesAtTheEndsAreKept() {
        String html = "<p>Set the value <code>x</code></p>";
        String id = HelpTexts.texts(null, html).get(0).location();
        assertEquals("Set the value", HelpTexts.texts(null, html).get(0).source());
        assertEquals(
                "<p>Réglez la valeur <code>x</code></p>",
                HelpTexts.assemble(null, html, Map.of(id, "Réglez la valeur")).html());
        String bold = "<p>Click <b>Save</b> now.</p>";
        assertEquals(
                "<p>Cliquez maintenant sur <b>Enregistrer</b>.</p>",
                HelpTexts.assemble(
                                null,
                                bold,
                                Map.of(
                                        HelpTexts.texts(null, bold).get(0).location(),
                                        "Cliquez maintenant sur {{1}}Enregistrer{{2}}."))
                        .html());
    }

    @Test
    @DisplayName("A rewritten paragraph keeps its place; an inserted one does not shift the others")
    void editsFollowTheText() {
        String v1 =
                "<p>Open the ticket list.</p><p>Assign the ticket to yourself.</p><p>Close it when"
                    + " done.</p>";
        String v2 =
                "<p>Open the ticket list.</p><p>A new hint.</p><p>Assign the ticket to yourself"
                    + " first.</p><p>Close it when done.</p>";
        List<HelpTexts.Text> before = HelpTexts.texts("T", v1), after = HelpTexts.texts("T", v2);
        Map<String, String> moves = HelpTexts.edits(before, after);
        assertEquals(
                Map.of(before.get(2).location(), after.get(3).location()),
                moves,
                "only the rewritten paragraph moves; the new one starts empty, unchanged ones keep"
                    + " their key");

        // One paragraph rewritten completely: still the same place.
        String v3 =
                "<p>Open the ticket list.</p><p>Completely different words.</p><p>Close it when"
                    + " done.</p>";
        assertEquals(Map.of(before.get(2).location(), HelpTexts.texts("T", v3).get(2).location()),
                HelpTexts.edits(before, HelpTexts.texts("T", v3)));
        assertEquals(Map.of(), HelpTexts.edits(before, before));
    }
}
