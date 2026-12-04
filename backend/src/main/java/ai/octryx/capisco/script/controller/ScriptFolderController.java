package ai.octryx.capisco.script.controller;

import ai.octryx.capisco.script.model.ScriptFolder;
import ai.octryx.capisco.script.service.ScriptFolderService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/** Script folders; reads are open to USER, changes need ADMIN. */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/scripts/folders")
public class ScriptFolderController {
    private static final Logger logger = LoggerFactory.getLogger(ScriptFolderController.class);

    @Autowired
    private ScriptFolderService scriptFolderService;

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping
    public ResponseEntity<List<ScriptFolder>> getAllFolders() {
        try {
            return ResponseEntity.ok()
                    .cacheControl(CacheControl.maxAge(10, TimeUnit.SECONDS))
                    .header("X-Content-Type-Options", "nosniff")
                    .body(scriptFolderService.getAllFolders());
        } catch (Exception e) {
            logger.error("Error getting script folders: {}", e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(new ArrayList<>());
        }
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/root")
    public ResponseEntity<List<ScriptFolder>> getRootFolders() {
        try {
            return ResponseEntity.ok(scriptFolderService.getRootFolders());
        } catch (Exception e) {
            logger.error("Error getting root script folders", e);
            return ResponseEntity.ok(new ArrayList<>());
        }
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/{parentId}/children")
    public ResponseEntity<List<ScriptFolder>> getChildFolders(@PathVariable Long parentId) {
        try {
            return ResponseEntity.ok(scriptFolderService.getChildFolders(parentId));
        } catch (Exception e) {
            logger.error("Error getting child folders", e);
            return ResponseEntity.ok(new ArrayList<>());
        }
    }

    @PostMapping
    public ResponseEntity<ScriptFolder> createFolder(@RequestBody ScriptFolder folder) {
        try {
            return ResponseEntity.status(HttpStatus.CREATED).body(scriptFolderService.createFolder(folder));
        } catch (Exception e) {
            logger.error("Error creating script folder", e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error creating folder", e);
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<ScriptFolder> updateFolder(@PathVariable Long id, @RequestBody ScriptFolder folder) {
        try {
            folder.setId(id);
            return ResponseEntity.ok(scriptFolderService.updateFolder(folder));
        } catch (Exception e) {
            logger.error("Error updating script folder", e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error updating folder", e);
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> deleteFolder(@PathVariable Long id) {
        try {
            scriptFolderService.deleteFolder(id);
            return ResponseEntity.ok(Map.of("message", "Folder deleted successfully"));
        } catch (Exception e) {
            logger.error("Error deleting script folder", e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error deleting folder", e);
        }
    }
}
