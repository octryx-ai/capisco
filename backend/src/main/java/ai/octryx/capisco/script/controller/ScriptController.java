package ai.octryx.capisco.script.controller;

import ai.octryx.capisco.script.ScriptNameRule;
import ai.octryx.capisco.script.dto.ScriptDTO;
import ai.octryx.capisco.script.dto.ScriptRequest;
import ai.octryx.capisco.script.model.Script;
import ai.octryx.capisco.script.model.ScriptVersion;
import ai.octryx.capisco.script.service.ScriptService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Script CRUD. USER may read; everything else is ADMIN because a script is code running inside the backend.
 */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/scripts")
public class ScriptController {
    private static final Logger logger = LoggerFactory.getLogger(ScriptController.class);

    @Autowired
    private ScriptService scriptService;

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping
    public ResponseEntity<List<ScriptDTO>> getAllScripts(@RequestParam(required = false) Long folderId) {
        try {
            return ResponseEntity.ok(scriptService.getAllScripts(folderId).stream().map(ScriptDTO::new).toList());
        } catch (Exception e) {
            logger.error("Error getting scripts", e);
            return ResponseEntity.ok(new ArrayList<>());
        }
    }

    /** Returns the script with the content of its latest version. */
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/{id}")
    public ResponseEntity<ScriptDTO> getScriptById(@PathVariable Long id) {
        try {
            Script script = scriptService.getScriptById(id)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Script not found"));
            ScriptDTO dto = new ScriptDTO(script);
            dto.setContent(scriptService.getLatestScriptVersion(id).map(ScriptVersion::getContent).orElse(""));
            return ResponseEntity.ok(dto);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            logger.error("Error getting script", e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error retrieving script", e);
        }
    }

    @PostMapping
    public ResponseEntity<ScriptDTO> createScript(@RequestBody ScriptRequest request) {
        // Outside the try so RestExceptionHandler answers 400 with the reason.
        ScriptNameRule.check(request.getName());
        try {
            if (request.getName() == null || request.getName().trim().isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Script name is required");
            }
            if (request.getLanguage() == null || request.getLanguage().trim().isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Script language is required");
            }
            ScriptDTO dto = new ScriptDTO(scriptService.createScript(request));
            dto.setContent(request.getContent());
            return ResponseEntity.status(HttpStatus.CREATED).body(dto);
        } catch (IllegalArgumentException e) {
            logger.warn("Validation error creating script: {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            logger.error("Error creating script", e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error creating script", e);
        }
    }

    /** Updates metadata and, when content is sent, the draft version. */
    @PutMapping("/{id}")
    public ResponseEntity<ScriptDTO> updateScript(@PathVariable Long id, @RequestBody ScriptRequest request) {
        // Only a rename is judged by the name rule, so legacy names keep saving.
        Optional<Script> existing = scriptService.getScriptById(id);
        if (existing.isPresent() && request.getName() != null
                && !request.getName().equals(existing.get().getName())) {
            ScriptNameRule.check(request.getName());
        }
        try {
            Script script = existing
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Script not found"));
            if (request.getName() != null) script.setName(request.getName());
            if (request.getDescription() != null) script.setDescription(request.getDescription());
            if (request.getFolderId() != null) script.setFolderId(request.getFolderId());
            if (request.getLanguage() != null) script.setLanguage(request.getLanguage());
            if (request.getCategory() != null) script.setCategory(request.getCategory());
            Script updated = scriptService.updateScript(script);

            ScriptDTO dto = new ScriptDTO(updated);
            if (request.getContent() != null) {
                ScriptVersion newVersion = scriptService.createScriptVersion(id, request.getContent(),
                        request.getComment() != null ? request.getComment() : "Updated content");
                dto.setContent(newVersion.getContent());
            } else {
                scriptService.getLatestScriptVersion(id).ifPresent(v -> dto.setContent(v.getContent()));
            }
            return ResponseEntity.ok(dto);
        } catch (IllegalArgumentException e) {
            logger.warn("Validation error updating script: {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            logger.error("Error updating script", e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error updating script", e);
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> deleteScript(@PathVariable Long id) {
        try {
            scriptService.deleteScript(id);
            return ResponseEntity.ok(Map.of("message", "Script deleted successfully"));
        } catch (IllegalArgumentException e) {
            logger.warn("Invalid request to delete script: {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, e.getMessage());
        } catch (Exception e) {
            logger.error("Error deleting script", e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Error deleting script", e);
        }
    }
}
