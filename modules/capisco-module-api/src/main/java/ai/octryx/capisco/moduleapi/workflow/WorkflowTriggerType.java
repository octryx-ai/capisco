package ai.octryx.capisco.moduleapi.workflow;

import java.util.List;

/**
 * A kind of event that starts workflows, e.g. {@code message.received}. Administrators subscribe workflows to it; the
 * module fires it through {@link ai.octryx.capisco.moduleapi.messaging.TriggerGateway}.
 */
public record WorkflowTriggerType(String id, String label, String description, List<String> payloadFields) {

    public WorkflowTriggerType {
        payloadFields = payloadFields == null ? List.of() : List.copyOf(payloadFields);
    }
}
