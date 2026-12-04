package ai.octryx.capisco.help;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;

import java.lang.reflect.Method;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** Help pages for readers and the editor's checks. */
class HelpServiceTest extends HelpPublicationFixture {

    @Test
    void mostSpecificTargetWinsAndInvisibleTargetsAreSkipped() {
        assertEquals(List.of(HelpTargetType.PAGE, HelpTargetType.MENU_ITEM, HelpTargetType.APPLICATION),
                HelpService.searchOrder(1L, 2L, 3L).stream().map(HelpApi.Assignment::targetType).toList());

        assertNull(resolvedSlug(101L, 201L, 6L), "nothing published yet: 204");
        published("general", true, List.of(), "en", "General", "<p>g</p>");
        published(
                "orders-app",
                false,
                List.of(on(HelpTargetType.APPLICATION, 6)),
                "en",
                "Orders",
                "<p>a</p>");
        published(
                "tickets-menu",
                false,
                List.of(on(HelpTargetType.MENU_ITEM, 201)),
                "en",
                "Tickets",
                "<p>m</p>");
        published(
                "ticket-page",
                false,
                List.of(on(HelpTargetType.PAGE, 101)),
                "en",
                "Ticket page",
                "<p>p</p>");

        login("alice", "USER");
        assertEquals("ticket-page", resolvedSlug(101L, 201L, 6L));
        assertEquals("PAGE", help.resolve(101L, 201L, 6L, "en", null).getBody().matchedBy());
        assertEquals("tickets-menu", resolvedSlug(999L, 201L, 6L));
        assertEquals("orders-app", resolvedSlug(null, null, 6L));
        assertEquals("general", resolvedSlug(null, null, null), "no hint at all: general help");
        assertEquals("general", resolvedSlug(null, null, 7L));
        assertEquals("DEFAULT", help.resolve(null, null, 7L, "en", null).getBody().matchedBy());
        assertEquals(
                "orders-app",
                resolvedSlug(102L, null, 6L),
                "a page without own help falls back to its application");

        TARGETS.hidden.add("PAGE:101");
        assertEquals(
                "tickets-menu",
                resolvedSlug(101L, 201L, 6L),
                "a page the user may not see is skipped");
        TARGETS.hidden.add("MENU_ITEM:201");
        TARGETS.hidden.add("APPLICATION:6");
        assertEquals("general", resolvedSlug(101L, 201L, 6L));
        assertEquals(
                "general",
                resolvedSlug(101L, null, null),
                "the application is derived from the page");
    }

    @Test
    void readersGetPublishedContentInTheirLanguageWithFallback() {
        String uuid =
                admin.create(
                                page(
                                        "start",
                                        false,
                                        List.of(on(HelpTargetType.APPLICATION, 6)),
                                        null,
                                        "en",
                                        "Start",
                                        "<p>Hello <script>x()</script>world</p>",
                                        "fr",
                                        "Start FR",
                                        "<p>Bonjour</p>"))
                        .getBody()
                        .uuid();
        login("alice", "USER");
        assertEquals(
                204,
                help.resolve(null, null, 6L, "fr", null).getStatusCode().value(),
                "a draft is not for readers");

        login("root", "ADMIN");
        var view = admin.publish(uuid);
        assertEquals(0L, view.publishedRevision());
        assertEquals(
                "<p>Hello world</p>", view.contents().get("en").publishedHtml(), "cleaned on save");
        assertEquals(
                Map.of("type", "doc"),
                view.contents().get("en").draftJson(),
                "JSON travels back as JSON");

        login("alice", "USER");
        var fr = help.resolve(null, null, 6L, null, "fr-CA,fr;q=0.9").getBody();
        assertEquals("Start FR", fr.title());
        assertEquals("fr", fr.language());
        assertFalse(fr.fallback());

        // French draft edited, not published: readers keep seeing the published French text
        login("root", "ADMIN");
        admin.update(
                uuid,
                page(
                        "start",
                        false,
                        List.of(on(HelpTargetType.APPLICATION, 6)),
                        0L,
                        "fr",
                        "Nouveau",
                        "<p>Nouveau</p>"));
        login("alice", "USER");
        assertEquals("Start FR", help.page("start", "fr", null).title());

        // a page that has only English
        login("root", "ADMIN");
        published("only-en", false, List.of(), "en", "Only English", "<p>e</p>");
        login("alice", "USER");
        var fallback = help.page("only-en", "fr", null);
        assertEquals("en", fallback.language());
        assertTrue(fallback.fallback());
        assertNull(fallback.matchedBy());
        assertEquals(
                "Only English", help.page(fallback.uuid(), "en", null).title(), "by uuid as well");
    }

