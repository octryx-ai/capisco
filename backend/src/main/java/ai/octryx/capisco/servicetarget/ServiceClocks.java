package ai.octryx.capisco.servicetarget;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.servicetarget.ServiceClockEvent.Kind;
import ai.octryx.capisco.workflow.event.CoreEvents;
import ai.octryx.capisco.workflow.event.WorkspaceEvents;
import ai.octryx.capisco.workflow.repository.BusinessCalendarRepository;
import ai.octryx.capisco.workflow.service.BusinessTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.*;

/**
 * The clocks of service targets per object: started from a policy, paused and resumed, met, reopened by each target's
 * rule. Every step is kept as a clock event; the due check warns and breaches once per cycle.
 */
@Service
public class ServiceClocks {

    /** The object a clock measures: its type, its id and the workspace the clock belongs to. */
    public record Subject(long workspaceId, String type, String id) { }

    private final ServiceClockRepository clocks;
    private final ServiceClockEventRepository events;
    private final ServiceTargetPolicies policies;
    private final BusinessCalendarRepository calendars;
    private final WorkspaceEvents announcements;
    private final AuditTrailService audit;
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public ServiceClocks(ServiceClockRepository clocks, ServiceClockEventRepository events, ServiceTargetPolicies policies,
                         BusinessCalendarRepository calendars, WorkspaceEvents announcements, AuditTrailService audit) {
        this(clocks, events, policies, calendars, announcements, audit, Clock.systemUTC());
    }

    ServiceClocks(ServiceClockRepository clocks, ServiceClockEventRepository events, ServiceTargetPolicies policies,
                  BusinessCalendarRepository calendars, WorkspaceEvents announcements, AuditTrailService audit, Clock clock) {
        this.clocks = clocks;
        this.events = events;
        this.policies = policies;
        this.calendars = calendars;
        this.announcements = announcements;
        this.audit = audit;
        this.clock = clock;
    }

    /** Starts every target of the policy that has no clock on the object yet; clocks already there stay as they are. */
    @Transactional
    public List<ServiceClock> start(Subject s, String policyName, String actor) {
        ServiceTargetPolicies.Current current = policies.active(s.workspaceId(), policyName)
                .orElseThrow(() -> new NoSuchElementException("No active service target policy '" + policyName + "'"));
        Map<String, ServiceClock> existing = byTarget(s);
        Instant now = clock.instant();
        List<ServiceClock> started = new ArrayList<>();
        for (PolicyDefinition.Target target : current.definition().targets()) {
            if (existing.containsKey(target.key())) continue;
            ServiceClock c = new ServiceClock(s.workspaceId(), s.type(), s.id(), current.policy(), current.definition(), target);
            c.start(now, time(c.getCalendar()));
            c = clocks.save(c);
            record(c, Kind.STARTED, now, actor, current.policy().getName() + " v" + current.policy().getVersion());
            started.add(c);
        }
        return started;
    }

    /**
     * Moves the object to another policy: running and paused clocks take its targets with the time they used so far,
     * targets without a clock start, met ones stay met. A clock of a target the new policy lacks keeps running.
     */
    @Transactional
    public List<ServiceClock> change(Subject s, String policyName, String actor) {
        ServiceTargetPolicies.Current current = policies.active(s.workspaceId(), policyName)
                .orElseThrow(() -> new NoSuchElementException("No active service target policy '" + policyName + "'"));
        Map<String, ServiceClock> existing = byTarget(s);
        Instant now = clock.instant();
        List<ServiceClock> changed = new ArrayList<>();
        String detail = current.policy().getName() + " v" + current.policy().getVersion();
        for (PolicyDefinition.Target target : current.definition().targets()) {
            ServiceClock c = existing.get(target.key());
            if (c == null) {
                c = new ServiceClock(s.workspaceId(), s.type(), s.id(), current.policy(), current.definition(), target);
                c.start(now, time(c.getCalendar()));
                changed.add(clocks.save(c));
                record(c, Kind.STARTED, now, actor, detail);
            } else if (c.retarget(current.policy(), current.definition(), target, now, time(c.getCalendar()),
                    time(current.definition().calendar()))) {
                changed.add(clocks.save(c));
                record(c, Kind.CHANGED, now, actor, detail);
            }
        }
        return changed;
    }

    @Transactional
    public List<ServiceClock> pause(Subject s, String reason, String actor) {
        Instant now = clock.instant();
        return change(s, null, c -> c.pause(now, time(c.getCalendar()), reason), Kind.PAUSED, actor, reason);
    }

    @Transactional
    public List<ServiceClock> resume(Subject s, String actor) {
        Instant now = clock.instant();
        return change(s, null, c -> c.resume(now, time(c.getCalendar())), Kind.RESUMED, actor, null);
    }

    /** Meets the named targets, or all of them when none is named. */
    @Transactional
    public List<ServiceClock> meet(Subject s, Collection<String> targets, String actor) {
        Instant now = clock.instant();
        return change(s, targets, c -> c.meet(now, time(c.getCalendar())), Kind.MET, actor, null);
    }

