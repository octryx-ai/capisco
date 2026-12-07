package ai.octryx.capisco.workflow.extension;

import ai.octryx.capisco.moduleapi.workflow.WorkflowTriggerType;

import java.util.List;

/** The core's own trigger types, listed beside those of modules; a module cannot reuse their ids. */
public record CoreEventTypes(List<WorkflowTriggerType> types) {

    public CoreEventTypes {
        types = List.copyOf(types);
    }
}