    @Test
    void searchFindsTitleAndTextOfVisiblePublishedPages() {
        published(
                "alpha",
                false,
                List.of(on(HelpTargetType.APPLICATION, 6)),
                "en",
                "Assignments overview",
                "<p>How to close a ticket</p>");
        published(
                "beta",
                false,
                List.of(on(HelpTargetType.APPLICATION, 7)),
                "en",
                "Batch jobs",
                "<p>Nightly import of tickets</p>");
        admin.create(
                page(
                        "draft-only",
                        false,
                        List.of(),
                        null,
                        "en",
                        "Tickets draft",
                        "<p>tickets</p>"));

        login("alice", "USER");
        assertEquals(
                List.of("alpha", "beta"),
                help.search("TICKET", "en", null).stream().map(HelpApi.SearchHit::slug).toList());
        assertEquals(
                List.of("beta"),
                help.search("batch", "en", null).stream().map(HelpApi.SearchHit::slug).toList());
        assertEquals(
                2, help.search("", "en", null).size(), "empty query lists everything published");
        assertEquals("How to close a ticket", help.search("close", "en", null).get(0).snippet());

        TARGETS.hidden.add("APPLICATION:7");
        assertEquals(
                List.of("alpha"),
                help.search("ticket", "en", null).stream().map(HelpApi.SearchHit::slug).toList());
        assertThrows(
                HelpException.class,
                () -> help.page("beta", "en", null),
                "invisible page answers 404");
        String snippet = HelpService.snippet("abcdefghij".repeat(30), 290);
        assertTrue(snippet.startsWith("…abcdefghij") && snippet.length() <= 162, snippet);
    }

    @Test
    void roleSectionsReachOnlyReadersWithTheRole() {
        String html =
                "<p>For everyone.</p><div data-roles=\"ADMIN\"><h2>Admin only</h2><p>Rotate the"
                    + " signing key monthly.</p></div><div data-roles=\"REVIEWER\"><p>Approve"
                    + " changes.</p><div data-roles=\"ADMIN\"><p>Nested escalation"
                    + " path.</p></div></div>";
        String uuid =
                published(
                        "ops",
                        false,
                        List.of(on(HelpTargetType.APPLICATION, 6)),
                        "en",
                        "Operations",
                        html);

        login("alice", "USER");
        for (String seen :
                List.of(
                        help.page("ops", "en", null).html(),
                        help.resolve(null, null, 6L, "en", null).getBody().html())) {
            assertEquals("<p>For everyone.</p>", seen);
        }
        assertEquals(
                List.of(),
                help.search("signing", "en", null),
                "no hit from a section the reader may not read");
        var hit = help.search("everyone", "en", null);
        assertEquals("For everyone.", hit.get(0).snippet(), "nor any of its text in a snippet");

        // ROLE_ prefix and case do not matter; a nested ADMIN section stays out.
        login("mia", "reviewer");
        assertEquals(
                "<p>For everyone.</p><div data-roles=\"REVIEWER\"><p>Approve changes.</p></div>",
                help.page("ops", "en", null).html());
        assertEquals(
                List.of("ops"),
                help.search("approve changes", "en", null).stream()
                        .map(HelpApi.SearchHit::slug)
                        .toList());
        assertEquals(List.of(), help.search("escalation", "en", null));

        login("root", "ADMIN");
        assertEquals(html, help.page("ops", "en", null).html(), "ADMIN reads everything");
        assertEquals(
                List.of("ops"),
                help.search("signing", "en", null).stream().map(HelpApi.SearchHit::slug).toList());
        assertEquals(
                html,
                admin.get(uuid).contents().get("en").publishedHtml(),
                "the editor always gets the whole page");
        assertEquals(html, admin.get(uuid).contents().get("en").draftHtml());
    }

