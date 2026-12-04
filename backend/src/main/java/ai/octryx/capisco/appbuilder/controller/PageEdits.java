package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.service.PageRevisionService;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Page list rows and the editable page attributes (name, address, stages, application). */
final class PageEdits {

    private PageEdits() {
    }

    /** The list rows of pages already filtered to what the caller may see. */
    static List<Map<String, Object>> rows(List<AppBuilderPage> viewable) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (AppBuilderPage p : viewable) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", p.getId());
            m.put("name", p.getName());
            m.put("owner", p.getOwner());
            m.put("activeVersion", p.getActiveVersion());
            m.put("activeVersionLabel", PageRevisionService.formatVersion(p.getActiveVersion()));
            m.put("draftVersion", p.getDraftVersion());
            m.put("draftVersionLabel", PageRevisionService.formatVersion(p.getDraftVersion()));
            m.put("publishedBy", p.getPublishedBy());
            m.put("publishedAt", p.getPublishedAt());
            m.put("applicationId", p.getApplicationId());
            m.put("slug", p.getSlug());
            m.put("stages", p.getStages());
            out.add(m);
        }
        return out;
    }

    /** Applies the sent attributes; absent keys stay untouched. */
    static void apply(AppBuilderPage p, Map<String, Object> body) {
        p.setName(String.valueOf(body.getOrDefault("name", p.getName())));
        // Empty slug: derive the address from the display name again.
        if (body.containsKey("slug")) {
            Object s = body.get("slug");
            String cleaned = s == null ? null : addressSafe(String.valueOf(s));
            p.setSlug(cleaned == null || cleaned.isBlank() ? null : cleaned);
        }
        // The stage marker (stage.StageService): only when sent, "" clears it
        if (body.containsKey("stages")) {
            Object st = body.get("stages");
            p.setStages(st == null ? null : String.valueOf(st));
        }
        // Only when sent; null/empty clears the assignment.
        if (body.containsKey("applicationId")) {
            Object appId = body.get("applicationId");
            if (appId == null || String.valueOf(appId).isBlank() || "null".equals(String.valueOf(appId))) {
                p.setApplicationId(null);
            } else {
                p.setApplicationId(Long.valueOf(String.valueOf(appId)));
            }
        }
    }

    /** Same shaping as slugify() in the frontend: lower case, umlauts spelled out, the rest hyphens. */
    static String addressSafe(String text) {
        if (text == null) return null;
        return text.trim().toLowerCase()
                .replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("ß", "ss")
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
    }
}
