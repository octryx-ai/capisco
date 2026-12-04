package ai.octryx.capisco.appbuilder.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.model.UserCustomSettings;
import ai.octryx.capisco.appbuilder.repository.UserCustomSettingsRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.group.Group;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
@Transactional
public class UserCustomSettingsService {

    private static final Logger log = LoggerFactory.getLogger(UserCustomSettingsService.class);

    private final UserCustomSettingsRepository repository;
    private final ObjectMapper objectMapper;
    private final UserRepository userRepository;

    @Autowired
    public UserCustomSettingsService(UserCustomSettingsRepository repository, ObjectMapper objectMapper, UserRepository userRepository) {
        this.repository = repository;
        this.objectMapper = objectMapper;
        this.userRepository = userRepository;
    }

    public List<UserCustomSettings> getSettings(String userId, Long pageId, String componentId, String settingType) {
        log.debug(
                "Getting settings for user={}, page={}, component={}, type={}",
                userId,
                pageId,
                componentId,
                settingType);
        List<UserCustomSettings> own = repository.findByUserIdAndPageIdAndComponentIdAndSettingType(userId, pageId, componentId, settingType);
        Long tenantId = resolveTenantId(userId);
        try {
            // Load all shared settings for this page/component/type and filter in-memory by allowed tenants
            List<UserCustomSettings> sharedAll = repository.findByPageIdAndComponentIdAndSettingTypeAndSharedTrue(pageId, componentId, settingType);
            java.util.Set<Long> ids = new java.util.HashSet<>();
            own.forEach(s -> ids.add(s.getId()));
            for (UserCustomSettings s : sharedAll) {
                if (ids.contains(s.getId())) continue;
                boolean allow = false;
                // direct tenant match
                if (tenantId != null && s.getTenantId() != null && tenantId.equals(s.getTenantId())) {
                    allow = true;
                }
                // multi-tenant match via sharedTenants JSON
                if (!allow && tenantId != null && s.getSharedTenants() != null) {
                    try {
                        Long[] arr = objectMapper.readValue(s.getSharedTenants(), Long[].class);
                        for (Long t : arr) { if (tenantId.equals(t)) { allow = true; break; } }
                    } catch (Exception ignored) {}
                }
                if (allow) own.add(s);
            }
        } catch (Exception e) {
            log.warn("Failed to filter shared settings by tenant {}: {}", tenantId, e.getMessage());
        }
        return own;
    }

    public Optional<UserCustomSettings> getSetting(String userId, Long pageId, String componentId, String settingType, String settingName) {
        log.debug(
                "Getting setting for user={}, page={}, component={}, type={}, name={}",
                userId,
                pageId,
                componentId,
                settingType,
                settingName);
        return repository.findByUserIdAndPageIdAndComponentIdAndSettingTypeAndSettingName(userId, pageId, componentId, settingType, settingName);
    }

    public List<UserCustomSettings> getAllSettings(String userId, Long pageId, String componentId) {
        log.debug(
                "Getting all settings for user={}, page={}, component={}",
                userId,
                pageId,
                componentId);
        return repository.findByUserIdAndPageIdAndComponentId(userId, pageId, componentId);
    }

    public UserCustomSettings saveSetting(String userId, Long pageId, String componentId, String settingType, String settingName, Object settingValue) {
        log.info(
                "Saving setting for user={}, page={}, component={}, type={}, name={}",
                userId,
                pageId,
                componentId,
                settingType,
                settingName);

        String settingValueJson;
        try {
            settingValueJson = objectMapper.writeValueAsString(settingValue);
        } catch (JsonProcessingException e) {
            log.error("Failed to serialize setting value to JSON", e);
            throw new RuntimeException("Failed to serialize setting value", e);
        }

        Optional<UserCustomSettings> existingSetting = repository.findByUserIdAndPageIdAndComponentIdAndSettingTypeAndSettingName(
                userId, pageId, componentId, settingType, settingName);

        UserCustomSettings setting;
        if (existingSetting.isPresent()) {
            setting = existingSetting.get();
            setting.setSettingValue(settingValueJson);
            setting.setUpdatedAt(LocalDateTime.now());
            log.debug("Updated existing setting with id={}", setting.getId());
        } else {
            setting = new UserCustomSettings();
            setting.setUserId(userId);
            setting.setPageId(pageId);
            setting.setComponentId(componentId);
            setting.setSettingType(settingType);
            setting.setSettingName(settingName);
            setting.setSettingValue(settingValueJson);
            setting.setIsDefault(false);
            setting.setTenantId(resolveTenantId(userId));
            log.debug("Created new setting");
        }

        return repository.save(setting);
    }

    public UserCustomSettings saveSetting(
            String userId,
            Long pageId,
            String componentId,
            String settingType,
            String settingName,
            Object settingValue,
            boolean isDefault) {
        if (isDefault) {
            repository.clearAllDefaultsForSettingType(userId, pageId, componentId, settingType);
            log.debug(
                    "Cleared all defaults for user={}, page={}, component={}, type={}",
                    userId,
                    pageId,
                    componentId,
                    settingType);
        }

        UserCustomSettings setting = saveSetting(userId, pageId, componentId, settingType, settingName, settingValue);
        setting.setIsDefault(isDefault);
        return repository.save(setting);
    }