    @Test
    void translationStatusOfAHandWrittenPageFromBefore() {
        // A French page written by hand before the language management took over: "legacy" until texts are translated.
        String uuid = admin.create(page("status", false, List.of(), null,
                "en", "Status", "<p>v1</p>", "fr", "Status", "<p>v1</p>")).getBody().uuid();
        var status = admin.translationStatus(uuid);
        assertEquals(Set.of("en", "fr"), status.keySet(), "one entry per active language");
        assertEquals("source", status.get("en").origin());
        assertEquals("legacy", status.get("fr").origin());
        assertTrue(status.get("fr").unpublishedChanges());

        admin.publish(uuid);
        var published = admin.translationStatus(uuid);
        assertTrue(published.get("fr").published());
        assertFalse(published.get("fr").unpublishedChanges());
        assertEquals(
                1 + 1,
                published.get("en").texts().total(),
                "title and paragraph are texts in the language management");
        assertEquals(2, published.get("fr").texts().missing());

        CLOCK.now = NOW.plusSeconds(60);
        admin.update(uuid, page("status", false, List.of(), 0L, "en", "Status", "<p>v2</p>"));
        var after = admin.translationStatus(uuid);
        assertTrue(after.get("fr").stale(), "English changed after the French page");
        assertFalse(after.get("en").stale());
        assertTrue(after.get("en").unpublishedChanges());
        assertEquals("Status", admin.list().get(0).title());
    }

    @Test
    void validationConflictsAndRevision() {
        // default language is mandatory, unknown languages and bad slugs are rejected
        assertEquals(
                400,
                assertThrows(
                                HelpException.class,
                                () ->
                                        admin.create(
                                                page(
                                                        "x",
                                                        false,
                                                        List.of(),
                                                        null,
                                                        "fr",
                                                        "Seulement FR",
                                                        "<p>d</p>")))
                        .getStatus()
                        .value());
        assertEquals(
                400,
                assertThrows(
                                HelpException.class,
                                () ->
                                        admin.create(
                                                page(
                                                        "x", false, List.of(), null, "en", "E", "",
                                                        "it", "I", "")))
                        .getStatus()
                        .value());
        assertEquals(
                400,
                assertThrows(
                                HelpException.class,
                                () ->
                                        admin.create(
                                                page(
                                                        "Bad Slug",
                                                        false,
                                                        List.of(),
                                                        null,
                                                        "en",
                                                        "E",
                                                        "")))
                        .getStatus()
                        .value());
        assertEquals(
                400,
                assertThrows(
                                HelpException.class,
                                () ->
                                        admin.create(
                                                page(
                                                        "x",
                                                        false,
                                                        List.of(on(HelpTargetType.PAGE, 999)),
                                                        null,
                                                        "en",
                                                        "E",
                                                        "")))
                        .getStatus()
                        .value());
        assertEquals(
                400,
                assertThrows(
                                HelpException.class,
                                () ->
                                        admin.create(
                                                page(
                                                        "x",
                                                        false,
                                                        List.of(),
                                                        null,
                                                        "en",
                                                        "t".repeat(161),
                                                        "")))
                        .getStatus()
                        .value());

        var first =
                admin.create(
                                page(
                                        "one",
                                        true,
                                        List.of(on(HelpTargetType.APPLICATION, 6)),
                                        null,
                                        "en",
                                        "One",
                                        "<p>1</p>"))
                        .getBody();
        assertEquals(
                "SLUG_TAKEN",
                assertThrows(
                                HelpException.class,
                                () ->
                                        admin.create(
                                                page("one", false, List.of(), null, "en", "E", "")))
                        .getCode());
        assertEquals(
                "TARGET_TAKEN",
                assertThrows(
                                HelpException.class,
                                () ->
                                        admin.create(
                                                page(
                                                        "two",
                                                        false,
                                                        List.of(on(HelpTargetType.APPLICATION, 6)),
                                                        null,
                                                        "en",
                                                        "E",
                                                        "")))
                        .getCode());
        assertFalse(pages.findBySlug("two").isPresent(), "a failed create leaves nothing behind");

        // only one general help
        var second =
                admin.create(page("two", true, List.of(), null, "en", "Two", "<p>2</p>")).getBody();
        assertTrue(second.isDefault());
        assertFalse(admin.get(first.uuid()).isDefault());
        long current = admin.get(first.uuid()).revision();

        // stale revision -> 409 with the current one; nothing changed
        var e =
                assertThrows(
                        HelpException.class,
                        () ->
                                admin.update(
                                        first.uuid(),
                                        page(
                                                "one",
                                                false,
                                                List.of(),
                                                current - 1,
                                                "en",
                                                "Changed",
                                                "")));
        assertEquals(409, e.getStatus().value());
        assertEquals("REVISION_CONFLICT", e.getCode());
        assertEquals(current, e.body().get("revision"));
        assertEquals("One", admin.get(first.uuid()).contents().get("en").title());

        // moving a target from one page to another is fine once the first page gives it up
        admin.update(first.uuid(), page("one", false, List.of(), current, "en", "One", "<p>1</p>"));
        admin.update(
                second.uuid(),
                page(
                        "two",
                        true,
                        List.of(on(HelpTargetType.APPLICATION, 6)),
                        second.revision(),
                        "en",
                        "Two",
                        "<p>2</p>"));
        assertEquals(second.uuid(), pages.findById(assignments.findByTargetTypeAndTargetId(HelpTargetType.APPLICATION, 6L).get().getPageId()).get().getUuid());
    }

