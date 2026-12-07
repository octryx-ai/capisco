package ai.octryx.capisco.servicetarget;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.ontology.Stub;
import ai.octryx.capisco.workflow.event.WorkspaceEvents;
import ai.octryx.capisco.workflow.model.BusinessCalendar;
import ai.octryx.capisco.workflow.repository.BusinessCalendarRepository;
import ai.octryx.capisco.workflow.service.BusinessTimeTest;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.*;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Clocks of a response and a resolution target on one ticket, on the Bangkok office calendar: pausing while waiting
 * for the customer, breaching once, meeting late, reopening by each target's rule and versioned policies.
 */
class ServiceClocksTest {

    final MemoryTargets db = new MemoryTargets();
    final MutableClock now = new MutableClock(Instant.parse("2026-12-08T02:00:00Z"));
    final List<String> announced = new ArrayList<>();
    final List<String> audited = new ArrayList<>();
    final AuditTrailService audit = new AuditTrailService(null, null) {
        @Override public void record(String action, String type, String id, String details) { audited.add(action + " " + id); }
    };
    final WorkspaceEvents events = new WorkspaceEvents(null, null, null, null, null, null) {
        @Override public void publish(String type, long ws, Map<String, Object> payload, String key) {
            announced.add(type + ":" + payload.get("target") + ":" + key);
        }
    };
    final BusinessCalendar bangkok = BusinessTimeTest.bangkok();
    final BusinessCalendarRepository calendars = Stub.of(BusinessCalendarRepository.class)
            .on("findByName", a -> "Bangkok office".equals(a[0]) ? Optional.of(bangkok) : Optional.empty()).get();
    final WorkspaceAccess access = new WorkspaceAccess(null) {
        @Override public void requireBuild(Long workspaceId, String what) { }
        @Override public String username() { return "lea"; }
    };
    final ServiceTargetPolicies policies = new ServiceTargetPolicies(db.policies(), db.versions(), calendars, access, audit, now);
    final ServiceClocks clocks = new ServiceClocks(db.clocks(), db.events(), policies, calendars, events, audit, now);
    final ServiceClocks.Subject ticket = new ServiceClocks.Subject(1, "ticket", "T-7");

    void policy(long responseMinutes) {
        policies.save(1, "Standard", new PolicyDefinition("Bangkok office", List.of(
                new PolicyDefinition.Target("response", "First response", responseMinutes, 50, ReopenRule.KEEP),
                new PolicyDefinition.Target("resolution", "Resolution", 600, 80, ReopenRule.CONTINUE))), "initial");
    }

    ServiceClock clock(String key) {
        return db.clockRows.stream().filter(c -> c.getTargetKey().equals(key)).findFirst().orElseThrow();
    }

    int tick() {
        return clocks.tick(Runnable::run);
    }

    @Test
    @DisplayName("Due times count working hours; starting again keeps running clocks; a breach is announced once")
    void breachOnce() {
        policy(60);
        clocks.start(ticket, "Standard", "mail");
        assertEquals(Instant.parse("2026-12-08T03:00:00Z"), clock("response").getDueAt(), "Tuesday 10:00 Bangkok");
        assertTrue(clocks.start(ticket, "Standard", "mail").isEmpty(), "the second start changes nothing");
        now.set("2026-12-08T02:31:00Z");
        assertEquals(1, tick(), "the response target warns at half its time");
        now.set("2026-12-08T03:05:00Z");
        assertEquals(1, tick());
        assertEquals(0, tick(), "a breach is announced once");
        long id = clock("response").getId();
        assertEquals(List.of("target.warning:response:clock:" + id + ":1:target.warning",
                "target.breached:response:clock:" + id + ":1:target.breached"), announced, "keyed by clock and cycle");
        assertTrue(audited.contains("TARGET_BREACHED ticket/T-7"));
        clocks.meet(ticket, Set.of("response"), "lea");
        assertEquals(ClockState.MET, clock("response").getState());
        assertEquals("late", db.eventRows.get(db.eventRows.size() - 1).getDetail());
    }

    @Test
    @DisplayName("Waiting for the customer pauses the time: no breach while paused, the due time moves on by the pause")
    void pauseAndResume() {
        policy(60);
        clocks.start(ticket, "Standard", "mail");
        now.set("2026-12-08T02:20:00Z");
        clocks.pause(ticket, "Waiting for customer", "lea");
        assertNull(clock("resolution").getDueAt());
        now.set("2026-12-09T02:20:00Z");
        assertEquals(0, tick(), "a paused clock never breaches");
        clocks.resume(ticket, "mail");
        assertEquals(20, clock("response").getUsedMinutes());
        assertEquals(Instant.parse("2026-12-09T03:00:00Z"), clock("response").getDueAt(), "40 minutes were left");
        assertEquals(580, clocks.remaining(clock("resolution")));
    }

