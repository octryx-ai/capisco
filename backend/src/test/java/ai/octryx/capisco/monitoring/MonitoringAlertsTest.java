package ai.octryx.capisco.monitoring;

import ai.octryx.capisco.notification.NotificationTarget;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import ai.octryx.capisco.user.User;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The alert poller's rules without a database: one notification per alert however often it is seen, one resolve,
 * flapping stays quiet, an origin never resolves another's alerts, a lost insert race says nothing - and who hears of
 * which alert (platform administrators all, a tenant only its own, nobody but the platform administrators without a tenant label).
 */
class MonitoringAlertsTest {

    static final Instant T0 = Instant.parse("2026-11-04T10:00:00Z");

    /** In-memory store with the unique fingerprint of the table. */
    static final class Store implements MonitoringAlertState.Store {
        final Map<String, MonitoringAlert> rows = new LinkedHashMap<>();
        int saves;
        String raceOn;

        public Optional<MonitoringAlert> find(String fp) { return Optional.ofNullable(rows.get(fp)); }

        public List<MonitoringAlert> firing() { return rows.values().stream().filter(a -> a.getResolvedAt() == null).toList(); }

        public MonitoringAlert save(MonitoringAlert a) {
            if (a.getId() == null && a.getFingerprint().equals(raceOn)) {
                rows.put(a.getFingerprint(), copyOf(a, 99L)); // the other instance won
                throw new DataIntegrityViolationException("uk_monitoring_alert_fingerprint");
            }
            if (a.getId() == null) a.setId((long) rows.size() + 1);
            rows.put(a.getFingerprint(), a);
            saves++;
            return a;
        }

        static MonitoringAlert copyOf(MonitoringAlert a, long id) {
            var c = new MonitoringAlert();
            c.setId(id);
            c.setFingerprint(a.getFingerprint());
            c.setOrigin(a.getOrigin());
            c.setAlertname(a.getAlertname());
            c.setFiringSince(a.getFiringSince());
            c.setLastSeenAt(a.getLastSeenAt());
            return c;
        }
    }

    static final class Notifier implements MonitoringAlertState.Notifier {
        final List<String> fired = new ArrayList<>();
        final List<String> resolved = new ArrayList<>();

        public void fired(FiringAlert a) { fired.add(a.alertname()); }

        public void resolved(MonitoringAlert a) { resolved.add(a.getAlertname()); }
    }

    static FiringAlert alert(String name, String tenant) {
        var row = new LinkedHashMap<String, Object>();
        row.put("alertname", name);
        row.put("alertstate", "firing");
        row.put("severity", "critical");
        row.put("tenant", tenant);
        row.put("value", 1.0);
        row.put("time", "2026-11-04T10:00:00Z");
        return FiringAlert.fromRow("app-metrics", row);
    }

    @Test
    void theSameFiringAlertIsNotifiedOnceAndResolvedOnce() {
        var store = new Store();
        var notifier = new Notifier();
        var state = new MonitoringAlertState(store, notifier);
        var fallback = alert("HighErrorRate", "1002");
        var out = state.apply(List.of(fallback), MonitoringAlert.ORIGIN_STORE, T0);
        assertTrue(out.changed());
        assertEquals(List.of("HighErrorRate"), notifier.fired);
        int saves = store.saves;
        for (int i = 1; i <= 5; i++) {
            var again = state.apply(List.of(alert("HighErrorRate", "1002")), MonitoringAlert.ORIGIN_STORE, T0.plusSeconds(30L * i));
            assertFalse(again.changed());
            assertEquals(1, again.firing());
        }
        assertEquals(1, notifier.fired.size(), "seen six times, notified once");
        assertEquals(saves, store.saves, "a calm poll writes nothing");
        assertTrue(state.apply(List.of(), MonitoringAlert.ORIGIN_STORE, T0.plusSeconds(400)).changed());
        assertFalse(state.apply(List.of(), MonitoringAlert.ORIGIN_STORE, T0.plusSeconds(430)).changed());
        assertEquals(List.of("HighErrorRate"), notifier.resolved, "resolved once");
        assertNotNull(store.rows.get(fallback.fingerprint()).getResolvedAt());
        assertNotNull(store.rows.get(fallback.fingerprint()).getNotifiedAt());
    }

