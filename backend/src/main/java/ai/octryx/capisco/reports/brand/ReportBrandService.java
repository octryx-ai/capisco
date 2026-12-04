package ai.octryx.capisco.reports.brand;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.reports.ReportTenants;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Report designs. Maintained by ADMIN only; read by everybody for the tenants they
 * see - a design applies to its tenant and every tenant below it, the global default to everything else.
 */
@Service
public class ReportBrandService {

    public static final List<Map<String, String>> FONTS = List.of(
            font("system-sans", "System sans-serif", "system-ui, -apple-system, \"Segoe UI\", Roboto, \"Noto Sans\", \"Liberation Sans\", sans-serif"),
            font("ibm-plex-sans", "IBM Plex Sans", "\"IBM Plex Sans\", system-ui, sans-serif"),
            font("ibm-plex-serif", "IBM Plex Serif", "\"IBM Plex Serif\", Georgia, serif"),
            font("ibm-plex-mono", "IBM Plex Mono", "\"IBM Plex Mono\", ui-monospace, monospace"));
    static final Set<String> FONT_KEYS = Set.of("system-sans", "ibm-plex-sans", "ibm-plex-serif", "ibm-plex-mono");
    static final List<String> COLOR_KEYS = List.of("primary", "text", "heading", "accent", "surface", "border");
    static final Map<String, String> DEFAULT_COLORS = Map.of("primary", "#2f5ba8", "text", "#1d232b",
            "heading", "#16181d", "accent", "#c8102e", "surface", "#f4f6f8", "border", "#d9dde3");
    static final Pattern COLOR = Pattern.compile("#[0-9a-fA-F]{6}");
    static final Pattern LANGUAGE = Pattern.compile("[a-z]{2,3}(-[A-Za-z]{2})?");
    static final int MAX_TEXT = 300;
    public static final Set<String> SLOTS = Set.of("logo", "logo2");

    /** The body of create/update. */
    public record Request(String name, Long tenantId, Map<String, Object> colors, String font, String headingFont,
                          Map<String, String> footerText, Map<String, String> confidentialityText, Long revision) {
    }

    /** An answer other than 200, with its code. */
    public static final class BrandException extends RuntimeException {
        private final HttpStatus status;
        private final String code;
        private final Map<String, Object> extra;

        public BrandException(HttpStatus status, String code, String message, Map<String, Object> extra) {
            super(message);
            this.status = status;
            this.code = code;
            this.extra = extra == null ? Map.of() : extra;
        }

        public HttpStatus status() { return status; }
        public String code() { return code; }
        public Map<String, Object> extra() { return extra; }
    }

    private final ReportBrandProfileRepository profiles;
    private final ReportBrandAssetRepository assets;
    private final ReportTenants tenants;
    private final AuditTrailService audit;
    private final ObjectMapper json = new ObjectMapper();
    private final BrandViews views;

    public ReportBrandService(ReportBrandProfileRepository profiles, ReportBrandAssetRepository assets,
                              ReportTenants tenants, AuditTrailService audit) {
        this.profiles = profiles;
        this.assets = assets;
        this.tenants = tenants;
        this.audit = audit;
        this.views = new BrandViews(assets, tenants, json);
    }

    private static Map<String, String> font(String key, String label, String css) {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("key", key);
        m.put("label", label);
        m.put("cssFamily", css);
        return m;
    }