    @Test
    void imagesAreUploadedCheckedAndServedSafely() throws Exception {
        String uuid =
                admin.create(page("pics", false, List.of(), null, "en", "Pics", "<p>p</p>"))
                        .getBody()
                        .uuid();
        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3};
        var uploaded =
                admin.upload(uuid, new MockMultipartFile("file", "a.png", "image/png", png))
                        .getBody();
        assertEquals("/api/help/assets/" + uploaded.uuid(), uploaded.url());
        assertTrue(
                HelpHtmlSanitizer.sanitize("<img src=\"" + uploaded.url() + "\">")
                        .contains(uploaded.url()),
                "the returned URL passes the sanitizer");
        assertThrows(
                HelpException.class,
                () ->
                        admin.upload(
                                uuid,
                                new MockMultipartFile(
                                        "file", "a.png", "image/png", "<svg/>".getBytes())));

        login("alice", "USER");
        var served = help.asset(uploaded.uuid());
        assertArrayEquals(png, served.getBody());
        assertEquals("nosniff", served.getHeaders().getFirst("X-Content-Type-Options"));
        assertEquals("max-age=86400, private", served.getHeaders().getCacheControl());
        assertEquals("image/png", served.getHeaders().getContentType().toString());
        assertThrows(
                AccessDeniedException.class,
                () -> admin.upload(uuid, new MockMultipartFile("file", "a.png", "image/png", png)));

        login("root", "ADMIN");
        assertEquals(204, admin.delete(uuid).getStatusCode().value());
        assertEquals(0, assets.count(), "deleting the page takes its images along");
    }

    @Test
    void onlyAdminsWriteOrReadDrafts() {
        String uuid = published("open", false, List.of(), "en", "Open", "<p>o</p>");
        login("alice", "USER");
        assertThrows(AccessDeniedException.class, () -> admin.list());
        assertThrows(AccessDeniedException.class, () -> admin.get(uuid));
        assertThrows(
                AccessDeniedException.class,
                () -> admin.create(page("x", false, List.of(), null, "en", "E", "")));
        assertThrows(
                AccessDeniedException.class,
                () -> admin.update(uuid, page("open", false, List.of(), 0L, "en", "E", "")));
        assertThrows(AccessDeniedException.class, () -> admin.publish(uuid));
        assertThrows(AccessDeniedException.class, () -> admin.delete(uuid));
        assertThrows(AccessDeniedException.class, () -> admin.targets());
        assertThrows(AccessDeniedException.class, () -> admin.translationStatus(uuid));
        assertThrows(AccessDeniedException.class, () -> admin.translate(uuid, null));
        assertThrows(AccessDeniedException.class, () -> admin.translationJob(uuid));
        assertThrows(AccessDeniedException.class, () -> admin.preview(uuid, "fr"));
        assertEquals("Open", help.page("open", "en", null).title());

        for (Method m : HelpAdminController.class.getDeclaredMethods()) {
            if (m.isAnnotationPresent(org.springframework.web.bind.annotation.ExceptionHandler.class) || m.isSynthetic()) continue;
            assertEquals(
                    "hasRole('ADMIN')", m.getAnnotation(PreAuthorize.class).value(), m.getName());
        }
        assertEquals(
                "isAuthenticated()",
                HelpController.class.getAnnotation(PreAuthorize.class).value());
    }
}
