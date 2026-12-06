package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.ontology.OntologyDatasets;
import ai.octryx.capisco.ontology.OntologyImportFile;
import ai.octryx.capisco.ontology.OntologyJson;
import ai.octryx.capisco.ontology.OntologyOwners;
import ai.octryx.capisco.ontology.OntologyScope;
import ai.octryx.capisco.ontology.OntologyValidation;
import ai.octryx.capisco.ontology.OntologyVersion;
import ai.octryx.capisco.ontology.OntologyVersionRepository;
import ai.octryx.capisco.ontology.model.OntologyModel;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

import static ai.octryx.capisco.staging.service.ExportKinds.MAPPER;
import static ai.octryx.capisco.staging.service.ExportKinds.fileName;

/**
 * The published ontology of each workspace (types, relations, events, taxonomies, is-a links) travels as
 * ontology/&lt;workspace key&gt;.json (format: docs/ontology-file.md), the Global one as ontology/_global.json. Importing
 * a different model publishes it as a new version in the target workspace, with what would stop a publish as hints.
 */
@Service
public class StagingOntology {

    static final String FOLDER = "ontology";
    static final int MAX_PROBLEM_HINTS = 20;
    private static final Logger logger = LoggerFactory.getLogger(StagingOntology.class);

    private final OntologyVersionRepository versions;
    private final OntologyOwners owners;
    private final OntologyDatasets datasets;
    private final JdbcTemplate jdbc;

    public StagingOntology(OntologyVersionRepository versions, OntologyOwners owners, OntologyDatasets datasets,
                           JdbcTemplate jdbc) {
        this.versions = versions;
        this.owners = owners;
        this.datasets = datasets;
        this.jdbc = jdbc;
    }

    void collect(Map<String, String> files, Set<String> failed) {
        try {
            for (OntologyVersion published : versions.findByState(OntologyVersion.State.PUBLISHED)) {
                List<Map<String, Object>> owner = jdbc.queryForList("SELECT o.workspace_id, w.workspace_key FROM ontologies o "
                        + "LEFT JOIN workspaces w ON w.id = o.workspace_id WHERE o.id = ?", published.getOntologyId());
                if (owner.isEmpty()) continue;
                Object key = owner.get(0).get("workspace_key");
                String workspace = key == null ? OntologyScope.GLOBAL_KEY : String.valueOf(key);
                Map<String, Object> object = new TreeMap<>();
                object.put("workspace", workspace);
                object.put(WorkspaceImportPlanner.OWNER_FIELD, key == null ? null : workspace);
                object.put("model", OntologyJson.mapper().readTree(published.getModel()));
                files.put(FOLDER + "/" + fileName(workspace) + ".json", MAPPER.writeValueAsString(object));
            }
        } catch (Exception e) {
            failed.add(FOLDER);
            logger.warn("Ontology not exported: {}", e.getMessage());
        }
    }

    /** {@code targetWorkspace} is the workspace of a workspace import, which the file goes into; null otherwise. */
    String apply(JsonNode content, List<String> hints, Long targetWorkspace) {
        String workspace = content.path("workspace").asText(null);
        if (workspace == null) return "skipped";
        OntologyScope scope;
        try {
            scope = targetWorkspace != null && targetWorkspace > 0 ? owners.scopeOf(targetWorkspace) : owners.scope(workspace);
        } catch (IllegalArgumentException missing) {
            hints.add(FOLDER + "/" + workspace + ".json: workspace '" + workspace + "' is not here");
            return "skipped";
        }
        OntologyModel incoming = OntologyImportFile.read(content.path("model"));
        OntologyScope target = owners.ensureOntology(scope);
        var present = versions.findFirstByOntologyIdAndState(target.ontologyId(), OntologyVersion.State.PUBLISHED);
        if (present.isPresent() && OntologyJson.read(present.get().getModel()).equals(incoming)) return "unchanged";
        List<String> missing = missingDatasets(incoming, target.workspaceId());
        missing.forEach(d -> hints.add(FOLDER + "/" + workspace + ".json: dataset '" + d + "' is not available in " + target.name()));
        OntologyValidation.problems(incoming, name -> datasets.find(name, target.workspaceId())).stream()
                .filter(problem -> missing.stream().noneMatch(d -> problem.contains("dataset '" + d + "' not found")))
                .limit(MAX_PROBLEM_HINTS).forEach(problem -> hints.add(FOLDER + "/" + workspace + ".json: " + problem));
        present.ifPresent(p -> {
            p.setState(OntologyVersion.State.ARCHIVED);
            versions.saveAndFlush(p);
        });
        OntologyVersion version = new OntologyVersion();
        version.setOntologyId(target.ontologyId());
        version.setVersionNumber(versions.highestVersion(target.ontologyId()) + 1);
        version.setModel(OntologyJson.write(incoming));
        version.setCreatedBy("staging");
        version.setState(OntologyVersion.State.PUBLISHED);
        version.setPublishedAt(Instant.now());
        version.setPublishedBy("staging");
        versions.save(version);
        return present.isPresent() ? "changed" : "created";
    }

    StagingImportService.Difference compare(JsonNode content) {
        String workspace = content.path("workspace").asText("");
        OntologyModel incoming = OntologyImportFile.read(content.path("model"));
        OntologyScope scope;
        try {
            scope = owners.scope(workspace);
        } catch (IllegalArgumentException missing) {
            return new StagingImportService.Difference(FOLDER, workspace, workspace, "new", List.of(), "willCreate");
        }
        var present = scope.ontologyId() == null ? java.util.Optional.<OntologyVersion>empty()
                : versions.findFirstByOntologyIdAndState(scope.ontologyId(), OntologyVersion.State.PUBLISHED);
        if (present.isEmpty()) {
            return new StagingImportService.Difference(FOLDER, workspace, workspace, "new", List.of(), "willCreate");
        }
        OntologyModel here = OntologyJson.read(present.get().getModel());
        List<String> differing = new ArrayList<>();
        if (!here.objectTypes().equals(incoming.objectTypes())) differing.add("objectTypes");
        if (!here.relations().equals(incoming.relations())) differing.add("relations");
        if (!here.timeEvents().equals(incoming.timeEvents())) differing.add("timeEvents");
        if (!here.taxonomies().equals(incoming.taxonomies())) differing.add("taxonomies");
        if (!here.specializations().equals(incoming.specializations())) differing.add("specializations");
        return new StagingImportService.Difference(FOLDER, workspace, workspace,
                differing.isEmpty() ? "unchanged" : "changed", differing, "");
    }

    private List<String> missingDatasets(OntologyModel model, Long workspaceId) {
        List<String> names = new ArrayList<>();
        OntologyModel accepted = model.accepted();
        accepted.objectTypes().forEach(t -> { if (!t.abstractType()) names.add(t.datasetKey()); });
        accepted.timeEvents().forEach(e -> names.add(e.datasetKey()));
        accepted.relations().stream().filter(r -> r.linkDatasetKey() != null).forEach(r -> names.add(r.linkDatasetKey()));
        return names.stream().filter(n -> n != null && datasets.find(n, workspaceId).isEmpty()).distinct().toList();
    }
}