    @Test
    void flappingIsReopenedQuietlyLaterWithANewNotification() {
        var store = new Store();
        var notifier = new Notifier();
        var state = new MonitoringAlertState(store, notifier);
        state.apply(List.of(alert("HighLatency", "1001")), MonitoringAlert.ORIGIN_STORE, T0);
        state.apply(List.of(), MonitoringAlert.ORIGIN_STORE, T0.plusSeconds(60));
        state.apply(List.of(alert("HighLatency", "1001")), MonitoringAlert.ORIGIN_STORE, T0.plusSeconds(120));
        assertEquals(1, notifier.fired.size(), "back within minutes: no second bell entry");
        state.apply(List.of(), MonitoringAlert.ORIGIN_STORE, T0.plusSeconds(180));
        var later = T0.plusSeconds(180).plus(MonitoringAlertState.RENOTIFY_AFTER).plusSeconds(1);
        assertTrue(state.apply(List.of(alert("HighLatency", "1001")), MonitoringAlert.ORIGIN_STORE, later).changed());
        assertEquals(2, notifier.fired.size());
        assertEquals(1, store.rows.size(), "one row per alert identity");
    }

    @Test
    void lastSeenIsRefreshedRarely() {
        var store = new Store();
        var state = new MonitoringAlertState(store, new Notifier());
        var a = alert("AppServiceDown", null);
        state.apply(List.of(a), MonitoringAlert.ORIGIN_STORE, T0);
        state.apply(List.of(a), MonitoringAlert.ORIGIN_STORE, T0.plus(MonitoringAlertState.SEEN_EVERY).plusSeconds(1));
        assertEquals(T0.plus(MonitoringAlertState.SEEN_EVERY).plusSeconds(1), store.rows.get(a.fingerprint()).getLastSeenAt());
    }

    @Test
    void anOriginNeverResolvesTheOthersAlerts() {
        var store = new Store();
        var notifier = new Notifier();
        var state = new MonitoringAlertState(store, notifier);
        var own = new FiringAlert(FiringAlert.fingerprint("capisco", Map.of("alertname", "CapiscoMetricsUnavailable")),
                MonitoringAlert.ORIGIN_CAPISCO, "CapiscoMetricsUnavailable", "warning", null, Map.of());
        state.apply(List.of(own), MonitoringAlert.ORIGIN_CAPISCO, T0);
        state.apply(List.of(alert("NoTraffic", "1002")), MonitoringAlert.ORIGIN_STORE, T0);
        state.apply(List.of(), MonitoringAlert.ORIGIN_STORE, T0.plusSeconds(60));
        assertEquals(List.of("NoTraffic"), notifier.resolved);
        state.apply(List.of(), MonitoringAlert.ORIGIN_CAPISCO, T0.plusSeconds(90));
        assertEquals(List.of("NoTraffic", "CapiscoMetricsUnavailable"), notifier.resolved);
    }

    @Test
    void theInstanceThatLosesTheInsertSaysNothing() {
        var store = new Store();
        var notifier = new Notifier();
        var a = alert("AppEventsNotSent", null);
        store.raceOn = a.fingerprint();
        var out = new MonitoringAlertState(store, notifier).apply(List.of(a), MonitoringAlert.ORIGIN_STORE, T0);
        assertFalse(out.changed());
        assertTrue(notifier.fired.isEmpty());
    }

    @Test
    void aFailingNotifierDoesNotTurnIntoANotificationEveryPoll() {
        var store = new Store();
        int[] calls = {0};
        var state = new MonitoringAlertState(store, new MonitoringAlertState.Notifier() {
            public void fired(FiringAlert a) { calls[0]++; throw new IllegalArgumentException("nobody"); }
            public void resolved(MonitoringAlert a) { }
        });
        var a = alert("JobFailed", "1002");
        state.apply(List.of(a), MonitoringAlert.ORIGIN_STORE, T0);
        state.apply(List.of(a), MonitoringAlert.ORIGIN_STORE, T0.plusSeconds(30));
        assertEquals(1, calls[0]);
    }

    @Test
    void fingerprintIsTheNameAndLabelsNotTheSampleOrState() {
        var a = alert("HighErrorRate", "1002");
        var row = new LinkedHashMap<String, Object>(Map.of("alertname", "HighErrorRate", "alertstate", "pending",
                "severity", "critical", "tenant", "1002", "value", 7.0, "series", "x"));
        assertEquals(a.fingerprint(), FiringAlert.fromRow("app-metrics", row).fingerprint());
        assertNotEquals(a.fingerprint(), alert("HighErrorRate", "1001").fingerprint());
        assertNull(FiringAlert.fromRow("app-metrics", Map.of("severity", "critical")));
        assertEquals("1002", a.tenantKey());
        assertNull(alert("AppServiceDown", null).tenantKey());
    }

