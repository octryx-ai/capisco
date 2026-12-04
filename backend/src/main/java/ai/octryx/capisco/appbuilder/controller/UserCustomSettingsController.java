package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.controller.UserSettingRequests.CreateSettingRequest;
import ai.octryx.capisco.appbuilder.controller.UserSettingRequests.UpdateSettingRequest;
import ai.octryx.capisco.appbuilder.model.UserCustomSettings;
import ai.octryx.capisco.appbuilder.service.UserCustomSettingsService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;
import java.util.function.Supplier;

/** Per-user (optionally shared) settings of page components; FILTER and TABLE have their own paths. */
@RestController
@RequestMapping("/api/user-settings")
public class UserCustomSettingsController {

    private static final Logger log = LoggerFactory.getLogger(UserCustomSettingsController.class);
    private static final String BASE = "/pages/{pageId}/components/{componentId}";

    private final UserCustomSettingsService userSettingsService;

    public UserCustomSettingsController(UserCustomSettingsService userSettingsService) {
        this.userSettingsService = userSettingsService;
    }

    @GetMapping(BASE + "/filters")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> getFilterSettings(@PathVariable Long pageId, @PathVariable String componentId,
                                               Authentication auth) {
        return getSettings(pageId, componentId, "FILTER", auth);
    }

    @PostMapping(BASE + "/filters")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> createFilterSetting(@PathVariable Long pageId, @PathVariable String componentId,
                                                 @RequestBody CreateSettingRequest request, Authentication auth) {
        return createSetting(pageId, componentId, "FILTER", request, auth);
    }

    @PutMapping(BASE + "/filters/{settingName}")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> updateFilterSetting(@PathVariable Long pageId, @PathVariable String componentId,
                                                 @PathVariable String settingName,
                                                 @RequestBody UpdateSettingRequest request, Authentication auth) {
        return updateSetting(pageId, componentId, "FILTER", settingName, request, auth);
    }

    @DeleteMapping(BASE + "/filters/{settingName}")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> deleteFilterSetting(@PathVariable Long pageId, @PathVariable String componentId,
                                                 @PathVariable String settingName, Authentication auth) {
        return deleteSetting(pageId, componentId, "FILTER", settingName, auth);
    }

    @GetMapping(BASE + "/table")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> getTableSettings(@PathVariable Long pageId, @PathVariable String componentId,
                                              Authentication auth) {
        return getSettings(pageId, componentId, "TABLE", auth);
    }

    /** Table settings are never shared. */
    @PostMapping(BASE + "/table")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> createTableSetting(@PathVariable Long pageId, @PathVariable String componentId,
                                                @RequestBody CreateSettingRequest request, Authentication auth) {
        String userId = userId(auth);
        log.info("POST table setting user={}, page={}, component={}, name={}", userId, pageId, componentId, request.getSettingName());
        return attempt("create table setting", () -> userSettingsService.saveSetting(userId, pageId, componentId,
                "TABLE", request.getSettingName(), request.getSettingValue(), request.isDefault()));
    }

    @PutMapping(BASE + "/table/{settingName}")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> updateTableSetting(@PathVariable Long pageId, @PathVariable String componentId,
                                                @PathVariable String settingName,
                                                @RequestBody UpdateSettingRequest request, Authentication auth) {
        String userId = userId(auth);
        log.info("PUT table setting user={}, page={}, component={}, name={}", userId, pageId, componentId, settingName);
        return attempt("update table setting", () -> {
            if (request.getSettingValue() != null) {
                userSettingsService.saveSetting(userId, pageId, componentId, "TABLE", settingName, request.getSettingValue());
            }
            if (request.isDefault()) {
                userSettingsService.setAsDefault(userId, pageId, componentId, "TABLE", settingName);
            }
            return userSettingsService.getSetting(userId, pageId, componentId, "TABLE", settingName).orElse(null);
        });
    }

    @GetMapping(BASE + "/{settingType}")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> getSettings(@PathVariable Long pageId, @PathVariable String componentId,
                                         @PathVariable String settingType, Authentication auth) {
        String userId = userId(auth);
        log.debug("GET settings user={}, page={}, component={}, type={}", userId, pageId, componentId, settingType);
        return ok(userSettingsService.getSettings(userId, pageId, componentId, settingType.toUpperCase()));
    }

