package ai.octryx.capisco.servicetarget;

import ai.octryx.capisco.moduleapi.messaging.SettingField;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import ai.octryx.capisco.ontology.OntologyOwners;
import ai.octryx.capisco.ontology.runtime.ObjectFields;
import ai.octryx.capisco.ontology.workflow.ObjectFieldCalls;
import org.springframework.stereotype.Component;

import java.util.*;

/**
 * Workflow node "Service targets": starts the clocks of a policy on an object, pauses or resumes them, meets targets
 * or reopens them. With a user behind the run the object must be visible to them.
 */
@Component
public class ServiceTargetsNode implements WorkflowNodeType {

    private final ServiceClocks clocks;
    private final ObjectFields fields;
    private final ObjectFieldCalls calls;
    private final OntologyOwners owners;

    public ServiceTargetsNode(ServiceClocks clocks, ObjectFields fields, ObjectFieldCalls calls, OntologyOwners owners) {
        this.clocks = clocks;
        this.fields = fields;
        this.calls = calls;
        this.owners = owners;
    }

    @Override public String id() { return "targets.clock"; }

    @Override public String label() { return "serviceTargets.node"; }

    @Override public String description() { return "serviceTargets.node.description"; }

    @Override
    public List<SettingField> settings() {
        return List.of(SettingField.select("operation", "serviceTargets.node.operation", List.of(
                        SettingField.option("start", "Start"), SettingField.option("pause", "Pause"),
                        SettingField.option("resume", "Resume"), SettingField.option("meet", "Meet"),
                        SettingField.option("reopen", "Reopen"), SettingField.option("change", "Change policy"),
                        SettingField.option("read", "Read")), "start"),
                SettingField.text("policy", "serviceTargets.node.policy", false),
                SettingField.text("objectType", "objectFields.node.objectType", false),
                SettingField.text("objectId", "objectFields.node.objectId", false),
                new SettingField("targets", "serviceTargets.node.targets", SettingField.Type.TEXT, false, List.of(), null,
                        "serviceTargets.node.targets.help"),
                SettingField.text("reason", "serviceTargets.node.reason", false));
    }

    @Override
    public Map<String, Object> execute(NodeCall call) {
        String type = calls.type(call);
        String id = calls.id(call);
        ServiceClocks.Subject subject = subject(call, type, id);
        String actor = call.username() == null ? "system" : call.username();
        String operation = call.text("operation").isBlank() ? "start" : call.text("operation").strip().toLowerCase(Locale.ROOT);
        List<ServiceClock> changed = switch (operation) {
            case "start" -> {
                if (call.text("policy").isBlank()) throw new IllegalArgumentException("Name the service target policy");
                yield clocks.start(subject, call.text("policy").strip(), actor);
            }
            case "pause" -> clocks.pause(subject, call.text("reason").isBlank() ? null : call.text("reason").strip(), actor);
            case "resume" -> clocks.resume(subject, actor);
            case "meet" -> clocks.meet(subject, targets(call.text("targets")), actor);
            case "reopen" -> clocks.reopen(subject, actor);
            case "change" -> {
                if (call.text("policy").isBlank()) throw new IllegalArgumentException("Name the service target policy");
                yield clocks.change(subject, call.text("policy").strip(), actor);
            }
            case "read" -> List.of();
            default -> throw new IllegalArgumentException("Unknown operation '" + operation + "'");
        };
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("operation", operation);
        result.put("changed", changed.stream().map(ServiceClock::getTargetKey).toList());
        result.put("breached", changed.stream().filter(ServiceClock::isBreached).map(ServiceClock::getTargetKey).toList());
        result.put("clocks", clocksOf(subject));
        return result;
    }

    /** Every clock of the object after the step, by target key: state, label, due time and working minutes left. */
    private Map<String, Object> clocksOf(ServiceClocks.Subject subject) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (ServiceClock c : clocks.clocks(subject.workspaceId(), List.of(subject.type()), subject.id())) {
            Map<String, Object> one = new LinkedHashMap<>();
            one.put("state", TargetListColumns.state(c));
            one.put("label", c.getLabel());
            one.put("policy", c.getPolicyName());
            one.put("dueAt", c.getDueAt() == null ? null : c.getDueAt().toString());
            one.put("remaining", c.getState() == ClockState.MET ? null : clocks.remaining(c));
            out.put(c.getTargetKey(), one);
        }
        return out;
    }

    /** A user's run checks the object is visible to them; a run without a user acts for the workflow's workspace. */
    private ServiceClocks.Subject subject(NodeCall call, String type, String id) {
        if (calls.byUser(call)) {
            ObjectFields.Subject s = fields.subject(calls.workspace(call), type, id);
            return new ServiceClocks.Subject(s.workspaceId(), type, s.id());
        }
        Long workspace = call.workspaceId() != null ? call.workspaceId() : owners.scope(calls.workspace(call)).workspaceId();
        if (workspace == null) throw new IllegalArgumentException("Service targets belong to a workspace");
        return new ServiceClocks.Subject(workspace, type, id);
    }

    private static Set<String> targets(String text) {
        Set<String> out = new LinkedHashSet<>();
        for (String t : text.split(",")) if (!t.isBlank()) out.add(t.strip());
        return out;
    }
}
