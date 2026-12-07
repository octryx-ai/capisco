package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyOwners;
import ai.octryx.capisco.ontology.OntologyScope;
import ai.octryx.capisco.ontology.model.ObjectAction;
import ai.octryx.capisco.ontology.model.ObjectProperty;
import ai.octryx.capisco.workflow.service.ClientRunInput;
import ai.octryx.capisco.workflow.service.WorkflowRunScope;
import ai.octryx.capisco.workflow.service.WorkflowService;
import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccessDenied;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Runs an action of an object page: the workflow the type names, resolved in the ontology's workspace and checked
 * like any run without a page. The input is the object as the caller may see it, built on the server.
 */
@Service
public class ObjectActions {

    private final OntologyRuntime runtime;
    private final OntologyOwners owners;
    private final ObjectRows rows;
    private final WorkspaceOwnership ownership;
    private final WorkflowRunScope runScope;
    private final WorkflowService workflows;

    public ObjectActions(OntologyRuntime runtime, OntologyOwners owners, ObjectRows rows, WorkspaceOwnership ownership,
                         WorkflowRunScope runScope, WorkflowService workflows) {
        this.runtime = runtime;
        this.owners = owners;
        this.rows = rows;
        this.ownership = ownership;
        this.runScope = runScope;
        this.workflows = workflows;
    }

    public Map<String, Object> run(String workspace, String typeKey, String id, String actionKey) {
        VisibleOntology ontology = runtime.visible(workspace);
        TypeHierarchy hierarchy = ontology.hierarchy();
        ObjectRowLoader.Loaded loaded = new ObjectRowLoader(ontology, hierarchy, rows).load(typeKey, id);
        ObjectAction action = hierarchy.actions(loaded.type().key()).stream().filter(a -> a.key().equals(actionKey))
                .findFirst().orElseThrow(() -> new ObjectNotFoundException("No action " + actionKey));
        return start(ontology, hierarchy, loaded, action.workflow(), Map.of());
    }

    /** Runs the type's save workflow with the wanted field values as {@code fields}; the workflow writes them. */
    public Map<String, Object> saveFields(String workspace, String typeKey, String id, Map<String, Object> values) {
        VisibleOntology ontology = runtime.visible(workspace);
        TypeHierarchy hierarchy = ontology.hierarchy();
        ObjectRowLoader.Loaded loaded = new ObjectRowLoader(ontology, hierarchy, rows).load(typeKey, id);
        String workflow = hierarchy.chain(loaded.type().key()).stream().map(t -> t.fieldsWorkflow())
                .filter(java.util.Objects::nonNull).findFirst()
                .orElseThrow(() -> new IllegalStateException("No workflow saves the fields of " + loaded.type().name()));
        return start(ontology, hierarchy, loaded, workflow, Map.of("fields", new LinkedHashMap<>(values)));
    }

    private Map<String, Object> start(VisibleOntology ontology, TypeHierarchy hierarchy, ObjectRowLoader.Loaded loaded,
                                      String workflowName, Map<String, Object> extra) {
        OntologyScope scope = owners.runtimeScope(owners.scope(ontology.workspace())).orElseThrow();
        Long workflowId = ownership.resolveName(OwnedKind.WORKFLOW, workflowName, scope.workspaceId())
                .orElseThrow(() -> new WorkspaceAccessDenied("Workflow \"" + workflowName + "\" is not available here"));
        runScope.requireRunnable(workflowId, null);
        if (!workflows.runtimeView(workflowId).isActive()) {
            throw new IllegalStateException("Workflow '" + workflowName + "' is not active");
        }
        Map<String, Object> object = new LinkedHashMap<>();
        hierarchy.properties(loaded.type().key()).stream().map(TypeHierarchy.Inherited::property)
                .filter(ObjectProperty::visible).forEach(p -> object.put(p.column(), loaded.row().get(p.column())));
        Map<String, Object> input = new LinkedHashMap<>();
        input.put("objectType", loaded.type().key());
        input.put("objectId", ObjectViewModel.text(loaded.row().get(loaded.type().keyColumn())));
        input.put("objectTitle", new ObjectTitles(ontology, hierarchy, rows).titles(loaded.type(), List.of(loaded.row()), null).get(0));
        input.put("object", object);
        input.put("workspace", ontology.workspace());
        input.putAll(extra);
        return workflows.testWorkflow(workflowId, ClientRunInput.withoutControlKeys(input));
    }
}