    public UserCustomSettings saveSetting(
            String userId,
            Long pageId,
            String componentId,
            String settingType,
            String settingName,
            Object settingValue,
            boolean isDefault,
            Boolean shared,
            String sharedAccess) {
        UserCustomSettings setting = saveSetting(userId, pageId, componentId, settingType, settingName, settingValue, isDefault);
        Boolean beforeShared = setting.getShared();
        String beforeAccess = setting.getSharedAccess();
        if (shared != null) setting.setShared(shared);
        if (sharedAccess != null) setting.setSharedAccess(sharedAccess);
        if (Boolean.TRUE.equals(setting.getShared())) {
            setting.setTenantId(resolveTenantId(userId));
        }
        UserCustomSettings saved = repository.save(setting);
        log.debug("Shared flags updated for setting '{}': shared {}->{} access {}->{} tenantId={}",
                settingName, beforeShared, saved.getShared(), beforeAccess, saved.getSharedAccess(), saved.getTenantId());
        return saved;
    }

    private ai.octryx.capisco.tenant.TenantContextService tenantScope;

    /** Optional so that plain unit tests can build the service; in the application it is always there. */
    @Autowired(required = false)
    void setTenantScope(ai.octryx.capisco.tenant.TenantContextService tenantScope) {
        this.tenantScope = tenantScope;
    }

    /** A view may be shared only with tenants the sharer sees. */
    private void requireVisible(Long tenantId, List<Long> tenantIds) {
        List<Long> asked = new java.util.ArrayList<>();
        if (tenantId != null) asked.add(tenantId);
        if (tenantIds != null) asked.addAll(tenantIds);
        if (tenantScope == null || asked.isEmpty()) return;
        var visible = tenantScope.visibleTenantIds();
        if (visible.isEmpty()) return;
        for (Long id : asked) {
            if (id != null && !visible.get().contains(id)) {
                throw new org.springframework.security.access.AccessDeniedException(
                        "A view can only be shared with your own tenants (tenant "
                                + id
                                + " is not one of them).");
            }
        }
    }

    public UserCustomSettings saveSetting(
            String userId,
            Long pageId,
            String componentId,
            String settingType,
            String settingName,
            Object settingValue,
            boolean isDefault,
            Boolean shared,
            String sharedAccess,
            Long tenantId,
            List<Long> tenantIds) {
        requireVisible(tenantId, tenantIds);
        UserCustomSettings setting = saveSetting(userId, pageId, componentId, settingType, settingName, settingValue, isDefault, shared, sharedAccess);
        // Effective shared state: the existing value when none is given.
        boolean effectiveShared = (shared != null) ? shared : Boolean.TRUE.equals(setting.getShared());
        if (effectiveShared) {
            if (tenantId != null) {
                setting.setTenantId(tenantId);
            } else if (setting.getTenantId() == null) {
                setting.setTenantId(resolveTenantId(userId));
            }
            // Shared tenants change only when explicitly given.
            if (tenantIds != null) {
                try {
                    if (!tenantIds.isEmpty()) {
                        setting.setSharedTenants(objectMapper.writeValueAsString(tenantIds));
                    } else {
                        setting.setSharedTenants(null);
                    }
                } catch (Exception e) {
                    log.warn(
                            "Failed to serialize tenantIds for setting '{}': {}",
                            settingName,
                            e.getMessage());
                }
            }
            setting = repository.save(setting);
            log.debug(
                    "Tenant/share set for setting '{}': tenantId={}, extraTenants={}",
                    settingName,
                    setting.getTenantId(),
                    setting.getSharedTenants());
        } else if (shared != null && !shared) {
            setting.setTenantId(null);
            setting.setSharedTenants(null);
            setting = repository.save(setting);
            log.debug("Unshared setting '{}'", settingName);
        }
        return setting;
    }

    public UserCustomSettings setAsDefault(String userId, Long pageId, String componentId, String settingType, String settingName) {
        log.info(
                "Setting as default: user={}, page={}, component={}, type={}, name={}",
                userId,
                pageId,
                componentId,
                settingType,
                settingName);

        Optional<UserCustomSettings> settingOpt = repository.findByUserIdAndPageIdAndComponentIdAndSettingTypeAndSettingName(
                userId, pageId, componentId, settingType, settingName);

        if (settingOpt.isEmpty()) {
            throw new RuntimeException("Setting not found: " + settingName);
        }

        repository.clearAllDefaultsForSettingType(userId, pageId, componentId, settingType);
        
        UserCustomSettings setting = settingOpt.get();
        setting.setIsDefault(true);
        setting.setUpdatedAt(LocalDateTime.now());
        
        return repository.save(setting);
    }

    public Optional<UserCustomSettings> getDefaultSetting(String userId, Long pageId, String componentId, String settingType) {
        log.debug(
                "Getting default setting for user={}, page={}, component={}, type={}",
                userId,
                pageId,
                componentId,
                settingType);
        return repository.findByUserIdAndPageIdAndComponentIdAndSettingTypeAndIsDefaultTrue(userId, pageId, componentId, settingType);
    }

    public void deleteSetting(String userId, Long pageId, String componentId, String settingType, String settingName) {
        log.info(
                "Deleting setting: user={}, page={}, component={}, type={}, name={}",
                userId,
                pageId,
                componentId,
                settingType,
                settingName);
        repository.deleteByUserIdAndPageIdAndComponentIdAndSettingTypeAndSettingName(userId, pageId, componentId, settingType, settingName);
    }

    /**
     * Tenant of a shared setting: the user's own assignment first, the first group's tenant as fallback. The tenant
     * marker is deliberately ignored.
     */
    private Long resolveTenantId(String username) {
        try {
            Optional<User> userOpt = userRepository.findByUsername(username);
            if (userOpt.isEmpty()) return null;
            User user = userOpt.get();
            if (user.getAssignedTenantId() != null) {
                return user.getAssignedTenantId();
            }
            for (Group g : user.getGroups()) {
                if (g.getTenant() != null && g.getTenant().getId() != null) {
                    return g.getTenant().getId();
                }
            }
        } catch (Exception e) {
            log.warn("Could not resolve tenant for user {}: {}", username, e.getMessage());
        }
        return null;
    }
}
