package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.Iterator;

/** Finds an action button in the stored page layout: published version, otherwise the newest revision. */
final class ApprovalButtonLookup {

    private static final Logger log = LoggerFactory.getLogger(ApprovalButtonLookup.class);
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final AppBuilderPageRepository pageRepo;
    private final AppBuilderPageVersionRepository verRepo;

    ApprovalButtonLookup(AppBuilderPageRepository pageRepo, AppBuilderPageVersionRepository verRepo) {
        this.pageRepo = pageRepo;
        this.verRepo = verRepo;
    }

    JsonNode resolve(Long pageId, String buttonId) {
        AppBuilderPage page = pageRepo.findById(pageId).orElse(null);
        if (page == null) return null;
        AppBuilderPageVersion ver = null;
        if (page.getActiveVersion() != null) {
            ver = verRepo.findByPageIdAndVersion(pageId, page.getActiveVersion());
        }
        if (ver == null) {
            ver = verRepo.findFirstByPageIdOrderByVersionDesc(pageId);
        }
        if (ver == null || ver.getLayoutJson() == null) return null;
        try {
            return findButton(MAPPER.readTree(ver.getLayoutJson()), buttonId);
        } catch (Exception e) {
            log.warn("Layout of page {} not readable: {}", pageId, e.getMessage());
            return null;
        }
    }

    /** actionButtons sits as a JSON string (or array) at any depth of the layout tree. */
    private static JsonNode findButton(JsonNode node, String buttonId) {
        if (node == null) return null;
        if (node.isObject()) {
            JsonNode raw = node.get("actionButtons");
            if (raw != null) {
                JsonNode buttons = raw;
                if (raw.isTextual()) {
                    try {
                        buttons = MAPPER.readTree(raw.asText());
                    } catch (Exception ignored) {
                        buttons = null;
                    }
                }
                if (buttons != null && buttons.isArray()) {
                    for (JsonNode b : buttons) {
                        if (buttonId.equals(b.path("id").asText(null))) return b;
                    }
                }
            }
            for (Iterator<JsonNode> it = node.elements(); it.hasNext(); ) {
                JsonNode found = findButton(it.next(), buttonId);
                if (found != null) return found;
            }
        } else if (node.isArray()) {
            for (JsonNode child : node) {
                JsonNode found = findButton(child, buttonId);
                if (found != null) return found;
            }
        }
        return null;
    }
}
