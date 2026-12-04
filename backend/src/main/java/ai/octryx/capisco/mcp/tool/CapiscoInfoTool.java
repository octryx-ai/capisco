package ai.octryx.capisco.mcp.tool;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.i18n.repository.LanguageRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Which Capisco this is and who is signed in - the first call of a session, so the skill can check it fits. */
@Component
public class CapiscoInfoTool implements McpTool {

    private final String version;
    private final LanguageRepository languages;
    private final ai.octryx.capisco.mcp.McpSettings settings;

    public CapiscoInfoTool(@Value("${app.release-version:unknown}") String version, LanguageRepository languages,
                           ai.octryx.capisco.mcp.McpSettings settings) {
        this.version = version;
        this.languages = languages;
        this.settings = settings;
    }

    public String name() { return "capisco_info"; }
    public String title() { return "Capisco installation"; }

    public String description() {
        return "Which Capisco installation this is (name, URL, version), the signed-in user and their roles, and the active "
                + "languages. Call it first in a session: several installations may be connected, and the App Builder skill "
                + "names the minimum version it was written for.";
    }

    public Map<String, Object> inputSchema() {
        return Map.of("type", "object", "properties", Map.of(), "additionalProperties", false);
    }

    public Object call(JsonNode arguments) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("instance", settings.instanceName());
        out.put("url", settings.publicUrl());
        out.put("appUrl", settings.appUrl());
        out.put("version", version);
        out.put("user", auth.getName());
        out.put("roles", auth.getAuthorities().stream().map(GrantedAuthority::getAuthority)
                .map(a -> a.startsWith("ROLE_") ? a.substring(5) : a).sorted().toList());
        out.put("languages", languages.findAll().stream().filter(l -> l.isActive())
                .map(l -> Map.of("code", l.getLanguageCode(), "name", l.getLanguageName(), "default", l.isDefaultLanguage()))
                .toList());
        out.put("sourceLanguage", "en");
        return out;
    }
}
