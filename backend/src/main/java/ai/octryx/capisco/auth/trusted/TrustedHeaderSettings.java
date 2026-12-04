package ai.octryx.capisco.auth.trusted;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

/**
 * Sign-in through a fronting proxy that authenticated the user and says so in request headers; off by default and only
 * safe when nothing but that proxy reaches the application. Environment: {@code APP_AUTH_TRUSTED_HEADER_ENABLED},
 * {@code _USER_HEADER}, {@code _GROUPS_HEADER}, {@code _ROLE_MAP} (e.g. {@code ADMIN:ADMIN,ANALYST:USER|Viewer}) and
 * {@code APP_AUTH_LOCAL_LOGIN_ENABLED}.
 */
@Component
public class TrustedHeaderSettings {

    private final boolean enabled;
    private final String userHeader;
    private final String groupsHeader;
    private final Map<String, Set<String>> roleMap;
    private final boolean localLoginEnabled;
    private final boolean groupSync;
    private final Map<String, Set<String>> groupMap;

    public TrustedHeaderSettings(
            @Value("${app.auth.trusted-header.enabled:false}") boolean enabled,
            @Value("${app.auth.trusted-header.user-header:X-Remote-User}") String userHeader,
            @Value("${app.auth.trusted-header.groups-header:X-Remote-Groups}") String groupsHeader,
            @Value("${app.auth.trusted-header.role-map:}") String roleMap,
            @Value("${app.auth.local-login.enabled:true}") boolean localLoginEnabled,
            @Value("${app.auth.trusted-header.group-sync:false}") boolean groupSync,
            @Value("${app.auth.trusted-header.group-map:}") String groupMap) {
        this.enabled = enabled;
        this.userHeader = userHeader;
        this.groupsHeader = groupsHeader;
        this.roleMap = parseRoleMap(roleMap);
        this.localLoginEnabled = localLoginEnabled;
        this.groupSync = groupSync;
        this.groupMap = parseRoleMap(groupMap, false);
        if (enabled && this.roleMap.isEmpty()) {
            // Without a map nobody gets a role, so nobody gets in - say why now,
            // not on the first user's empty screen.
            throw new IllegalStateException("app.auth.trusted-header.enabled is set but "
                    + "app.auth.trusted-header.role-map is empty (e.g. ADMIN:ADMIN,ANALYST:USER)");
        }
    }

    public boolean enabled() {
        return enabled;
    }

    public String userHeader() {
        return userHeader;
    }

    public String groupsHeader() {
        return groupsHeader;
    }

    public boolean localLoginEnabled() {
        return localLoginEnabled;
    }

    /** The application roles the proxy's groups grant; empty means no access. */
    public Set<String> rolesFor(String groupsHeaderValue) {
        if (groupsHeaderValue == null || groupsHeaderValue.isBlank()) {
            return Collections.emptySet();
        }
        Set<String> roles = new LinkedHashSet<>();
        for (String group : groupsHeaderValue.split("[,;\\s]+")) {
            Set<String> mapped = roleMap.get(group.trim().toUpperCase());
            if (mapped != null) {
                roles.addAll(mapped);
            }
        }
        return roles;
    }

    /**
     * Whether the sign-in proxy decides the user's application GROUPS (and through
     * them the tenant). Off by default: groups are then never touched.
     */
    public boolean groupSync() {
        return groupSync;
    }

    /**
     * The header's values, upper-cased - what group names and SSO roles are
     * matched against - plus the names APP_AUTH_TRUSTED_HEADER_GROUP_MAP adds
     * for renamings ({@code PROXY_VALUE:AppGroup|AppGroup}).
     */
    public Set<String> groupKeysFor(String groupsHeaderValue) {
        Set<String> keys = new LinkedHashSet<>();
        if (groupsHeaderValue == null || groupsHeaderValue.isBlank()) {
            return keys;
        }
        for (String value : groupsHeaderValue.split("[,;\\s]+")) {
            String v = value.trim();
            if (v.isEmpty()) continue;
            keys.add(v.toUpperCase());
            Set<String> mapped = groupMap.get(v.toUpperCase());
            if (mapped != null) mapped.forEach(m -> keys.add(m.toUpperCase()));
        }
        return keys;
    }

    static Map<String, Set<String>> parseRoleMap(String spec) {
        return parseRoleMap(spec, true);
    }

    /** {@code KEY:VALUE|VALUE,KEY:VALUE} - keys case-insensitive, values as written. */
    static Map<String, Set<String>> parseRoleMap(String spec, boolean stripRolePrefix) {
        Map<String, Set<String>> map = new LinkedHashMap<>();
        if (spec == null || spec.isBlank()) {
            return map;
        }
        for (String entry : spec.split(",")) {
            String[] parts = entry.split(":", 2);
            if (parts.length != 2 || parts[0].isBlank() || parts[1].isBlank()) {
                throw new IllegalStateException("Invalid role-map entry '" + entry.trim()
                        + "' - expected GROUP:ROLE or GROUP:ROLE|ROLE");
            }
            Set<String> roles = map.computeIfAbsent(parts[0].trim().toUpperCase(), k -> new LinkedHashSet<>());
            Arrays.stream(parts[1].split("\\|")).map(String::trim).filter(r -> !r.isEmpty())
                    .map(r -> stripRolePrefix && r.startsWith("ROLE_") ? r.substring(5) : r)
                    .forEach(roles::add);
        }
        return map;
    }
}
