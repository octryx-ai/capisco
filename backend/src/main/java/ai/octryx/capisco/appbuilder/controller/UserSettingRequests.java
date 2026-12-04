package ai.octryx.capisco.appbuilder.controller;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

/** Request bodies of the user settings endpoints. */
final class UserSettingRequests {

    private UserSettingRequests() {
    }

    /** Fields shared by create and update; sharedAccess is VIEW or WRITE. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class UpdateSettingRequest {
        private Object settingValue;
        @JsonProperty("isDefault")
        @JsonAlias({"default"})
        private boolean isDefault = false;
        @JsonProperty("shared")
        private Boolean shared = null;
        @JsonProperty("sharedAccess")
        @JsonAlias({"access"})
        private String sharedAccess = null;
        @JsonProperty("tenantId")
        @JsonAlias({"tenant"})
        private Long tenantId = null;
        @JsonProperty("tenantIds")
        private List<Long> tenantIds = null;

        public Object getSettingValue() { return settingValue; }
        public void setSettingValue(Object settingValue) { this.settingValue = settingValue; }
        public boolean isDefault() { return isDefault; }
        public void setDefault(boolean isDefault) { this.isDefault = isDefault; }
        public Boolean getShared() { return shared; }
        public void setShared(Boolean shared) { this.shared = shared; }
        public String getSharedAccess() { return sharedAccess; }
        public void setSharedAccess(String sharedAccess) { this.sharedAccess = sharedAccess; }
        public Long getTenantId() { return tenantId; }
        public void setTenantId(Long tenantId) { this.tenantId = tenantId; }
        public List<Long> getTenantIds() { return tenantIds; }
        public void setTenantIds(List<Long> tenantIds) { this.tenantIds = tenantIds; }

        boolean changesSharing() {
            return settingValue != null || shared != null || sharedAccess != null || tenantId != null
                    || (tenantIds != null && !tenantIds.isEmpty());
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class CreateSettingRequest extends UpdateSettingRequest {
        private String settingName;

        public String getSettingName() { return settingName; }
        public void setSettingName(String settingName) { this.settingName = settingName; }
    }
}