    @Transactional
    public List<ServiceClock> reopen(Subject s, String actor) {
        Instant now = clock.instant();
        return change(s, null, c -> c.reopen(now, time(c.getCalendar())), Kind.REOPENED, actor, null);
    }

    @Transactional(readOnly = true)
    public List<ServiceClock> clocks(long workspaceId, Collection<String> types, String id) {
        return clocks.findByWorkspaceIdAndSubjectTypeInAndSubjectIdOrderById(workspaceId, types, id);
    }

    @Transactional(readOnly = true)
    public List<ServiceClock> clocks(long workspaceId, Collection<String> types, Collection<String> ids) {
        return ids.isEmpty() ? List.of() : clocks.findByWorkspaceIdAndSubjectTypeInAndSubjectIdIn(workspaceId, types, ids);
    }

    @Transactional(readOnly = true)
    public List<ServiceClockEvent> history(long workspaceId, Collection<String> types, String id) {
        return events.findTop100ByWorkspaceIdAndSubjectTypeInAndSubjectIdOrderByAtDescIdDesc(workspaceId, types, id);
    }

    public long remaining(ServiceClock c) {
        return c.remaining(clock.instant(), time(c.getCalendar()));
    }

    /**
     * Warns and breaches the clocks whose moment has come. Each clock is marked in its own transaction, guarded by its
     * row version, so two instances never announce the same breach.
     */
    public int tick(java.util.function.Consumer<Runnable> inTransaction) {
        Instant now = clock.instant();
        int done = 0;
        for (ServiceClock c : clocks.findTop200ByStateAndWarnedFalseAndWarnAtLessThanEqualOrderByWarnAt(ClockState.RUNNING, now)) {
            done += mark(c.getId(), now, false, inTransaction);
        }
        for (ServiceClock c : clocks.findTop200ByStateAndBreachedFalseAndDueAtLessThanEqualOrderByDueAt(ClockState.RUNNING, now)) {
            done += mark(c.getId(), now, true, inTransaction);
        }
        return done;
    }

    private int mark(long id, Instant now, boolean breach, java.util.function.Consumer<Runnable> inTransaction) {
        int[] marked = {0};
        try {
            inTransaction.accept(() -> clocks.findById(id).ifPresent(c -> {
                if (c.getState() != ClockState.RUNNING || (breach ? c.isBreached() : c.isWarned())) return;
                if (breach) c.markBreached(now);
                else c.markWarned();
                clocks.saveAndFlush(c);
                record(c, breach ? Kind.BREACHED : Kind.WARNED, now, "system", null);
                if (breach) audit.record("TARGET_BREACHED", "OBJECT", c.getSubjectType() + "/" + c.getSubjectId(),
                        c.getLabel() + " (" + c.getPolicyName() + " v" + c.getPolicyVersion() + ") due " + c.getDueAt());
                announce(c, breach ? CoreEvents.TARGET_BREACHED : CoreEvents.TARGET_WARNING);
                marked[0] = 1;
            }));
        } catch (org.springframework.dao.OptimisticLockingFailureException other) {
            return 0;
        }
        return marked[0];
    }

    private void announce(ServiceClock c, String type) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("objectType", c.getSubjectType());
        payload.put("objectId", c.getSubjectId());
        payload.put("target", c.getTargetKey());
        payload.put("label", c.getLabel());
        payload.put("policy", c.getPolicyName());
        payload.put("dueAt", String.valueOf(c.getDueAt()));
        announcements.publish(type, c.getWorkspaceId(), payload, "clock:" + c.getId() + ":" + c.getCycle() + ":" + type);
    }

    private List<ServiceClock> change(Subject s, Collection<String> only, java.util.function.Predicate<ServiceClock> step,
                                      Kind kind, String actor, String detail) {
        List<ServiceClock> changed = new ArrayList<>();
        for (ServiceClock c : byTarget(s).values()) {
            if (only != null && !only.isEmpty() && !only.contains(c.getTargetKey())) continue;
            if (!step.test(c)) continue;
            c = clocks.save(c);
            record(c, kind, clock.instant(), actor, kind == Kind.MET && c.isBreached() ? "late" : detail);
            changed.add(c);
        }
        return changed;
    }

    private Map<String, ServiceClock> byTarget(Subject s) {
        Map<String, ServiceClock> out = new LinkedHashMap<>();
        clocks.findByWorkspaceIdAndSubjectTypeInAndSubjectIdOrderById(s.workspaceId(), List.of(s.type()), s.id())
                .forEach(c -> out.put(c.getTargetKey(), c));
        return out;
    }

    private void record(ServiceClock c, Kind kind, Instant at, String actor, String detail) {
        events.save(new ServiceClockEvent(c, kind, at, actor, detail));
    }

    BusinessTime time(String calendar) {
        return BusinessTime.of(calendar == null ? null : calendars.findByName(calendar).orElse(null));
    }
}
