package ai.octryx.capisco.appbuilder.action;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

/**
 * Reads the PUBLISHED layout of a page: which buttons declare a page action and with
 * which properties. Page actions trust only this, never values sent by the browser.
 */
@Service
public class PublishedPageLayouts {

    private final AppBuilderPageRepository pages;
    private final AppBuilderPageVersionRepository versions;
    private final ObjectMapper json;

    public PublishedPageLayouts(AppBuilderPageRepository pages, AppBuilderPageVersionRepository versions, ObjectMapper json) {
        this.pages = pages;
        this.versions = versions;
        this.json = json;
    }

    /** Properties of every component of the published layout whose serverAction is {@code actionId}; empty when none or unpublished. */
    public List<JsonNode> buttonsDeclaring(Long pageId, String actionId) {
        var out = new ArrayList<JsonNode>();
        if (pageId == null || actionId == null) return out;
        var page = pages.findById(pageId).orElse(null);
        if (page == null || page.getActiveVersion() == null) return out;
        var version = versions.findByPageIdAndVersion(pageId, page.getActiveVersion());
        if (version == null) return out;
        JsonNode layout;
        try {
            layout = json.readTree(version.getLayoutJson());
        } catch (Exception e) {
            return out;
        }
        for (var container : layout.path("containers")) {
            for (var component : container.path("components")) {
                var properties = component.path("properties");
                if (actionId.equals(properties.path("serverAction").asText())) out.add(properties);
            }
        }
        return out;
    }
}
