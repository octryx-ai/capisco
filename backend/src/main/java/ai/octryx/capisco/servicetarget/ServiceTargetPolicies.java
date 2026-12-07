package ai.octryx.capisco.servicetarget;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.workflow.repository.BusinessCalendarRepository;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Service target policies of a workspace, kept and changed by its builders. Every save is a new version with a note,
 * written to the audit trail; running clocks keep the version they were started with.
 */
@Service
public class ServiceTargetPolicies {

    static final Pattern KEY = Pattern.compile("[a-z][a-z0-9_-]{0,59}");
    static final long MAX_MINUTES = 10L * 366 * 24 * 60;

    public record PolicyView(Long id, String name, int version, boolean active, PolicyDefinition definition,
                             Instant updatedAt, String updatedBy) { }

    public record VersionView(int version, PolicyDefinition definition, String note, Instant at, String by) { }

    /** A policy and the definition of its current version. */
    record Current(ServiceTargetPolicy policy, PolicyDefinition definition) { }

    private final ServiceTargetPolicyRepository policies;
    private final ServiceTargetPolicyVersionRepository versions;
    private final BusinessCalendarRepository calendars;
    private final WorkspaceAccess access;
    private final AuditTrailService audit;
    private final ObjectMapper json = new ObjectMapper();
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public ServiceTargetPolicies(ServiceTargetPolicyRepository policies, ServiceTargetPolicyVersionRepository versions,
                                 BusinessCalendarRepository calendars, WorkspaceAccess access, AuditTrailService audit) {
        this(policies, versions, calendars, access, audit, Clock.systemUTC());
    }

    ServiceTargetPolicies(ServiceTargetPolicyRepository policies, ServiceTargetPolicyVersionRepository versions,
                          BusinessCalendarRepository calendars, WorkspaceAccess access, AuditTrailService audit, Clock clock) {
        this.policies = policies;
        this.versions = versions;
        this.calendars = calendars;
        this.access = access;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<PolicyView> list(long workspaceId) {
        access.requireBuild(workspaceId, "service targets");
        return policies.findByWorkspaceIdOrderByName(workspaceId).stream().map(this::view).toList();
    }

    @Transactional
    public PolicyView save(long workspaceId, String name, PolicyDefinition wanted, String note) {
        access.requireBuild(workspaceId, "service targets");
        String clean = name == null ? "" : name.strip();
        if (clean.isEmpty() || clean.length() > 200) throw new IllegalArgumentException("A policy needs a name of up to 200 characters.");
        PolicyDefinition definition = normalized(wanted);
        ServiceTargetPolicy policy = policies.findByWorkspaceIdAndName(workspaceId, clean)
                .orElseGet(() -> new ServiceTargetPolicy(workspaceId, clean));
        String previous = policy.getId() == null ? null : policy.getDefinition();
        String next = write(definition);
        if (next.equals(previous) && policy.isActive()) return view(policy);
        policy.next(next, access.username(), clock.instant());
        policy = policies.save(policy);
        versions.save(new ServiceTargetPolicyVersion(policy, note == null || note.isBlank() ? null : note.strip()));
        audit.record(previous == null ? "CREATE" : "UPDATE", "SERVICE_TARGET_POLICY", workspaceId + "/" + clean,
                "Version " + policy.getVersion() + ": " + summary(definition) + (note == null || note.isBlank() ? "" : " - " + note.strip()));
        return view(policy);
    }

    /** Stops the policy from starting new clocks; running clocks go on with their version. */
    @Transactional
    public void retire(long workspaceId, String name) {
        access.requireBuild(workspaceId, "service targets");
        ServiceTargetPolicy policy = policies.findByWorkspaceIdAndName(workspaceId, name)
                .orElseThrow(() -> new NoSuchElementException("No policy '" + name + "'"));
        policy.retire(access.username(), clock.instant());
        policies.save(policy);
        audit.record("RETIRE", "SERVICE_TARGET_POLICY", workspaceId + "/" + name, "Version " + policy.getVersion());
    }

    @Transactional(readOnly = true)
    public List<VersionView> versions(long workspaceId, String name) {
        access.requireBuild(workspaceId, "service targets");
        ServiceTargetPolicy policy = policies.findByWorkspaceIdAndName(workspaceId, name)
                .orElseThrow(() -> new NoSuchElementException("No policy '" + name + "'"));
        return versions.findByPolicyIdOrderByVersionDesc(policy.getId()).stream().map(v ->
                new VersionView(v.getVersion(), read(v.getDefinition()), v.getNote(), v.getCreatedAt(), v.getCreatedBy())).toList();
    }

    /** The active policy of that name, for a clock to start; the caller's rights are checked where the clock starts. */
    @Transactional(readOnly = true)
    Optional<Current> active(long workspaceId, String name) {
        return policies.findByWorkspaceIdAndName(workspaceId, name == null ? "" : name.strip())
                .filter(ServiceTargetPolicy::isActive).map(p -> new Current(p, read(p.getDefinition())));
    }

    PolicyDefinition normalized(PolicyDefinition wanted) {
        if (wanted == null || wanted.targets().isEmpty()) throw new IllegalArgumentException("A policy needs at least one target.");
        if (wanted.targets().size() > 20) throw new IllegalArgumentException("A policy has at most 20 targets.");
        if (wanted.calendar() != null && calendars.findByName(wanted.calendar()).isEmpty()) {
            throw new IllegalArgumentException("No business calendar '" + wanted.calendar() + "'.");
        }
        Set<String> keys = new HashSet<>();
        List<PolicyDefinition.Target> out = new ArrayList<>();
        for (PolicyDefinition.Target t : wanted.targets()) {
            String key = t.key() == null ? "" : t.key().strip();
            if (!KEY.matcher(key).matches() || !keys.add(key)) throw new IllegalArgumentException("Target key '" + key + "' is invalid or used twice.");
            if (t.minutes() < 1 || t.minutes() > MAX_MINUTES) throw new IllegalArgumentException("Target '" + key + "' needs between 1 minute and 10 years.");
            if (t.warnPercent() < 1 || t.warnPercent() > 99) throw new IllegalArgumentException("Target '" + key + "' warns between 1 and 99 %.");
            String label = t.label() == null || t.label().isBlank() ? key : t.label().strip();
            out.add(new PolicyDefinition.Target(key, label, t.minutes(), t.warnPercent(), t.onReopen()));
        }
        return new PolicyDefinition(wanted.calendar(), out);
    }

    private static String summary(PolicyDefinition d) {
        StringBuilder out = new StringBuilder();
        for (PolicyDefinition.Target t : d.targets()) {
            if (!out.isEmpty()) out.append(", ");
            out.append(t.label()).append(' ').append(t.minutes()).append(" min");
        }
        return out + (d.calendar() == null ? " (every minute)" : " (calendar " + d.calendar() + ")");
    }

    private PolicyView view(ServiceTargetPolicy p) {
        return new PolicyView(p.getId(), p.getName(), p.getVersion(), p.isActive(), read(p.getDefinition()), p.getUpdatedAt(), p.getUpdatedBy());
    }

    PolicyDefinition read(String text) {
        try {
            return json.readValue(text, PolicyDefinition.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Unreadable policy definition", e);
        }
    }

    private String write(PolicyDefinition d) {
        try {
            return json.writeValueAsString(d);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}
