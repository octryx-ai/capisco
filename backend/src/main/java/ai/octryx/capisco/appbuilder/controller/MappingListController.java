package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.appbuilder.dto.MappingListDto;
import ai.octryx.capisco.appbuilder.service.MappingListService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Mapping lists (code to display text): readable by USER for page rendering, maintained by ADMIN. */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/appbuilder/mapping-lists")
@RequiredArgsConstructor
@Slf4j
@CrossOrigin(origins = "*")
public class MappingListController {
    
    private final MappingListService mappingListService;
    private final ai.octryx.capisco.i18n.sync.TextRegistry textRegistry;
    
    @PreAuthorize(WorkspaceAccess.MAY_READ_OR_BUILD)
    @GetMapping
    public ResponseEntity<List<MappingListDto>> getAllMappingLists(@RequestParam(required = false) Long workspaceId) {
        try {
            List<MappingListDto> lists = mappingListService.getAllMappingLists(workspaceId);
            return ResponseEntity.ok(lists);
        } catch (org.springframework.security.access.AccessDeniedException e) {
            throw e;
        } catch (Exception e) {
            log.error("Error fetching mapping lists", e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/type/{type}")
    public ResponseEntity<List<MappingListDto>> getMappingListsByType(@PathVariable String type) {
        try {
            List<MappingListDto> lists = mappingListService.getMappingListsByType(type);
            return ResponseEntity.ok(lists);
        } catch (Exception e) {
            log.error("Error fetching mapping lists by type: {}", type, e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    /**
     * Several lists in one request, so a page does not spend its browser connections on one request per list. Unknown
     * ids are absent from the answer.
     */
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/batch")
    public ResponseEntity<List<MappingListDto>> getMappingListsByIds(@RequestParam("ids") List<Long> ids) {
        if (ids.size() > 200) {
            return ResponseEntity.badRequest().build();
        }
        try {
            List<MappingListDto> found = new java.util.ArrayList<>();
            for (Long id : new java.util.LinkedHashSet<>(ids)) {
                mappingListService.getMappingListById(id).ifPresent(found::add);
            }
            return ResponseEntity.ok(found);
        } catch (Exception e) {
            log.error("Error fetching mapping lists {}", ids, e);
            return ResponseEntity.internalServerError().build();
        }
    }

    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/{id}")
    public ResponseEntity<MappingListDto> getMappingListById(@PathVariable Long id) {
        try {
            return mappingListService.getMappingListById(id)
                    .map(ResponseEntity::ok)
                    .orElse(ResponseEntity.notFound().build());
        } catch (Exception e) {
            log.error("Error fetching mapping list with ID: {}", id, e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/exists/{name}")
    public ResponseEntity<Boolean> checkMappingListExists(@PathVariable String name) {
        try {
            boolean exists = mappingListService.existsByName(name);
            return ResponseEntity.ok(exists);
        } catch (Exception e) {
            log.error("Error checking if mapping list exists with name: {}", name, e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    @PostMapping
    public ResponseEntity<?> createMappingList(
            @RequestBody MappingListDto dto,
            @RequestParam(defaultValue = "false") boolean overwrite,
            @RequestParam(value = "lang", required = false) String authorLanguage) {
        try {
            MappingListDto created = mappingListService.createMappingList(dto, overwrite);
            registerTexts(created, authorLanguage);
            return ResponseEntity.ok(created);
        } catch (IllegalArgumentException e) {
            log.warn("Invalid request for creating mapping list: {}", e.getMessage());
            return ResponseEntity.badRequest().body(java.util.Map.of("message", String.valueOf(e.getMessage())));
        } catch (org.springframework.security.access.AccessDeniedException e) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.FORBIDDEN).body(java.util.Map.of("message", String.valueOf(e.getMessage())));
        } catch (Exception e) {
            log.error("Error creating mapping list", e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    @PutMapping("/{id}")
    public ResponseEntity<?> updateMappingList(@PathVariable Long id, @RequestBody MappingListDto dto,
                                                            @RequestParam(value = "lang", required = false) String authorLanguage) {
        try {
            MappingListDto updated = mappingListService.updateMappingList(id, dto);
            registerTexts(updated, authorLanguage);
            return ResponseEntity.ok(updated);
        } catch (IllegalArgumentException e) {
            log.warn("Invalid request for updating mapping list with ID {}: {}", id, e.getMessage());
            return ResponseEntity.badRequest().body(java.util.Map.of("message", String.valueOf(e.getMessage())));
        } catch (org.springframework.security.access.AccessDeniedException e) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.FORBIDDEN).body(java.util.Map.of("message", String.valueOf(e.getMessage())));
        } catch (Exception e) {
            log.error("Error updating mapping list with ID: {}", id, e);
            return ResponseEntity.internalServerError().build();
        }
    }
    
    /** The list's texts register themselves for translation (list.<list>.<code>.display|text); never fails the save. */
    private void registerTexts(MappingListDto list, String authorLanguage) {
        if (list == null || list.getItems() == null || textRegistry == null) return;
        try {
            java.util.List<ai.octryx.capisco.i18n.sync.TextRegistry.ListText> texts = new java.util.ArrayList<>();
            for (var item : list.getItems()) {
                texts.add(new ai.octryx.capisco.i18n.sync.TextRegistry.ListText(item.getSourceValue(), "display", item.getDisplayValue()));
                texts.add(new ai.octryx.capisco.i18n.sync.TextRegistry.ListText(item.getSourceValue(), "text", item.getTextValue()));
            }
            textRegistry.registerList(list.getId(), list.getName(), texts, authorLanguage);
        } catch (RuntimeException notRegistered) {
            log.warn("Texts of mapping list {} not registered: {}", list.getId(), notRegistered.getMessage());
        }
    }

    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteMappingList(@PathVariable Long id) {
        try {
            mappingListService.deleteMappingList(id);
            return ResponseEntity.noContent().build();
        } catch (IllegalArgumentException e) {
            log.warn("Invalid request for deleting mapping list with ID {}: {}", id, e.getMessage());
            return ResponseEntity.badRequest().body(java.util.Map.of("message", String.valueOf(e.getMessage())));
        } catch (org.springframework.security.access.AccessDeniedException e) {
            return ResponseEntity.status(org.springframework.http.HttpStatus.FORBIDDEN).body(java.util.Map.of("message", String.valueOf(e.getMessage())));
        } catch (Exception e) {
            log.error("Error deleting mapping list with ID: {}", id, e);
            return ResponseEntity.internalServerError().build();
        }
    }
}