    @PostMapping(BASE + "/{settingType}")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> createSetting(@PathVariable Long pageId, @PathVariable String componentId,
                                           @PathVariable String settingType,
                                           @RequestBody CreateSettingRequest request, Authentication auth) {
        String userId = userId(auth);
        log.info("POST setting user={}, page={}, component={}, type={}, name={}", userId, pageId, componentId, settingType, request.getSettingName());
        return attempt("create setting", () -> userSettingsService.saveSetting(userId, pageId, componentId,
                settingType.toUpperCase(), request.getSettingName(), request.getSettingValue(), request.isDefault(),
                request.getShared(), request.getSharedAccess(), request.getTenantId(), request.getTenantIds()));
    }

    @PutMapping(BASE + "/{settingType}/{settingName}")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> updateSetting(@PathVariable Long pageId, @PathVariable String componentId,
                                           @PathVariable String settingType, @PathVariable String settingName,
                                           @RequestBody UpdateSettingRequest request, Authentication auth) {
        String userId = userId(auth);
        String type = settingType.toUpperCase();
        log.info("PUT setting user={}, page={}, component={}, type={}, name={}", userId, pageId, componentId, type, settingName);
        return attempt("update setting", () -> {
            if (request.changesSharing()) {
                userSettingsService.saveSetting(userId, pageId, componentId, type, settingName, request.getSettingValue(),
                        false, request.getShared(), request.getSharedAccess(), request.getTenantId(), request.getTenantIds());
            }
            if (request.isDefault()) {
                userSettingsService.setAsDefault(userId, pageId, componentId, type, settingName);
            }
            return userSettingsService.getSetting(userId, pageId, componentId, type, settingName).orElse(null);
        });
    }

    @DeleteMapping(BASE + "/{settingType}/{settingName}")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> deleteSetting(@PathVariable Long pageId, @PathVariable String componentId,
                                           @PathVariable String settingType, @PathVariable String settingName,
                                           Authentication auth) {
        String userId = userId(auth);
        log.info("DELETE setting user={}, page={}, component={}, type={}, name={}", userId, pageId, componentId, settingType, settingName);
        try {
            userSettingsService.deleteSetting(userId, pageId, componentId, settingType.toUpperCase(), settingName);
            return ResponseEntity.ok(Map.of("success", true));
        } catch (Exception e) {
            return failed("delete setting", e);
        }
    }

    @GetMapping(BASE + "/all")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> getAllSettings(@PathVariable Long pageId, @PathVariable String componentId,
                                            Authentication auth) {
        return ok(userSettingsService.getAllSettings(userId(auth), pageId, componentId));
    }

    @GetMapping(BASE + "/{settingType}/default")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> getDefaultSetting(@PathVariable Long pageId, @PathVariable String componentId,
                                               @PathVariable String settingType, Authentication auth) {
        Optional<UserCustomSettings> found = userSettingsService.getDefaultSetting(userId(auth), pageId, componentId,
                settingType.toUpperCase());
        return ok(found.orElse(null));
    }

    @PostMapping(BASE + "/{settingType}/{settingName}/set-default")
    @PreAuthorize("hasAnyRole(\'USER\',\'ADMIN\')")
    public ResponseEntity<?> setAsDefault(@PathVariable Long pageId, @PathVariable String componentId,
                                          @PathVariable String settingType, @PathVariable String settingName,
                                          Authentication auth) {
        String userId = userId(auth);
        log.info("POST set default user={}, page={}, component={}, type={}, name={}", userId, pageId, componentId, settingType, settingName);
        return attempt("set as default", () -> userSettingsService.setAsDefault(userId, pageId, componentId,
                settingType.toUpperCase(), settingName));
    }

    private static String userId(Authentication auth) {
        return auth != null ? auth.getName() : "anonymous";
    }

    private static ResponseEntity<?> ok(Object data) {
        return ResponseEntity.ok(Map.of("success", true, "data", data));
    }

    private static ResponseEntity<?> attempt(String what, Supplier<Object> action) {
        try {
            return ok(action.get());
        } catch (Exception e) {
            return failed(what, e);
        }
    }

    private static ResponseEntity<?> failed(String what, Exception e) {
        log.error("Failed to {}", what, e);
        return ResponseEntity.badRequest().body(Map.of("success", false, "error", e.getMessage()));
    }
}
