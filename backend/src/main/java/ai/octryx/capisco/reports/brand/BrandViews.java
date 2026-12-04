package ai.octryx.capisco.reports.brand;

import ai.octryx.capisco.reports.ReportTenants;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.reports.brand.ReportBrandService.*;

/** The answers about a report design: the admin view and the effective view a report reads. */
final class BrandViews {

    private final ReportBrandAssetRepository assets;
    private final ReportTenants tenants;
    private final ObjectMapper json;

    BrandViews(ReportBrandAssetRepository assets, ReportTenants tenants, ObjectMapper json) {
        this.assets = assets;
        this.tenants = tenants;
        this.json = json;
    }

    Map<String, Object> adminView(ReportBrandProfile p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("uuid", p.getUuid());
        m.put("name", p.getName());
        m.put("tenantId", p.getTenantId());
        m.put("tenantName", tenants.tenantName(p.getTenantId()));
        m.put("isDefault", p.isDefaultProfile());
        m.put("colors", read(p.getColorsJson()));
        m.put("font", p.getFont());
        m.put("headingFont", p.getHeadingFont());
        m.put("footerText", read(p.getFooterTextJson()));
        m.put("confidentialityText", read(p.getConfidentialityTextJson()));
        m.put("logo", assetView(p.getLogoAssetUuid(), false));
        m.put("logo2", assetView(p.getLogo2AssetUuid(), false));
        m.put("revision", p.getRevision());
        m.put("createdAt", p.getCreatedAt());
        m.put("createdBy", p.getCreatedBy());
        m.put("updatedAt", p.getUpdatedAt());
        m.put("updatedBy", p.getUpdatedBy());
        return m;
    }

    /** What a report reads: no tenant, no maintenance fields; missing colours filled with the defaults. */
    Map<String, Object> effectiveView(ReportBrandProfile p, boolean dataUris) {
        Map<String, Object> colors = new LinkedHashMap<>();
        Map<String, Object> stored = p == null ? Map.of() : read(p.getColorsJson());
        for (String key : COLOR_KEYS) colors.put(key, stored.getOrDefault(key, DEFAULT_COLORS.get(key)));
        colors.put("chartPalette", stored.getOrDefault("chartPalette", List.of()));
        String font = p == null || p.getFont() == null ? "system-sans" : p.getFont();
        String headingFont = p == null || p.getHeadingFont() == null ? font : p.getHeadingFont();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("uuid", p == null ? null : p.getUuid());
        m.put("name", p == null ? "Capisco" : p.getName());
        m.put("isDefault", p == null || p.isDefaultProfile());
        m.put("colors", colors);
        m.put("font", font);
        m.put("headingFont", headingFont);
        m.put("fontCss", cssOf(font));
        m.put("headingFontCss", cssOf(headingFont));
        m.put("footerText", p == null ? Map.of() : read(p.getFooterTextJson()));
        m.put("confidentialityText", p == null ? Map.of() : read(p.getConfidentialityTextJson()));
        m.put("logo", p == null ? null : assetView(p.getLogoAssetUuid(), dataUris));
        m.put("logo2", p == null ? null : assetView(p.getLogo2AssetUuid(), dataUris));
        return m;
    }

    private static String cssOf(String key) {
        return FONTS.stream().filter(f -> f.get("key").equals(key)).findFirst().orElse(FONTS.get(0)).get("cssFamily");
    }

    private Map<String, Object> assetView(String uuid, boolean dataUri) {
        if (uuid == null) return null;
        return assets.findByUuid(uuid).map(a -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("uuid", a.getUuid());
            m.put("url", "/api/reports/brand-assets/" + a.getUuid());
            m.put("contentType", a.getContentType());
            m.put("width", a.getWidth());
            m.put("height", a.getHeight());
            m.put("sizeBytes", a.getSizeBytes());
            m.put("sha256", a.getSha256());
            if (dataUri) m.put("dataUri", "data:" + a.getContentType() + ";base64," + Base64.getEncoder().encodeToString(a.getBytes()));
            return m;
        }).orElse(null);
    }

    Map<String, Object> read(String text) {
        if (text == null || text.isBlank()) return new LinkedHashMap<>();
        try {
            return json.readValue(text, new TypeReference<LinkedHashMap<String, Object>>() { });
        } catch (Exception e) {
            return new LinkedHashMap<>();
        }
    }
}
