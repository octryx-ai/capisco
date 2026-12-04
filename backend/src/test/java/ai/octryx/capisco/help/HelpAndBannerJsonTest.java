package ai.octryx.capisco.help;

import ai.octryx.capisco.banner.BannerApi;
import ai.octryx.capisco.banner.BannerKind;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** The JSON field names the frontend relies on, written the way Spring Boot 4 writes HTTP answers (Jackson 3). */
class HelpAndBannerJsonTest {

    final JsonMapper json = JsonMapper.builder().build();

    @Test
    void readerShapes() throws Exception {
        String resolved =
                json.writeValueAsString(
                        new HelpApi.ResolvedPage("u", "s", "T", "<p/>", "en", true, "PAGE"));
        assertEquals(
                "{\"uuid\":\"u\",\"slug\":\"s\",\"title\":\"T\",\"html\":\"<p/>\",\"language\":\"en\",\"fallback\":true,\"matchedBy\":\"PAGE\"}",
                resolved);
        String active =
                json.writeValueAsString(
                        new BannerApi.ActiveBanner(
                                "u",
                                BannerKind.MAINTENANCE,
                                false,
                                "t",
                                "m",
                                null,
                                Instant.parse("2026-10-23T20:00:00Z"),
                                false));
        assertEquals(
                "{\"uuid\":\"u\",\"kind\":\"MAINTENANCE\",\"dismissible\":false,\"title\":\"t\",\"message\":\"m\",\"linkUrl\":null,"
                    + "\"endsAt\":\"2026-10-23T20:00:00Z\",\"fallback\":false}",
                active);
    }

    @Test
    void adminRequestsAreReadAsDocumented() throws Exception {
        var page =
                json.readValue(
                        "{\"slug\":\"a\",\"isDefault\":true,\"revision\":3,\"assignments\":[{\"targetType\":\"MENU_ITEM\",\"targetId\":5}],"
                            + "\"contents\":{\"fr\":{\"title\":\"T\",\"draftJson\":{\"type\":\"doc\",\"content\":[]},\"draftHtml\":\"<p>x</p>\"}}}",
                        HelpApi.PageRequest.class);
        assertTrue(page.isDefault());
        assertEquals(new HelpApi.Assignment(HelpTargetType.MENU_ITEM, 5L), page.assignments().get(0));
        assertEquals(
                Map.of("type", "doc", "content", List.of()), page.contents().get("fr").draftJson());

        var banner =
                json.readValue(
                        "{\"kind\":\"INFO\",\"startsAt\":\"2026-10-23T08:00:00Z\",\"roles\":[\"USER\"],"
                            + "\"texts\":{\"en\":{\"title\":\"t\",\"message\":\"m\"}},\"revision\":0}",
                        BannerApi.BannerRequest.class);
        assertEquals(Instant.parse("2026-10-23T08:00:00Z"), banner.startsAt());
        assertEquals("t", banner.texts().get("en").title());

        String view =
                json.writeValueAsString(
                        new HelpApi.PageView(
                                "u", "s", true, 1, null, List.of(), Map.of(), null, null, null,
                                null));
        assertTrue(view.contains("\"isDefault\":true"), view);
        String summary =
                json.writeValueAsString(
                        new HelpApi.PageSummary(
                                "u",
                                "s",
                                false,
                                "t",
                                false,
                                null,
                                0,
                                List.of(),
                                Map.of(
                                        "en",
                                        new HelpApi.LanguageStatus(
                                                true,
                                                false,
                                                false,
                                                true,
                                                "source",
                                                HelpApi.TextCounts.NONE)),
                                null,
                                null));
        assertTrue(
                summary.contains(
                        "\"translationStatus\":{\"en\":{\"draft\":true,\"published\":false,\"stale\":false,\"unpublishedChanges\":true,"
                            + "\"origin\":\"source\",\"texts\":{\"total\":0,"),
                summary);
    }
}
