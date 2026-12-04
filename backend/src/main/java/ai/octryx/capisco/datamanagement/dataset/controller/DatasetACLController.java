package ai.octryx.capisco.datamanagement.dataset.controller;

import ai.octryx.capisco.datamanagement.dataset.dto.DatasetACLDto;
import ai.octryx.capisco.datamanagement.dataset.dto.DatasetACLRequest;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetACLService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/datasets/{datasetId}/acl")
@CrossOrigin(origins = {"http://localhost:3000", "http://127.0.0.1:3000"})
@PreAuthorize("hasRole('ADMIN')")
public class DatasetACLController {

    @Autowired
    private DatasetACLService datasetACLService;

    @GetMapping
    public ResponseEntity<List<DatasetACLDto>> getDatasetACL(@PathVariable Long datasetId) {
        List<DatasetACLDto> acls = datasetACLService.getDatasetACL(datasetId);
        return ResponseEntity.ok(acls);
    }

    @PostMapping
    public ResponseEntity<DatasetACLDto> addDatasetACL(
            @PathVariable Long datasetId,
            @RequestBody DatasetACLRequest request) {
        try {
            DatasetACLDto acl = datasetACLService.addDatasetACL(datasetId, request);
            return ResponseEntity.ok(acl);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }
    }

    @PutMapping("/{aclId}")
    public ResponseEntity<DatasetACLDto> updateDatasetACL(
            @PathVariable Long datasetId,
            @PathVariable Long aclId,
            @RequestBody DatasetACLRequest request) {
        try {
            DatasetACLDto acl = datasetACLService.updateDatasetACL(aclId, request);
            return ResponseEntity.ok(acl);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }
    }

    @DeleteMapping("/{aclId}")
    public ResponseEntity<Void> removeDatasetACL(
            @PathVariable Long datasetId,
            @PathVariable Long aclId) {
        try {
            datasetACLService.removeDatasetACL(aclId);
            return ResponseEntity.ok().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }
    }
}