    // ---------------------------------------------------------------- recipients

    static Tenant tenant(long id, String name, Long parent, String key) {
        var t = new Tenant(name, parent);
        t.setId(id);
        t.setExternalKey(key);
        return t;
    }

    static User user(String name, Tenant assigned, String... roles) {
        var u = new User(name, name + "@example.test", "x");
        u.setRoles(new HashSet<>(Arrays.asList(roles)));
        u.setAssignedTenant(assigned);
        return u;
    }

    final Tenant root = tenant(1, "Root", null, null);
    final Tenant west = tenant(10, "Tenant A", 1L, "1002");
    final Tenant westSub = tenant(11, "Tenant A Sub", 10L, "1011");
    final Tenant east = tenant(20, "Tenant B", 1L, "1001");
    final List<Tenant> register = List.of(root, west, westSub, east);

    TenantScopeSnapshot scope(User u) {
        if (u.getAssignedTenant() == null) return TenantScopeSnapshot.nobody();
        long id = u.getAssignedTenant().getId();
        return TenantScopeSnapshot.of(id == 10 ? List.of(10L, 11L) : List.of(id));
    }

    @Test
    void adminsHearEverythingTenantsOnlyTheirSubtreeNobodyElse() {
        var admin = user("admin", null, "ADMIN");
        var westAdmin = user("west-admin", west, "MONITORING_VIEWER");
        var westSubAdmin = user("westsub-admin", westSub, "ROLE_monitoring_viewer");
        var eastAdmin = user("east-admin", east, "MONITORING_VIEWER");
        var westViewer = user("west-analyst", west, "Analyst");
        var unassigned = user("loose", null, "MONITORING_VIEWER");
        var inactive = user("gone", west, "MONITORING_VIEWER");
        inactive.setActive(false);
        var users = List.of(admin, westAdmin, westSubAdmin, eastAdmin, westViewer, unassigned, inactive);
        var roles = Set.of("MONITORING_VIEWER");

        var forWestSub = AlertRecipients.of("1011", users, register, this::scope, roles);
        assertEquals(List.of(new NotificationTarget("admin", 1L)), forWestSub.admins(), "an admin without tenant: a platform administrator");
        assertEquals(List.of("west-admin", "westsub-admin"), forWestSub.tenantUsers().stream().map(NotificationTarget::username).toList(),
                "the parent tenant sees its sub-tenant, the sub-tenant itself");
        assertTrue(forWestSub.tenantUsers().stream().allMatch(t -> t.tenantId() == 11L));

        var forWest = AlertRecipients.of("1002", users, register, this::scope, roles);
        assertEquals(List.of("west-admin"), forWest.tenantUsers().stream().map(NotificationTarget::username).toList(),
                "never upward: the sub-tenant does not see the parent");

        var platform = AlertRecipients.of(null, users, register, this::scope, roles);
        assertEquals(1, platform.admins().size());
        assertTrue(platform.tenantUsers().isEmpty(), "no tenant label: platform administrators only");

        var unknown = AlertRecipients.of("77", users, register, this::scope, roles);
        assertTrue(unknown.tenantUsers().isEmpty());

        var dup = new ArrayList<>(register);
        dup.add(tenant(30, "Copy", 1L, "1001"));
        assertTrue(AlertRecipients.of("1001", users, dup, this::scope, roles).tenantUsers().isEmpty(),
                "a key that names two tenants is ambiguous: platform administrators only");
    }

    @Test
    void textsFillPlaceholdersAndFallBack() {
        var texts = new AlertTexts((lang, key) -> lang.equals("fr") && key.equals("monitoring.alert.generic.title")
                ? Optional.of("Alerte {{alertname}} chez {{tenant}}") : Optional.empty());
        var params = AlertTexts.params("HighErrorRate", Map.of("tenant", "1002"), "Tenant A");
        assertEquals("Alerte HighErrorRate chez Tenant A", texts.text("fr", AlertTexts.titleKey("HighErrorRate"), params, "x"));
        assertEquals("Monitoring alert HighErrorRate (Tenant A)",
                texts.text("en", AlertTexts.titleKey("HighErrorRate"), params, AlertTexts.defaultTitle(params)));
        assertEquals("monitoring.alert.generic.title", AlertTexts.titleKey("SomethingNew"));
        assertEquals("job – ok", AlertTexts.fill("job {{job}} ok", Map.of()), "a missing value is a dash, never the placeholder");
        assertEquals(Duration.ofMinutes(10), MonitoringAlertState.RENOTIFY_AFTER);
    }
}