    @Test
    @DisplayName("Reopening keeps a met response and lets the resolution count on; a new policy version leaves running clocks alone")
    void reopenAndVersions() {
        policy(60);
        clocks.start(ticket, "Standard", "mail");
        now.set("2026-12-08T03:00:00Z");
        clocks.meet(ticket, List.of(), "lea");
        policy(30);
        assertEquals(2, db.versionRows.size());
        assertTrue(audited.contains("UPDATE 1/Standard"));
        now.set("2026-12-10T02:00:00Z");
        clocks.reopen(ticket, "mail");
        assertEquals(ClockState.MET, clock("response").getState(), "a first response stays met");
        assertEquals(ClockState.RUNNING, clock("resolution").getState());
        assertEquals(1, clock("resolution").getPolicyVersion(), "the clock keeps the version it started with");
        assertEquals(540, clocks.remaining(clock("resolution")), "an hour was used before");
    }

    @Test
    @DisplayName("A policy needs targets with valid keys, minutes and a known calendar")
    void invalidPolicies() {
        assertThrows(IllegalArgumentException.class, () -> policies.save(1, "Bad", new PolicyDefinition(null, List.of()), null));
        assertThrows(IllegalArgumentException.class, () -> policies.save(1, "Bad", new PolicyDefinition("Nowhere",
                List.of(new PolicyDefinition.Target("r", "R", 10, null, null))), null));
        assertThrows(IllegalArgumentException.class, () -> policies.save(1, "Bad", new PolicyDefinition(null,
                List.of(new PolicyDefinition.Target("R!", "R", 10, null, null))), null));
        assertThrows(IllegalArgumentException.class, () -> policies.save(1, "Bad", new PolicyDefinition(null,
                List.of(new PolicyDefinition.Target("r", "R", 0, null, null))), null));
        assertThrows(NoSuchElementException.class, () -> clocks.start(ticket, "Missing", "mail"));
    }

    static final class MutableClock extends Clock {
        private Instant now;
        MutableClock(Instant now) { this.now = now; }
        void set(String iso) { now = Instant.parse(iso); }
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    @Test
    @DisplayName("The node returns every clock of the object with state and due time, and Read changes nothing")
    void nodeOutput() {
        policy(60);
        ai.octryx.capisco.tenant.TenantContextService nobody = new ai.octryx.capisco.tenant.TenantContextService(null, null) {
            @Override public String getCurrentUsername() { return null; }
        };
        ServiceTargetsNode node = new ServiceTargetsNode(clocks, null,
                new ai.octryx.capisco.ontology.workflow.ObjectFieldCalls(null, nobody), null);
        Map<String, Object> started = node.execute(call(Map.of("operation", "start", "policy", "Standard")));
        assertEquals(List.of("response", "resolution"), started.get("changed"));
        Map<?, ?> response = (Map<?, ?>) ((Map<?, ?>) started.get("clocks")).get("response");
        assertEquals("running", response.get("state"));
        assertEquals("2026-12-08T03:00:00Z", response.get("dueAt"));
        assertEquals(60L, response.get("remaining"));
        node.execute(call(Map.of("operation", "pause", "reason", "Waiting for customer")));
        Map<String, Object> read = node.execute(call(Map.of("operation", "read")));
        assertEquals(List.of(), read.get("changed"), "read changes nothing");
        Map<?, ?> paused = (Map<?, ?>) ((Map<?, ?>) read.get("clocks")).get("resolution");
        assertEquals("paused", paused.get("state"));
        assertNull(paused.get("dueAt"), "a paused clock has no due time");
    }

    static ai.octryx.capisco.moduleapi.workflow.NodeCall call(Map<String, Object> settings) {
        Map<String, Object> all = new HashMap<>(settings);
        all.put("objectType", "ticket");
        all.put("objectId", "T-7");
        return new ai.octryx.capisco.moduleapi.workflow.NodeCall("targets", all, Map.of(), "system", 1L, 9L);
    }

    @Test
    @DisplayName("Change policy: running clocks keep the time used and count the new target from now; met ones stay")
    void changePolicy() {
        policy(60);
        policies.save(1, "Critical", new PolicyDefinition(null, List.of(
                new PolicyDefinition.Target("response", "First response", 15, 80, ReopenRule.KEEP),
                new PolicyDefinition.Target("resolution", "Resolution", 240, 80, ReopenRule.CONTINUE))), "initial");
        clocks.start(ticket, "Standard", "mail");
        now.set("2026-12-08T02:20:00Z");
        clocks.meet(ticket, Set.of("response"), "lea");
        now.set("2026-12-08T03:00:00Z");
        List<ServiceClock> changed = clocks.change(ticket, "Critical", "lea");
        assertEquals(List.of("resolution"), changed.stream().map(ServiceClock::getTargetKey).toList(), "met stays met");
        ServiceClock resolution = clock("resolution");
        assertEquals("Critical", resolution.getPolicyName());
        assertNull(resolution.getCalendar(), "the new policy counts around the clock");
        assertEquals(Instant.parse("2026-12-08T06:00:00Z"), resolution.getDueAt(), "60 of 240 minutes used, 180 left");
        assertEquals(ClockState.MET, clock("response").getState());
        assertEquals("Standard", clock("response").getPolicyName());
        assertTrue(clocks.change(ticket, "Critical", "lea").isEmpty(), "the same policy again changes nothing");
        assertEquals(ServiceClockEvent.Kind.CHANGED, db.eventRows.get(db.eventRows.size() - 1).getKind());
    }
}
