package ai.octryx.capisco.script.controller;

import ai.octryx.capisco.script.dto.ScriptVersionDTO;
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

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Supplier;

/** Versions of a script: list, read, draft, publish, activate, compare. */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/scripts/{scriptId}/versions")
public class ScriptVersionController {
    private static final Logger logger = LoggerFactory.getLogger(ScriptVersionController.class);

    @Autowired
    private ScriptService scriptService;

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping
    public ResponseEntity<List<ScriptVersionDTO>> getScriptVersions(@PathVariable Long scriptId) {
        return guarded("Error retrieving script versions", () -> {
            requireScript(scriptId);
            return ResponseEntity.ok(scriptService.getScriptVersions(scriptId).stream()
                    .map(ScriptVersionDTO::new).toList());
        });
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/{versionId}")
    public ResponseEntity<ScriptVersionDTO> getScriptVersion(@PathVariable Long scriptId, @PathVariable Long versionId) {
        return guarded("Error retrieving script version", () -> {
            requireScript(scriptId);
            return found(scriptService.getScriptVersion(scriptId, versionId), "Script version not found");
        });
    }

    @PostMapping
    public ResponseEntity<ScriptVersionDTO> createScriptVersion(@PathVariable Long scriptId,
                                                                @RequestBody Map<String, String> versionData) {
        return guarded("Error creating script version", () -> {
            requireScript(scriptId);
            if (!versionData.containsKey("content")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Script content is required");
            }
            ScriptVersion created = scriptService.createScriptVersion(
                    scriptId, versionData.get("content"), versionData.getOrDefault("comment", ""));
            return ResponseEntity.status(HttpStatus.CREATED).body(new ScriptVersionDTO(created));
        });
    }

    @PostMapping("/publish")
    public ResponseEntity<ScriptVersionDTO> publishDraftVersion(@PathVariable Long scriptId) {
        return badRequestOnInvalid("Error publishing draft version",
                () -> ResponseEntity.ok(new ScriptVersionDTO(scriptService.publishDraftVersion(scriptId))));
    }

    @PostMapping("/{versionNumber}/activate")
    public ResponseEntity<ScriptVersionDTO> setActiveVersion(@PathVariable Long scriptId,
                                                             @PathVariable Integer versionNumber) {
        return badRequestOnInvalid("Error setting active version",
                () -> ResponseEntity.ok(new ScriptVersionDTO(scriptService.setActiveVersion(scriptId, versionNumber))));
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/compare")
    public ResponseEntity<Map<String, Object>> compareVersions(@PathVariable Long scriptId,
                                                               @RequestParam Long sourceVersionId,
                                                               @RequestParam Long targetVersionId) {
        return badRequestOnInvalid("Error comparing script versions", () -> ResponseEntity.ok(Map.<String, Object>of(
                "sourceVersionId", sourceVersionId,
                "targetVersionId", targetVersionId,
                "diff", scriptService.compareVersions(scriptId, sourceVersionId, targetVersionId))));
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/draft")
    public ResponseEntity<ScriptVersionDTO> getDraftVersion(@PathVariable Long scriptId) {
        return guarded("Error retrieving draft version", () -> {
            requireScript(scriptId);
            return found(scriptService.getDraftVersion(scriptId), "No draft version found for this script");
        });
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/active")
    public ResponseEntity<ScriptVersionDTO> getActiveVersion(@PathVariable Long scriptId) {
        return guarded("Error retrieving active version", () -> {
            requireScript(scriptId);
            return found(scriptService.getActiveVersion(scriptId), "No active version found for this script");
        });
    }

    private void requireScript(Long scriptId) {
        if (scriptService.getScriptById(scriptId).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Script not found");
        }
    }

    private static ResponseEntity<ScriptVersionDTO> found(Optional<ScriptVersion> version, String notFound) {
        return ResponseEntity.ok(new ScriptVersionDTO(version
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, notFound))));
    }

    /** Passes status exceptions through and maps anything else to 500. */
    private static <T> T guarded(String error, Supplier<T> action) {
        try {
            return action.get();
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            logger.error(error, e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, error, e);
        }
    }

    /** Maps IllegalArgumentException to 400 and anything else to 500. */
    private static <T> T badRequestOnInvalid(String error, Supplier<T> action) {
        try {
            return action.get();
        } catch (IllegalArgumentException e) {
            logger.warn("{}: {}", error, e.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        } catch (Exception e) {
            logger.error(error, e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, error, e);
        }
    }
}
