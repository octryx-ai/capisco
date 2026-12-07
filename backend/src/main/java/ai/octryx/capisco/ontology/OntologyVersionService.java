package ai.octryx.capisco.ontology;

import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.ontology.model.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Drafts, publishing and versions of an ontology. Changes are for the builders of its workspace and administrators;
 * the Global ontology is for administrators only.
 */
@Service
public class OntologyVersionService {

    private final OntologyVersionRepository versions;
    private final OntologyOwners owners;
    private final OntologyDatasets datasets;
    private final OntologyReferences references;
    private final AuditTrailService audit;

    public OntologyVersionService(OntologyVersionRepository versions, OntologyOwners owners, OntologyDatasets datasets,
                                  OntologyReferences references, AuditTrailService audit) {
        this.versions = versions;
        this.owners = owners;
        this.datasets = datasets;
        this.references = references;
        this.audit = audit;
    }

    public OntologyOwners owners() {
        return owners;
    }

    @Transactional(readOnly = true)
    public List<OntologyVersion> versions(OntologyScope requested) {
        OntologyScope scope = owners.current(requested);
        return scope.ontologyId() == null ? List.of() : versions.findByOntologyIdOrderByVersionNumberDesc(scope.ontologyId());
    }

    @Transactional(readOnly = true)
    public Optional<OntologyVersion> draft(OntologyScope requested) {
        OntologyScope scope = owners.current(requested);
        return scope.ontologyId() == null ? Optional.empty()
                : versions.findFirstByOntologyIdAndState(scope.ontologyId(), OntologyVersion.State.DRAFT);
    }

    /** The model the runtime uses: the published version's, empty when nothing is published. */
    @Transactional(readOnly = true)
    public OntologyModel published(OntologyScope requested) {
        OntologyScope scope = owners.current(requested);
        if (scope.ontologyId() == null) return OntologyModel.empty();
        return versions.findFirstByOntologyIdAndState(scope.ontologyId(), OntologyVersion.State.PUBLISHED)
                .map(v -> OntologyJson.read(v.getModel())).orElse(OntologyModel.empty());
    }

    /** The draft, opened from the published model when there is none yet. */
    @Transactional
    public OntologyVersion openDraft(OntologyScope requested) {
        owners.requireBuild(requested);
        OntologyScope scope = owners.ensureOntology(requested);
        Optional<OntologyVersion> existing = draft(scope);
        if (existing.isPresent()) return existing.get();
        OntologyVersion draft = new OntologyVersion();
        draft.setOntologyId(scope.ontologyId());
        draft.setVersionNumber(versions.highestVersion(scope.ontologyId()) + 1);
        draft.setModel(OntologyJson.write(published(scope)));
        draft.setCreatedBy(currentUser());
        return versions.save(draft);
    }

    @Transactional
    public OntologyVersion saveDraft(OntologyScope scope, OntologyModel model) {
        OntologyVersion draft = openDraft(scope);
        draft.setModel(OntologyJson.write(model));
        return versions.save(draft);
    }

    /** Applies the editor's changes; origin, status and provenance stay as stored. */
    @Transactional
    public OntologyVersion editDraft(OntologyScope scope, OntologyModel edited) {
        OntologyVersion draft = openDraft(scope);
        OntologyModel merged = OntologyDraftEdits.apply(OntologyJson.read(draft.getModel()), edited, currentUser(), now());
        draft.setModel(OntologyJson.write(merged));
        return versions.save(draft);
    }

    /** Decides on several elements of one kind at once; accepting first finds or creates their datasets. */
    @Transactional
    public OntologyVersion decide(OntologyScope requested, String kind, List<String> keys, SuggestionStatus decision) {
        OntologyVersion draft = openDraft(requested);
        OntologyScope scope = owners.ensureOntology(requested);
        OntologyModel model = OntologyJson.read(draft.getModel());
        for (String key : keys) {
            if (decision == SuggestionStatus.ACCEPTED) model = withDatasets(model, kind, key, scope.workspaceId());
            model = OntologyDecisions.decide(model, kind, key, decision, currentUser(), now());
        }
        draft.setModel(OntologyJson.write(model));
        return versions.save(draft);
    }

    @Transactional
    public void discardDraft(OntologyScope scope) {
        owners.requireBuild(scope);
        draft(scope).ifPresent(versions::delete);
    }

