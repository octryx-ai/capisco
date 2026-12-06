package ai.octryx.capisco.ontology;

import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.ontology.detect.DetectionJob;
import ai.octryx.capisco.ontology.detect.DetectionJobs;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Detection for the ontology editor: start, poll and cancel a run, and the data sources an ontology may read. The
 * sampling settings of a data source belong to the installation and stay with administrators.
 */
@RestController
@RequestMapping("/api/ontology/admin")
@PreAuthorize(WorkspaceAccess.MAY_BUILD)
public class OntologyDetectionController {

    public record DetectionRequest(Long dataSourceId) { }

    public record SourceSettings(Boolean overlapCheck, Integer sampleSize) { }

    private final DetectionJobs detections;
    private final OntologyOwners owners;
    private final DataSourceRepository dataSources;
    private final OntologySourceSettingRepository settings;

    public OntologyDetectionController(DetectionJobs detections, OntologyOwners owners, DataSourceRepository dataSources,
                                       OntologySourceSettingRepository settings) {
        this.detections = detections;
        this.owners = owners;
        this.dataSources = dataSources;
        this.settings = settings;
    }

    @PostMapping("/workspaces/{workspace}/detections")
    public DetectionJob detect(@PathVariable String workspace, @RequestBody DetectionRequest request) {
        return detections.start(owners.scope(workspace), request.dataSourceId());
    }

    @GetMapping("/workspaces/{workspace}/detections/latest")
    public ResponseEntity<DetectionJob> latest(@PathVariable String workspace) {
        OntologyScope scope = owners.scope(workspace);
        owners.requireView(scope);
        return detections.latest(scope.key()).map(ResponseEntity::ok).orElse(ResponseEntity.noContent().build());
    }

    @GetMapping("/detections/{id}")
    public ResponseEntity<DetectionJob> detection(@PathVariable String id) {
        return detections.job(id).filter(job -> {
            owners.requireView(owners.scope(job.getWorkspace()));
            return true;
        }).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/detections/{id}/cancel")
    public Map<String, Object> cancel(@PathVariable String id) {
        return Map.of("cancelled", detections.cancel(id));
    }

    /** Database sources the ontology of this workspace may read, with their sampling settings. */
    @GetMapping("/workspaces/{workspace}/sources")
    public List<Map<String, Object>> sources(@PathVariable String workspace) {
        OntologyScope scope = owners.scope(workspace);
        owners.requireView(scope);
        return dataSources.findAll().stream().filter(d -> d.isDatabaseSource() && detections.usableIn(d, scope)).map(d -> {
            OntologySourceSetting s = settings.findByDataSourceId(d.getId()).orElseGet(OntologySourceSetting::new);
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", d.getId());
            row.put("name", d.getName());
            row.put("overlapCheck", s.isOverlapCheck());
            row.put("sampleSize", s.getSampleSize());
            return row;
        }).toList();
    }

    @PutMapping("/sources/{id}/settings")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> saveSettings(@PathVariable Long id, @RequestBody SourceSettings body) {
        dataSources.findById(id).orElseThrow(() -> new IllegalArgumentException("Data source " + id + " not found."));
        OntologySourceSetting s = settings.findByDataSourceId(id).orElseGet(() -> {
            OntologySourceSetting fresh = new OntologySourceSetting();
            fresh.setDataSourceId(id);
            return fresh;
        });
        if (body.overlapCheck() != null) s.setOverlapCheck(body.overlapCheck());
        if (body.sampleSize() != null) s.setSampleSize(body.sampleSize());
        settings.save(s);
        return Map.of("overlapCheck", s.isOverlapCheck(), "sampleSize", s.getSampleSize());
    }

    @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
    public ResponseEntity<Map<String, Object>> refused(RuntimeException e) {
        return ResponseEntity.badRequest().body(Map.of("errors", List.of(String.valueOf(e.getMessage()))));
    }
}
