package ai.octryx.capisco.workflow.extension;

import ai.octryx.capisco.messaging.LazyContributions;
import ai.octryx.capisco.messaging.ModuleContributions;
import ai.octryx.capisco.moduleapi.messaging.MessagingHost;
import ai.octryx.capisco.moduleapi.workflow.WorkflowExtensionProvider;
import ai.octryx.capisco.moduleapi.workflow.WorkflowNodeType;
import ai.octryx.capisco.moduleapi.workflow.WorkflowTriggerType;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Supplier;

/**
 * The registration point for workflow trigger and node types: the core's own types first, then
 * those of every module {@link WorkflowExtensionProvider}. A module cannot take an id the core uses.
 */
@Component
public class WorkflowExtensions {

    private final LazyContributions<WorkflowNodeType> nodes;
    private final LazyContributions<WorkflowTriggerType> triggers;

    @Autowired
    public WorkflowExtensions(List<WorkflowNodeType> coreNodes, ObjectProvider<CoreEventTypes> coreTriggers,
                              ObjectProvider<MessagingHost> host) {
        this(coreNodes, coreTriggers.getIfAvailable(() -> new CoreEventTypes(List.of())).types(), host::getObject,
                WorkflowExtensions.class.getClassLoader());
    }

    public WorkflowExtensions(List<WorkflowNodeType> coreNodes, Supplier<MessagingHost> host, ClassLoader loader) {
        this(coreNodes, List.of(), host, loader);
    }

    public WorkflowExtensions(List<WorkflowNodeType> coreNodes, List<WorkflowTriggerType> coreTriggers,
                              Supplier<MessagingHost> host, ClassLoader loader) {
        this.nodes = new LazyContributions<>(() -> {
            Map<String, WorkflowNodeType> core = new LinkedHashMap<>();
            coreNodes.forEach(n -> ModuleContributions.add(core, n, WorkflowNodeType::id, "core"));
            return ModuleContributions.load(WorkflowExtensionProvider.class, loader, p -> p.nodeTypes(host.get()),
                    WorkflowNodeType::id, core);
        });
        this.triggers = new LazyContributions<>(() -> {
            Map<String, WorkflowTriggerType> core = new LinkedHashMap<>();
            coreTriggers.forEach(t -> ModuleContributions.add(core, t, WorkflowTriggerType::id, "core"));
            return ModuleContributions.load(WorkflowExtensionProvider.class, loader, p -> p.triggerTypes(host.get()),
                    WorkflowTriggerType::id, core);
        });
    }

    public Map<String, WorkflowNodeType> nodeTypes() {
        return nodes.get();
    }

    public Map<String, WorkflowTriggerType> triggerTypes() {
        return triggers.get();
    }

    public Optional<WorkflowNodeType> node(String id) {
        return Optional.ofNullable(id == null ? null : nodeTypes().get(id));
    }
}
