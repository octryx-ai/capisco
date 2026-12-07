package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.ObjectAction;
import ai.octryx.capisco.ontology.model.ObjectType;
import ai.octryx.capisco.ontology.model.OntologyModel;
import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.ReferenceScanner.Reference;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import ai.octryx.capisco.workspace.ownership.WorkspaceReferenceRules;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * The workspace rules for what an ontology names: its datasets and the workflows of its actions and fields must belong to its
 * workspace or be Global objects assigned to it.
 */
@Service
public class OntologyReferences {

    private final WorkspaceReferenceRules rules;
    private final WorkspaceOwnership ownership;

    public OntologyReferences(WorkspaceReferenceRules rules, WorkspaceOwnership ownership) {
        this.rules = rules;
        this.ownership = ownership;
    }

    /** One sentence per refused or unknown reference of the accepted model. */
    public List<String> problems(OntologyModel accepted, Long workspaceId) {
        Set<Reference> named = new LinkedHashSet<>(of(accepted));
        List<String> out = new ArrayList<>(rules.violations(named, workspaceId));
        for (Reference ref : named) {
            if (ref.kind() == OwnedKind.WORKFLOW && ownership.idsNamed(OwnedKind.WORKFLOW, ref.value()).isEmpty()) {
                out.add("Workflow \"" + ref.value() + "\" not found.");
            }
        }
        return out;
    }

    /** The datasets and workflows a model names, by name. */
    public static List<Reference> of(OntologyModel model) {
        List<Reference> out = new ArrayList<>();
        for (ObjectType type : model.objectTypes()) {
            if (type.datasetKey() != null) out.add(new Reference(OwnedKind.DATASET, type.datasetKey(), true));
            for (ObjectAction action : type.actions()) {
                if (action.workflow() != null) out.add(new Reference(OwnedKind.WORKFLOW, action.workflow(), true));
            }
            if (type.fieldsWorkflow() != null) out.add(new Reference(OwnedKind.WORKFLOW, type.fieldsWorkflow(), true));
        }
        model.timeEvents().forEach(e -> { if (e.datasetKey() != null) out.add(new Reference(OwnedKind.DATASET, e.datasetKey(), true)); });
        model.relations().forEach(r -> { if (r.linkDatasetKey() != null) out.add(new Reference(OwnedKind.DATASET, r.linkDatasetKey(), true)); });
        return out;
    }
}
