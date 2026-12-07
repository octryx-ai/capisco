package ai.octryx.capisco.workflow.event;

import ai.octryx.capisco.moduleapi.workflow.WorkflowTriggerType;
import ai.octryx.capisco.workflow.extension.CoreEventTypes;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

/** The workspace events the core fires itself; custom events come from the "Emit event" node. */
@Configuration
public class CoreEvents {

    public static final String ENTRY_ADDED = "conversation.entry-added";
    public static final String PARTICIPANT_ADDED = "conversation.participant-added";
    public static final String MERGED = "conversation.merged";
    public static final String SPLIT = "conversation.split";
    public static final String CUSTOM = "event.custom";
    public static final String FIELDS_CHANGED = "object.fields-changed";
    public static final String TARGET_WARNING = "target.warning";
    public static final String TARGET_BREACHED = "target.breached";

    private static final List<String> TARGET_FIELDS = List.of("objectType", "objectId", "target", "label", "policy", "dueAt");

    @Bean
    public CoreEventTypes coreEventTypes() {
        return new CoreEventTypes(List.of(
                WorkflowTriggerType.workspaceEvent(ENTRY_ADDED, "workspaceEvents.entryAdded", "workspaceEvents.entryAdded.description",
                        List.of("conversation", "entryId", "kind", "visibility", "author", "channel", "subject")),
                WorkflowTriggerType.workspaceEvent(PARTICIPANT_ADDED, "workspaceEvents.participantAdded",
                        "workspaceEvents.participantAdded.description", List.of("conversation", "address", "role", "external")),
                WorkflowTriggerType.workspaceEvent(MERGED, "workspaceEvents.merged", "workspaceEvents.merged.description",
                        List.of("conversation", "mergedFrom", "actor")),
                WorkflowTriggerType.workspaceEvent(SPLIT, "workspaceEvents.split", "workspaceEvents.split.description",
                        List.of("conversation", "splitFrom", "entries", "actor")),
                WorkflowTriggerType.workspaceEvent(CUSTOM, "workspaceEvents.custom", "workspaceEvents.custom.description",
                        List.of("name", "data", "conversation", "record")),
                WorkflowTriggerType.workspaceEvent(FIELDS_CHANGED, "workspaceEvents.fieldsChanged",
                        "workspaceEvents.fieldsChanged.description", List.of("objectType", "objectId", "fields", "values", "actor")),
                WorkflowTriggerType.workspaceEvent(TARGET_WARNING, "workspaceEvents.targetWarning",
                        "workspaceEvents.targetWarning.description", TARGET_FIELDS),
                WorkflowTriggerType.workspaceEvent(TARGET_BREACHED, "workspaceEvents.targetBreached",
                        "workspaceEvents.targetBreached.description", TARGET_FIELDS)));
    }
}
