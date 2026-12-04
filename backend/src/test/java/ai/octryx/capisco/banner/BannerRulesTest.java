package ai.octryx.capisco.banner;

import ai.octryx.capisco.i18n.service.ContentLanguages;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class BannerRulesTest {

    static final ContentLanguages.Languages EN_DE = new ContentLanguages.Languages(new LinkedHashSet<>(List.of("en", "de")), "en");
    static final Instant NOW = Instant.parse("2026-10-23T10:00:00Z");

    static BannerApi.BannerRequest request(BannerKind kind, Map<String, BannerApi.Text> texts) {
        return new BannerApi.BannerRequest(kind, true, null, null, true, null, List.of(), null, texts, 0L);
    }

    static PlatformBanner banner(BannerKind kind, Instant created) {
        PlatformBanner b = new PlatformBanner();
        b.setKind(kind);
        b.setEnabled(true);
        b.setCreatedAt(created);
        return b;
    }

    @Test
    void defaultLanguageIsRequiredAndUnknownLanguagesAreRejected() {
        var onlyGerman = request(BannerKind.INFO, Map.of("de", new BannerApi.Text("Hallo", null)));
        var e = assertThrows(BannerException.class, () -> BannerRules.validate(onlyGerman, EN_DE));
        assertEquals(400, e.getStatus().value());

        var withKlingon = request(BannerKind.INFO, Map.of("en", new BannerApi.Text("Hi", null), "tlh", new BannerApi.Text("nuqneH", null)));
        assertEquals(400, assertThrows(BannerException.class, () -> BannerRules.validate(withKlingon, EN_DE)).getStatus().value());

        // an empty language entry is "not translated", not an error
        var texts = BannerRules.validate(request(BannerKind.INFO,
                Map.of("en", new BannerApi.Text(" Hi ", "  "), "de", new BannerApi.Text("", ""))), EN_DE);
        assertEquals(Map.of("en", new BannerApi.Text("Hi", null)), texts);
    }

    @Test
    void lengthsLinksTimesAndRolesAreChecked() {
        var en = Map.of("en", new BannerApi.Text("x".repeat(121), null));
        assertThrows(BannerException.class, () -> BannerRules.validate(request(BannerKind.INFO, en), EN_DE));
        var longMessage = Map.of("en", new BannerApi.Text("t", "m".repeat(501)));
        assertThrows(BannerException.class, () -> BannerRules.validate(request(BannerKind.INFO, longMessage), EN_DE));

        assertTrue(BannerRules.isSafeLink("https://status.example.com/x"));
        assertTrue(BannerRules.isSafeLink("/help/maintenance"));
        assertFalse(BannerRules.isSafeLink("javascript:alert(1)"));
        assertFalse(BannerRules.isSafeLink("http://plain.example"));
        assertFalse(BannerRules.isSafeLink("//evil.example"));

        var backwards = new BannerApi.BannerRequest(BannerKind.INFO, true, NOW, NOW.minusSeconds(60), true, null, null,
                null, Map.of("en", new BannerApi.Text("t", null)), 0L);
        assertThrows(BannerException.class, () -> BannerRules.validate(backwards, EN_DE));

        assertEquals(List.of("USER", "ADMIN"), BannerRules.normalizeRoles(List.of("role_user", " Admin ", "USER")));
        assertThrows(BannerException.class, () -> BannerRules.normalizeRoles(List.of("USER,ADMIN")));
    }

    @Test
    void maintenanceIsNeverDismissible() {
        assertFalse(BannerRules.effectiveDismissible(BannerKind.MAINTENANCE, true));
        assertFalse(BannerRules.effectiveDismissible(BannerKind.MAINTENANCE, null));
        assertTrue(BannerRules.effectiveDismissible(BannerKind.INFO, null));
        assertFalse(BannerRules.effectiveDismissible(BannerKind.WARNING, false));
    }

    @Test
    void timeWindowDecidesTheStatus() {
        PlatformBanner b = banner(BannerKind.INFO, NOW);
        assertEquals("ACTIVE", BannerRules.status(b, NOW));
        b.setStartsAt(NOW.plusSeconds(1));
        assertEquals("SCHEDULED", BannerRules.status(b, NOW));
        b.setStartsAt(NOW.minusSeconds(60));
        b.setEndsAt(NOW);
        assertEquals("EXPIRED", BannerRules.status(b, NOW), "the end is exclusive");
        b.setEndsAt(NOW.plusSeconds(60));
        assertTrue(BannerRules.isLive(b, NOW));
        b.setEnabled(false);
        assertEquals("DISABLED", BannerRules.status(b, NOW));
        assertFalse(BannerRules.isLive(b, NOW));
    }

    @Test
    void audienceIsApplicationAndRoles() {
        PlatformBanner b = banner(BannerKind.INFO, NOW);
        assertTrue(BannerRules.addresses(b, null, Set.of()));
        b.setApplicationId(6L);
        assertFalse(BannerRules.addresses(b, null, Set.of("USER")), "an app banner stays inside its app");
        assertFalse(BannerRules.addresses(b, 7L, Set.of("USER")));
        assertTrue(BannerRules.addresses(b, 6L, Set.of("USER")));
        b.setRoles("ANALYST,SUPERVISOR");
        assertFalse(BannerRules.addresses(b, 6L, Set.of("USER")));
        assertFalse(BannerRules.addresses(b, 6L, Set.of("ADMIN")), "an audience, not a permission");
        assertTrue(BannerRules.addresses(b, 6L, Set.of("ROLE_supervisor")));
    }

    @Test
    void maintenanceFirstThenWarningThenInfoNewestFirst() {
        var oldInfo = banner(BannerKind.INFO, NOW.minusSeconds(100));
        var newInfo = banner(BannerKind.INFO, NOW);
        var warning = banner(BannerKind.WARNING, NOW.minusSeconds(500));
        var maintenance = banner(BannerKind.MAINTENANCE, NOW.minusSeconds(900));
        var list = new ArrayList<>(List.of(oldInfo, warning, newInfo, maintenance));
        list.sort(BannerRules.SCREEN_ORDER);
        assertEquals(List.of(maintenance, warning, newInfo, oldInfo), list);
    }
}