    // ------------------------------------------------------------------ ADMIN

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public List<Map<String, Object>> list() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (ReportBrandProfile p : profiles.findAllByOrderByNameAsc()) out.add(views.adminView(p));
        return out;
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public Map<String, Object> get(String uuid) {
        return views.adminView(find(uuid));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public Map<String, Object> create(Request r) {
        BrandValidation.validate(r);
        if (r.tenantId() == null) {
            if (profiles.findFirstByTenantIdIsNullOrderByIdAsc().isPresent()) {
                throw new BrandException(HttpStatus.CONFLICT, "report.brand.defaultExists", "A default design exists already", null);
            }
        } else {
            if (!tenants.exists(r.tenantId())) throw BrandValidation.invalid(List.of("tenantId: unknown tenant"));
            if (profiles.findByTenantId(r.tenantId()).isPresent()) {
                throw new BrandException(HttpStatus.CONFLICT, "report.brand.tenantTaken", "This tenant has a design already", null);
            }
        }
        ReportBrandProfile p = new ReportBrandProfile();
        p.setTenantId(r.tenantId());
        apply(p, r);
        p.setCreatedBy(username());
        p = profiles.saveAndFlush(p);
        audit.record("CREATE", "REPORT_BRAND", p.getUuid(), "Created report design " + p.getName()
                + (p.getTenantId() == null ? " (default)" : " for tenant " + p.getTenantId()));
        return views.adminView(p);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public Map<String, Object> update(String uuid, Request r) {
        BrandValidation.validate(r);
        ReportBrandProfile p = profiles.lockByUuid(uuid).orElseThrow(BrandNotFound::new);
        if (r.revision() == null || r.revision() != p.getRevision()) {
            throw new BrandException(HttpStatus.CONFLICT, "report.brand.stale", "The design was changed in the meantime",
                    Map.of("currentRevision", p.getRevision()));
        }
        if (r.tenantId() != null && !r.tenantId().equals(p.getTenantId()) || r.tenantId() == null && p.getTenantId() != null) {
            throw BrandValidation.invalid(List.of("tenantId cannot be changed"));
        }
        apply(p, r);
        touch(p);
        profiles.saveAndFlush(p);
        audit.record("UPDATE", "REPORT_BRAND", uuid, "Changed report design " + p.getName() + " (revision " + p.getRevision() + ")");
        return views.adminView(p);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public void delete(String uuid) {
        ReportBrandProfile p = profiles.lockByUuid(uuid).orElseThrow(BrandNotFound::new);
        if (p.isDefaultProfile()) {
            throw new BrandException(HttpStatus.CONFLICT, "report.brand.defaultRequired", "The default design cannot be deleted", null);
        }
        assets.deleteAll(assets.findByProfileId(p.getId()));
        profiles.delete(p);
        audit.record("DELETE", "REPORT_BRAND", uuid, "Deleted report design " + p.getName());
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public Map<String, Object> uploadLogo(String uuid, String slot, byte[] bytes, String claimedType) {
        if (!SLOTS.contains(slot)) throw BrandValidation.invalid(List.of("slot must be logo or logo2"));
        ReportBrandProfile p = profiles.lockByUuid(uuid).orElseThrow(BrandNotFound::new);
        BrandImages.Checked image;
        try {
            image = BrandImages.check(bytes, claimedType);
        } catch (BrandImages.Invalid e) {
            throw new BrandException(HttpStatus.BAD_REQUEST, "report.brand.logoInvalid", e.getMessage(), null);
        }
        ReportBrandAsset a = new ReportBrandAsset();
        a.setProfileId(p.getId());
        a.setSlot(slot);
        a.setContentType(image.contentType());
        a.setBytes(image.bytes());
        a.setSizeBytes(image.bytes().length);
        a.setSha256(sha256(image.bytes()));
        a.setWidth(image.width());
        a.setHeight(image.height());
        a.setCreatedBy(username());
        a = assets.saveAndFlush(a);
        String previous = "logo".equals(slot) ? p.getLogoAssetUuid() : p.getLogo2AssetUuid();
        if ("logo".equals(slot)) p.setLogoAssetUuid(a.getUuid()); else p.setLogo2AssetUuid(a.getUuid());
        touch(p);
        profiles.saveAndFlush(p);
        if (previous != null) assets.findByUuid(previous).ifPresent(assets::delete);
        audit.record("UPLOAD", "REPORT_BRAND", uuid, "Logo (" + slot + ") for report design " + p.getName() + ": "
                + image.contentType() + ", " + image.bytes().length + " bytes, sha256 " + a.getSha256());
        return views.adminView(p);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public Map<String, Object> removeLogo(String uuid, String slot) {
        if (!SLOTS.contains(slot)) throw BrandValidation.invalid(List.of("slot must be logo or logo2"));
        ReportBrandProfile p = profiles.lockByUuid(uuid).orElseThrow(BrandNotFound::new);
        String previous = "logo".equals(slot) ? p.getLogoAssetUuid() : p.getLogo2AssetUuid();
        if ("logo".equals(slot)) p.setLogoAssetUuid(null); else p.setLogo2AssetUuid(null);
        touch(p);
        profiles.saveAndFlush(p);
        if (previous != null) assets.findByUuid(previous).ifPresent(assets::delete);
        audit.record("UPDATE", "REPORT_BRAND", uuid, "Removed " + slot + " of report design " + p.getName());
        return views.adminView(p);
    }

    // ------------------------------------------------------------------ reading (signed-in users)

    /** The design a report for this tenant uses; null = the caller's own tenant. Outside the caller's reach: 403. */
    @Transactional(readOnly = true)
    public Map<String, Object> effective(Long tenantId) {
        Long tenant = tenantId;
        if (tenant == null) {
            tenant = tenants.ownTenantId();
        } else if (!tenants.canSee(tenant)) {
            throw new AccessDeniedException("The tenant " + tenantId + " is outside your tenants.");
        }
        return views.effectiveView(resolve(tenant).orElse(null), false);
    }

    /**
     * The design for a render: a fixed design of the report if the caller reaches it, otherwise the design of the
     * report's tenant (else the caller's own tenant, else the default). Logos as data URIs.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> forRender(String fixedUuid, Long reportTenantId) {
        if (fixedUuid != null && !fixedUuid.isBlank() && !"auto".equals(fixedUuid)) {
            Optional<ReportBrandProfile> fixed = profiles.findByUuid(fixedUuid);
            if (fixed.isPresent() && (fixed.get().isDefaultProfile() || tenants.reachesDesignOf(fixed.get().getTenantId()))) {
                return views.effectiveView(fixed.get(), true);
            }
        }
        Long tenant = reportTenantId != null ? reportTenantId : tenants.ownTenantId();
        return views.effectiveView(resolve(tenant).orElse(null), true);
    }

    /** A logo, for whoever reaches its design (ADMIN: all); anything else is "not found". */
    @Transactional(readOnly = true)
    public ReportBrandAsset asset(String uuid) {
        ReportBrandAsset a = assets.findByUuid(uuid).orElseThrow(BrandNotFound::new);
        ReportBrandProfile p = profiles.findById(a.getProfileId()).orElseThrow(BrandNotFound::new);
        boolean current = a.getUuid().equals(p.getLogoAssetUuid()) || a.getUuid().equals(p.getLogo2AssetUuid());
        if (!current) throw new BrandNotFound();
        if (p.isDefaultProfile() || tenants.isAdmin() || tenants.reachesDesignOf(p.getTenantId())) return a;
        throw new BrandNotFound();
    }

    /** Nearest design up the tenant tree, else the default. */
    Optional<ReportBrandProfile> resolve(Long tenantId) {
        if (tenantId != null) {
            for (Long t : tenants.selfAndAncestors(tenantId)) {
                Optional<ReportBrandProfile> p = profiles.findByTenantId(t);
                if (p.isPresent()) return p;
            }
        }
        return profiles.findFirstByTenantIdIsNullOrderByIdAsc();
    }

    private void apply(ReportBrandProfile p, Request r) {
        p.setName(r.name().trim());
        p.setColorsJson(write(r.colors() == null ? Map.of() : r.colors()));
        p.setFont(r.font());
        p.setHeadingFont(r.headingFont());
        p.setFooterTextJson(write(BrandValidation.plain(r.footerText())));
        p.setConfidentialityTextJson(write(BrandValidation.plain(r.confidentialityText())));
    }

    private void touch(ReportBrandProfile p) {
        p.setRevision(p.getRevision() + 1);
        p.setUpdatedAt(Instant.now());
        p.setUpdatedBy(username());
    }

    private ReportBrandProfile find(String uuid) {
        return profiles.findByUuid(uuid).orElseThrow(BrandNotFound::new);
    }

    /** 404 report.brand.notFound */
    public static final class BrandNotFound extends RuntimeException {
        public BrandNotFound() {
            super("Report design not found");
        }
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static String username() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? null : auth.getName();
    }

    static String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }
}
