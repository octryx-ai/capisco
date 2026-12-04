package ai.octryx.capisco.help;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class HelpHtmlSanitizerTest {

    static final String OWN = "/api/help/assets/00000000-0000-4000-8000-000000000008";

    @Test
    void scriptsEventHandlersAndJavascriptLinksAreRemoved() {
        String out = HelpHtmlSanitizer.sanitize(
                "<p onclick=\"steal()\">Hi<script>alert(1)</script></p>"
                        + "<img src=\"" + OWN + "\" onerror=\"alert(2)\" alt=\"x\">"
                        + "<a href=\"javascript:alert(3)\">bad</a><a href=\"JaVaScRiPt:alert(4)\">bad2</a>"
                        + "<iframe src=\"https://evil.example\"></iframe><style>p{}</style>");
        assertFalse(out.contains("script"), out);
        assertFalse(out.contains("onclick"), out);
        assertFalse(out.contains("onerror"), out);
        assertFalse(out.toLowerCase().contains("javascript"), out);
        assertFalse(out.contains("iframe"), out);
        assertFalse(out.contains("style"), out);
        assertTrue(out.contains("<img src=\"" + OWN + "\" alt=\"x\">"), out);
        assertTrue(out.contains(">bad</a>"), "the link text stays, only href goes: " + out);
    }

    @Test
    void onlyOwnImagesSurvive() {
        assertEquals("", HelpHtmlSanitizer.sanitize("<img src=\"https://evil.example/x.png\">"));
        assertEquals("", HelpHtmlSanitizer.sanitize("<img src=\"data:image/png;base64,AAAA\">"));
        assertEquals("", HelpHtmlSanitizer.sanitize("<img src=\"/api/help/assets/../../users\">"));
        assertEquals("", HelpHtmlSanitizer.sanitize("<img src=\"//evil.example" + OWN + "\">"));
        String base = "/capisco" + OWN;
        assertEquals("<img src=\"" + base + "\">", HelpHtmlSanitizer.sanitize("<img src=\"" + base + "\">"));
        String nested = "/apps/capisco" + OWN;
        assertEquals("<img src=\"" + nested + "\">", HelpHtmlSanitizer.sanitize("<img src=\"" + nested + "\">"));
        assertEquals("", HelpHtmlSanitizer.sanitize("<img src=\"/.." + OWN + "\">"));
    }

    @Test
    void linksKeepHttpsMailtoAndRelativeAndAlwaysGetNoopener() {
        String out = HelpHtmlSanitizer.sanitize("<a href=\"https://example.com\" target=\"_blank\">a</a>"
                + "<a href=\"mailto:ops@example.com\" target=\"_top\">b</a><a href=\"/help/start\">c</a>"
                + "<a href=\"http://plain.example\">d</a>");
        assertTrue(out.contains("<a href=\"https://example.com\" target=\"_blank\" rel=\"noopener noreferrer\">a</a>"), out);
        assertTrue(out.contains("<a href=\"mailto:ops@example.com\" rel=\"noopener noreferrer\">b</a>"), "foreign target dropped: " + out);
        assertTrue(out.contains("<a href=\"/help/start\" rel=\"noopener noreferrer\">c</a>"), out);
        assertTrue(out.contains("<a rel=\"noopener noreferrer\">d</a>"), "plain http is not allowed: " + out);
    }

    @Test
    void editorStructuresAndCalloutsAreKept() {
        String in = "<h2>T</h2><h1>big</h1><p><strong>b</strong> <em>i</em> <u>u</u> <s>s</s> <code>c</code></p>"
                + "<pre><code>x &lt; y</code></pre><blockquote><p>q</p></blockquote><ul><li>1</li></ul><ol start=\"3\"><li>2</li></ol>"
                + "<table><tbody><tr><th colspan=\"2\">h</th></tr><tr><td rowspan=\"1\" style=\"color:red\">d</td></tr></tbody></table><hr>"
                + "<div data-callout=\"warning\"><p>careful</p></div><div data-callout=\"evil\" class=\"x\"><p>?</p></div>";
        String out = HelpHtmlSanitizer.sanitize(in);
        assertTrue(out.startsWith("<h2>T</h2>big<p><strong>b</strong>"), "h1 is not allowed, its text stays: " + out);
        assertTrue(out.contains("<pre><code>x &lt; y</code></pre>"), out);
        assertTrue(out.contains("<ol start=\"3\">"), out);
        assertTrue(out.contains("<th colspan=\"2\">h</th>"), out);
        assertTrue(out.contains("<td rowspan=\"1\">d</td>"), out);
        assertTrue(out.contains("<div data-callout=\"warning\"><p>careful</p></div>"), out);
        assertTrue(out.contains("<div><p>?</p></div>"), "unknown callout value removed: " + out);
    }

    @Test
    void roleSectionsKeepOnlyNormalisedRoleNames() {
        assertEquals("<div data-roles=\"ADMIN,REVIEWER\"><h2>Ops</h2><ul><li>x</li></ul></div>",
                HelpHtmlSanitizer.sanitize("<div data-roles=\" admin, ROLE_REVIEWER ,ADMIN\"><h2>Ops</h2><ul><li>x</li></ul></div>"),
                "upper case, ROLE_ dropped, each role once, content kept");
        // Bad role names are dropped; whatever is left stays restricted.
        assertEquals("<div data-roles=\"EDITOR\"><p>x</p></div>",
                HelpHtmlSanitizer.sanitize("<div data-roles=\"EDITOR,a b,x&quot;onclick=y,DEMO-X,<b>\"><p>x</p></div>"));
        // Nothing valid left (or empty): the section is for administrators, never for everybody.
        assertEquals("<div data-roles=\"ADMIN\"><p>x</p></div>", HelpHtmlSanitizer.sanitize("<div data-roles=\"*\"><p>x</p></div>"));
        assertEquals("<div data-roles=\"ADMIN\"><p>x</p></div>", HelpHtmlSanitizer.sanitize("<div data-roles=\"\"><p>x</p></div>"));
        assertEquals("<p>x</p>", HelpHtmlSanitizer.sanitize("<p data-roles=\"ADMIN\">x</p>"), "only on div");
    }

    @Test
    void plainTextForSearch() {
        assertEquals("Hello world", HelpHtmlSanitizer.plainText("<p>Hello <b>world</b></p>"));
        assertEquals("", HelpHtmlSanitizer.plainText(null));
    }

    @Test
    void imagesAreCheckedByTheirBytes() {
        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0};
        byte[] webp = {'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P'};
        assertEquals("image/png", HelpAssets.check(png, "image/png"));
        assertEquals("image/webp", HelpAssets.check(webp, "image/webp"));
        assertEquals("image/jpeg", HelpAssets.check(new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0}, "image/jpg"));
        assertEquals("image/gif", HelpAssets.detect("GIF89a....".getBytes()));
        // an SVG/HTML file claiming to be a PNG, a type outside the list, an empty file, a too large one
        assertThrows(HelpException.class, () -> HelpAssets.check("<svg onload=alert(1)>".getBytes(), "image/png"));
        assertThrows(HelpException.class, () -> HelpAssets.check(png, "image/svg+xml"));
        assertThrows(HelpException.class, () -> HelpAssets.check(new byte[0], "image/png"));
        byte[] big = new byte[(int) HelpAssets.MAX_BYTES + 1];
        System.arraycopy(png, 0, big, 0, png.length);
        assertThrows(HelpException.class, () -> HelpAssets.check(big, "image/png"));
    }
}
