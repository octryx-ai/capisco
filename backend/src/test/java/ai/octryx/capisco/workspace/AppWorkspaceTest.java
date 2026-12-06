package ai.octryx.capisco.workspace;

import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ApplicationService;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;

import java.lang.reflect.Proxy;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class AppWorkspaceTest {

    // ---- fakes (the project excludes Mockito) ----

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> type, Map<String, java.util.function.Function<Object[], Object>> answers) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[]{type}, (p, m, a) -> {
            var answer = answers.get(m.getName());
            if (answer != null) return answer.apply(a);
            if (m.getName().equals("toString")) return type.getSimpleName() + "Fake";
            throw new UnsupportedOperationException(m.getName());
        });
    }

    private static AppWorkspace ws(long id, String key, boolean builtIn, Long... apps) {
        AppWorkspace w = new AppWorkspace();
        try {
            var f = AppWorkspace.class.getDeclaredField("id");
            f.setAccessible(true); f.set(w, id); } catch (Exception e) { throw new RuntimeException(e); }
        w.setKey(key); w.setName(key);
        w.setIcon("LayoutGrid");
        w.setColor(AppWorkspaceRules.COLORS.get(0)); w.setBuiltIn(builtIn);
        w.setApplicationIds(List.of(apps));
        return w;
    }

    private static Map<String, Object> app(long id) { Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("name", "App " + id);
        return m; }

    private static AppWorkspaceService service(List<AppWorkspace> stored, List<Long> visibleAppIds, List<Long> allAppIds) {
        AppWorkspaceRepository repo = proxy(AppWorkspaceRepository.class, Map.of(
            "findAllByOrderBySortOrderAscNameAsc", a -> stored,
            "findByKey", a -> stored.stream().filter(w -> w.getKey().equals(a[0])).findFirst(),
            "findById", a -> stored.stream().filter(w -> w.getId().equals(a[0])).findFirst(),
            "save", a -> a[0]));
        ApplicationRepository apps =
                proxy(
                        ApplicationRepository.class,
                        Map.of(
                                "findAll",
                                a ->
                                        allAppIds.stream()
                                                .map(
                                                        id -> {
                                                            Application x = new Application();
                                                            x.setId(id);
                                                            x.setName("App " + id);
                                                            return x;
                                                        })
                                                .toList()));
        ApplicationService applicationService = new ApplicationService(null, null, null, null, null) {
            @Override public List<Map<String, Object>> getApplicationsForRoles(Set<String> roles) {
                return visibleAppIds.stream().map(AppWorkspaceTest::app).toList();
            }
        };
        return new AppWorkspaceService(repo, applicationService, apps);
    }

    private static List<String> keys(List<Map<String, Object>> list) {
        return list.stream().map(m -> String.valueOf(m.get("key"))).toList();
    }

    @SuppressWarnings("unchecked")
    private static List<Object> appIds(Map<String, Object> ws) {
        return ((List<Map<String, Object>>) ws.get("applications"))
                .stream().map(m -> m.get("id")).toList();
    }

    // ---- visibility ----

    @Test void userSeesOnlyWorkspacesWithAnApplicationTheyMayOpenInWorkspaceOrder() {
        var stored =
                List.of(
                        ws(1, "sales-ops", false, 3L, 1L),
                        ws(2, "rule-eng", false, 2L),
                        ws(9, "administration", true));
        var mine =
                service(stored, List.of(1L, 3L), List.of(1L, 2L, 3L)).mine(Set.of("SALES_ANALYST"), null);
        assertEquals(List.of("sales-ops"), keys(mine));
        assertEquals(List.of(3L, 1L), appIds(mine.get(0)));
    }

    @Test void membersSeeTheirWorkspaceWithTheirRoleButNotTheMemberLists() {
        AppWorkspace shop = ws(1, "shop", false, 7L);
        shop.setOwners(List.of("olga"));
        shop.setBuilders(List.of("bea"));
        var stored = List.of(shop, ws(2, "plant", false, 8L));
        var service = service(stored, List.of(), List.of(7L, 8L));
        var owner = service.mine(Set.of("USER"), "olga");
        assertEquals(List.of("shop"), keys(owner), "a member sees the workspace even without an application to open");
        assertEquals("owner", owner.get(0).get("myRole"));
        assertFalse(owner.get(0).containsKey("owners"));
        assertEquals("builder", service.mine(Set.of("USER"), "bea").get(0).get("myRole"));
        assertEquals(List.of(), keys(service.mine(Set.of("USER"), "uwe")));
    }

    @Test void adminWorkspaceOnlyForAdminsEvenWhenEmpty() {
        // Repository order = sort order; the seeded administration workspace has 10000, so it comes last.
        var stored = List.of(ws(1, "sales-ops", false, 1L), ws(9, "administration", true));
        assertEquals(
                List.of("sales-ops"),
                keys(service(stored, List.of(1L), List.of(1L)).mine(Set.of("USER"), null)));
        assertEquals(
                List.of("sales-ops", "administration"),
                keys(service(stored, List.of(1L), List.of(1L)).mine(Set.of("ADMIN", "USER"), null)));
    }

    @Test void applicationsInNoWorkspaceAreNeverHidden() {
        var stored = List.of(ws(1, "sales-ops", false, 1L), ws(9, "administration", true));
        var mine = service(stored, List.of(1L, 2L, 4L), List.of(1L, 2L, 4L)).mine(Set.of("ADMIN"), null);
        assertEquals(List.of("sales-ops", "applications", "administration"), keys(mine));
        assertEquals(List.of(2L, 4L), appIds(mine.get(1)));
        // With no workspace configured at all, everything is in one "Applications" workspace.
        assertEquals(
                List.of("applications"),
                keys(service(List.of(), List.of(1L), List.of(1L)).mine(Set.of("USER"), null)));
    }

    // ---- validation ----

    @Test void validationRejectsUnsafeOrUnknownInput() {
        Set<Long> known = Set.of(1L, 2L);
        var ok =
                new AppWorkspaceRules.Input(
                        "sales-ops",
                        "Sales Operations",
                        null,
                        "ShieldAlert",
                        "#43539C",
                        10,
                        List.of(1L, 2L), null);
        assertTrue(AppWorkspaceRules.problems(ok, known).isEmpty());
        assertFalse(
                AppWorkspaceRules.problems(
                                new AppWorkspaceRules.Input(
                                        "Sales Ops",
                                        "x",
                                        null,
                                        "ShieldAlert",
                                        "#43539c",
                                        null,
                                        List.of(), null),
                                known)
                        .isEmpty());
        assertFalse(
                AppWorkspaceRules.problems(
                                new AppWorkspaceRules.Input(
                                        "ok",
                                        "x",
                                        null,
                                        "<svg onload=x>",
                                        "#43539c",
                                        null,
                                        List.of(), null),
                                known)
                        .isEmpty());
        assertFalse(
                AppWorkspaceRules.problems(
                                new AppWorkspaceRules.Input(
                                        "ok", "x", null, "Box", "red", null, List.of(), null),
                                known)
                        .isEmpty());
        assertFalse(
                AppWorkspaceRules.problems(
                                new AppWorkspaceRules.Input(
                                        "ok", "x", null, "Box", "#43539c", null, List.of(7L), null),
                                known)
                        .isEmpty());
        assertFalse(
                AppWorkspaceRules.problems(
                                new AppWorkspaceRules.Input(
                                        "ok", "x", null, "Box", "#43539c", null, List.of(1L, 1L), null),
                                known)
                        .isEmpty());
        assertFalse(
                AppWorkspaceRules.problems(
                                new AppWorkspaceRules.Input(
                                        "ok", " ", null, "Box", "#43539c", null, List.of(), null),
                                known)
                        .isEmpty());
    }

    /** A workspace opens its own start path; only an address inside the application is accepted. */
    @Test void startPathMustStayInsideTheApplication() {
        Set<Long> known = Set.of();
        for (String path : Arrays.asList(null, "", " /page/12 ", "/apps/plant/cockpit?tab=2")) {
            assertTrue(AppWorkspaceRules.problems(
                    new AppWorkspaceRules.Input("ok", "x", null, "Box", "#43539c", null, List.of(), path), known).isEmpty(),
                    String.valueOf(path));
        }
        for (String path : List.of("//elsewhere.example", "/\\elsewhere.example", "https://elsewhere.example",
                "javascript:alert(1)", "/page/1 2", "page/12")) {
            assertFalse(AppWorkspaceRules.problems(
                    new AppWorkspaceRules.Input("ok", "x", null, "Box", "#43539c", null, List.of(), path), known).isEmpty(),
                    path);
        }
        assertEquals("/page/12", AppWorkspaceRules.normalizeStartPath(" /page/12 "));
        assertNull(AppWorkspaceRules.normalizeStartPath("  "));
    }

    @Test void theStartPathIsStoredAndHandedToTheWorkspaceList() {
        AppWorkspace stored = ws(1, "sales-ops", false, 1L);
        var svc = service(List.of(stored), List.of(1L), List.of(1L));
        svc.update(1L, new AppWorkspaceRules.Input("sales-ops", "Sales", null, "Box", "#43539c", null, List.of(1L), " /page/7 "));
        assertEquals("/page/7", stored.getStartPath());
        assertEquals("/page/7", svc.mine(Set.of("USER"), null).get(0).get("startPath"));
    }

    @Test void anyHexColourIsAcceptedAndNormalised() {
        Set<Long> known = Set.of();
        for (String c : List.of("#ff0000", "#F0A", " #4a9 ", "#AbCdEf")) {
            assertTrue(
                    AppWorkspaceRules.problems(
                                    new AppWorkspaceRules.Input(
                                            "ok", "x", null, "Box", c, null, List.of(), null),
                                    known)
                            .isEmpty(),
                    c);
        }
        for (String c :
                Arrays.asList(
                        null,
                        "",
                        "ff0000",
                        "#ff00",
                        "#gggggg",
                        "#ff00000",
                        "rgb(1,2,3)",
                        "#ff0000;x")) {
            assertFalse(
                    AppWorkspaceRules.problems(
                                    new AppWorkspaceRules.Input(
                                            "ok", "x", null, "Box", c, null, List.of(), null),
                                    known)
                            .isEmpty(),
                    String.valueOf(c));
        }
        assertEquals("#ff00aa", AppWorkspaceRules.normalizeColor("#F0A"));
        assertEquals("#abcdef", AppWorkspaceRules.normalizeColor(" #AbCdEf "));
        assertNull(AppWorkspaceRules.normalizeColor("#12345"));
    }

    @Test void keysMustBeUniqueAndTheFallbackKeyIsReserved() {
        var stored = List.of(ws(1, "sales-ops", false, 1L));
        var svc = service(stored, List.of(1L), List.of(1L));
        assertFalse(
                svc.problems(
                                new AppWorkspaceRules.Input(
                                        "sales-ops",
                                        "Other",
                                        null,
                                        "Box",
                                        "#43539c",
                                        null,
                                        List.of(), null),
                                2L)
                        .isEmpty());
        assertTrue(
                svc.problems(
                                new AppWorkspaceRules.Input(
                                        "sales-ops",
                                        "Same",
                                        null,
                                        "Box",
                                        "#43539c",
                                        null,
                                        List.of(), null),
                                1L)
                        .isEmpty());
        assertFalse(
                svc.problems(
                                new AppWorkspaceRules.Input(
                                        "applications",
                                        "X",
                                        null,
                                        "Box",
                                        "#43539c",
                                        null,
                                        List.of(), null),
                                null)
                        .isEmpty());
    }

    @Test void everyWorkspaceColourKeepsWhiteIconsReadable() {
        for (String c : AppWorkspaceRules.COLORS) {
            double[] rgb = {
                Integer.parseInt(c.substring(1, 3), 16) / 255.0,
                Integer.parseInt(c.substring(3, 5), 16) / 255.0,
                Integer.parseInt(c.substring(5, 7), 16) / 255.0
            };
            double l = 0; double[] w = { 0.2126, 0.7152, 0.0722 };
            for (int i = 0; i < 3; i++) l += w[i] * (rgb[i] <= 0.03928 ? rgb[i] / 12.92 : Math.pow((rgb[i] + 0.055) / 1.055, 2.4));
            assertTrue(1.05 / (l + 0.05) >= 4.5, c);
        }
    }

    @Test void readsForEveryoneWritesForAdmins() throws Exception {
        assertEquals(
                "isAuthenticated()",
                AppWorkspaceController.class
                        .getMethod("mine")
                        .getAnnotation(PreAuthorize.class)
                        .value());
        for (var m :
                List.of(
                        AppWorkspaceController.class.getMethod("all"),
                        AppWorkspaceController.class.getMethod(
                                "create", AppWorkspaceRules.Input.class),
                        AppWorkspaceController.class.getMethod(
                                "update", Long.class, AppWorkspaceRules.Input.class),
                        AppWorkspaceController.class.getMethod("delete", Long.class)))
            assertEquals(
                    "hasRole('ADMIN')", m.getAnnotation(PreAuthorize.class).value(), m.getName());
    }

    // ---- texts for the translation service ----

    @Test void typedTextsAreTheEnglishSourceUnderStableKeys() {
        AppWorkspace w = ws(3, "sales-ops", false);
        w.setName("Sales Operations"); w.setDescription("Review alerts");
        assertEquals(
                Map.of(
                        "workspace.sales-ops.name",
                        "Sales Operations",
                        "workspace.sales-ops.description",
                        "Review alerts"),
                AppWorkspaceTexts.textsOf(w));
        w.setDescription(" ");
        assertEquals(Set.of("workspace.sales-ops.name"), AppWorkspaceTexts.textsOf(w).keySet());
    }

    @Test void aTextThatCannotBeStoredNeverFailsTheSave() {
        var saved = new ArrayList<String>();
        var store = new ai.octryx.capisco.i18n.service.TranslationService(null, null) {
            @Override public ai.octryx.capisco.i18n.model.TranslationEntry saveTranslation(String lang, String ns, String key, String value) {
                if (key.endsWith(".description")) throw new IllegalStateException("db down");
                saved.add(lang + ":" + ns + ":" + key + "=" + value);
                return null;
            }
            @Override public String getTranslation(String lang, String ns, String key) { return null; }
            @Override public Set<String> getAllLanguages() { return Set.of("en", "de"); }
            @Override public void deleteTranslation(String lang, String ns, String key) { }
        };
        AppWorkspace w = ws(3, "sales-ops", false);
        w.setName("Sales Operations");
        w.setDescription("Alerts");
        assertEquals(1, new AppWorkspaceTexts(store).register(w));
        assertEquals(List.of("en:translation:workspace.sales-ops.name=Sales Operations"), saved);
    }

    /** In-memory translation store: language -> key -> text. */
    private static ai.octryx.capisco.i18n.service.TranslationService memoryStore(Map<String, Map<String, String>> rows) {
        return new ai.octryx.capisco.i18n.service.TranslationService(null, null) {
            @Override public ai.octryx.capisco.i18n.model.TranslationEntry saveTranslation(String lang, String ns, String key, String value) {
                rows.computeIfAbsent(lang, l -> new HashMap<>()).put(key, value); return null;
            }
            @Override public String getTranslation(String lang, String ns, String key) { return rows.getOrDefault(lang, Map.of()).get(key); }
            @Override public Set<String> getAllLanguages() { return rows.keySet(); }
            @Override public void deleteTranslation(String lang, String ns, String key) { rows.getOrDefault(lang, new HashMap<>()).remove(key); }
        };
    }

    @Test void aChangedEnglishTextDropsItsOutdatedTranslationsAndDeleteRemovesAll() {
        Map<String, Map<String, String>> rows = new HashMap<>();
        rows.put(
                "en",
                new HashMap<>(
                        Map.of("workspace.ops.name", "Ops", "workspace.ops.description", "Old")));
        rows.put(
                "de",
                new HashMap<>(
                        Map.of(
                                "workspace.ops.name",
                                "Betrieb",
                                "workspace.ops.description",
                                "Alt")));
        var texts = new AppWorkspaceTexts(memoryStore(rows));
        AppWorkspace w = ws(3, "ops", false); w.setName("Ops"); w.setDescription("Review alerts");
        texts.register(w);
        assertEquals(
                "Betrieb",
                rows.get("de").get("workspace.ops.name")); // unchanged text keeps its translation
        assertNull(
                rows.get("de")
                        .get(
                                "workspace.ops.description")); // changed text: outdated translation
                                                               // dropped
        assertEquals("Review alerts", rows.get("en").get("workspace.ops.description"));
        w.setDescription(""); texts.register(w);
        assertNull(
                rows.get("en")
                        .get("workspace.ops.description")); // blank description removes its key
        texts.remove("ops");
        assertTrue(rows.get("en").isEmpty() && rows.get("de").isEmpty());
    }

    @Test void theKeyIsFixedOnceTheWorkspaceExists() {
        var stored = new ArrayList<>(List.of(ws(1, "sales-ops", false, 1L)));
        AppWorkspaceRepository repo = proxy(AppWorkspaceRepository.class, Map.of(
            "findById", a -> stored.stream().filter(w -> w.getId().equals(a[0])).findFirst(),
            "save", a -> a[0]));
        ApplicationService apps = new ApplicationService(null, null, null, null, null) {
            @Override public List<Map<String, Object>> getApplicationsForRoles(Set<String> roles) { return List.of(); }
        };
        var svc = new AppWorkspaceService(repo, apps, null);
        var updated =
                svc.update(
                                1L,
                                new AppWorkspaceRules.Input(
                                        "renamed",
                                        "Sales",
                                        null,
                                        "Box",
                                        "#43539c",
                                        10,
                                        List.of(1L), null))
                        .orElseThrow();
        assertEquals("sales-ops", updated.getKey());
        assertEquals("Sales", updated.getName());
    }

    @Test void administrationComesLastWhateverItsSortOrder() {
        AppWorkspace admin = ws(9, "administration", true); admin.setSortOrder(0);
        AppWorkspace ops = ws(1, "ops", false, 1L); ops.setSortOrder(10000);
        var mine = service(List.of(admin, ops), List.of(1L), List.of(1L)).mine(Set.of("ADMIN"), null);
        assertEquals(List.of("ops", "administration"), keys(mine));
    }
}