    @Transactional
    public OntologyVersion publish(OntologyScope scope) {
        owners.requireBuild(scope);
        OntologyVersion draft = draft(scope).orElseThrow(() -> new IllegalArgumentException("There is no draft to publish."));
        OntologyModel model = OntologyJson.read(draft.getModel());
        List<String> problems = new ArrayList<>(OntologyValidation.problems(model,
                name -> datasets.find(name, scope.workspaceId())));
        problems.addAll(references.problems(model.accepted(), scope.workspaceId()));
        problems.addAll(OntologyFieldValidation.problems(model.accepted(), published(scope)));
        if (!problems.isEmpty()) throw new OntologyValidationException(problems);
        archivePublished(scope);
        draft.setState(OntologyVersion.State.PUBLISHED);
        draft.setPublishedAt(Instant.now());
        draft.setPublishedBy(currentUser());
        OntologyVersion saved = versions.save(draft);
        audit.record("PUBLISH", "ONTOLOGY", scope.key(), "Ontology version " + saved.getVersionNumber());
        return saved;
    }

    /** Publishes an earlier version again; the version published so far is archived. */
    @Transactional
    public OntologyVersion activate(OntologyScope requested, int versionNumber) {
        owners.requireBuild(requested);
        OntologyScope scope = owners.current(requested);
        OntologyVersion chosen = (scope.ontologyId() == null ? Optional.<OntologyVersion>empty()
                : versions.findByOntologyIdAndVersionNumber(scope.ontologyId(), versionNumber))
                .orElseThrow(() -> new IllegalArgumentException("Version " + versionNumber + " not found."));
        if (chosen.getState() == OntologyVersion.State.DRAFT) {
            throw new IllegalArgumentException("A draft is published, not activated.");
        }
        if (chosen.getState() == OntologyVersion.State.PUBLISHED) return chosen;
        archivePublished(scope);
        chosen.setState(OntologyVersion.State.PUBLISHED);
        chosen.setPublishedAt(Instant.now());
        chosen.setPublishedBy(currentUser());
        OntologyVersion saved = versions.save(chosen);
        audit.record("ACTIVATE", "ONTOLOGY", scope.key(), "Ontology version " + versionNumber);
        return saved;
    }

    private void archivePublished(OntologyScope requested) {
        OntologyScope scope = owners.current(requested);
        versions.findFirstByOntologyIdAndState(scope.ontologyId(), OntologyVersion.State.PUBLISHED).ifPresent(p -> {
            p.setState(OntologyVersion.State.ARCHIVED);
            versions.saveAndFlush(p);
        });
    }

    private OntologyModel withDatasets(OntologyModel model, String kind, String key, Long workspace) {
        List<ObjectType> types = model.objectTypes().stream().map(t -> !"type".equals(kind) || !t.key().equals(key)
                || t.abstractType() || datasets.find(t.datasetKey(), workspace).isPresent() ? t
                : t.withDataset(datasets.ensure(t.dataSourceName(), t.table(),
                        TableColumns.needed(model, t.dataSourceName(), t.table(), t.properties()), workspace))).toList();
        List<TimeEvent> events = model.timeEvents().stream().map(e -> !"timeEvent".equals(kind) || !e.key().equals(key)
                || datasets.find(e.datasetKey(), workspace).isPresent() ? e
                : e.withDataset(datasets.ensure(e.dataSourceName(), e.table(), TableColumns.needed(model,
                        e.dataSourceName(), e.table(), TableColumns.of(e.timeColumn(), e.objectColumn(), e.titleColumn())),
                        workspace))).toList();
        List<RelationType> relations = model.relations().stream().map(r -> {
            if (!"relation".equals(kind) || !r.key().equals(key) || !r.manyToMany() || r.linkTable() == null
                    || datasets.find(r.linkDatasetKey(), workspace).isPresent()) return r;
            String source = model.type(r.sourceType()).map(ObjectType::dataSourceName).orElse(null);
            return r.withLinkDataset(datasets.ensure(source, r.linkTable(), TableColumns.needed(model, source,
                    r.linkTable(), TableColumns.of(r.linkSourceColumn(), r.linkTargetColumn())), workspace));
        }).toList();
        return new OntologyModel(types, relations, events, model.taxonomies(), model.specializations());
    }

    static String currentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null ? auth.getName() : "system";
    }

    static String now() {
        return Instant.now().toString();
    }
}
