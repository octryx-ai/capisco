package ai.octryx.capisco.messaging.sections;

import ai.octryx.capisco.i18n.LabelTexts;
import ai.octryx.capisco.messaging.SettingFieldViews;
import ai.octryx.capisco.messaging.inbound.InboundAccounts;
import ai.octryx.capisco.moduleapi.admin.ActionResult;
import ai.octryx.capisco.moduleapi.admin.AdminAction;
import ai.octryx.capisco.moduleapi.admin.AdminCaller;
import ai.octryx.capisco.moduleapi.admin.AdminSection;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.*;

/**
 * The settings screens of modules: ADMIN sections answer administrators only, SELF sections every signed-in user,
 * and the module sees who calls. Form values are validated against the section's fields before it sees them.
 */
@RestController
@RequestMapping("/api/module-sections")
@PreAuthorize("isAuthenticated()")
public class ModuleSectionsController {

    private static final Logger log = LoggerFactory.getLogger(ModuleSectionsController.class);
    private static final int MAX_RETURN_VALUE = 4096;

    public record SaveRequest(Map<String, String> values) {
    }

    public record ActionRequest(String recordId, Map<String, String> input, String origin) {
    }

    private final ModuleAdminSections sections;
    private final LabelTexts texts;

    public ModuleSectionsController(ModuleAdminSections sections, LabelTexts texts) {
        this.sections = sections;
        this.texts = texts;
    }

    /** The sections of one audience: {@code admin} (administrators only) or {@code self}. */
    @GetMapping
    public List<Map<String, Object>> list(@RequestParam(defaultValue = "admin") String audience, Authentication auth) {
        AdminSection.Audience wanted = "self".equalsIgnoreCase(audience) ? AdminSection.Audience.SELF
                : AdminSection.Audience.ADMIN;
        if (wanted == AdminSection.Audience.ADMIN && !admin(auth)) throw new SecurityException("Administrators only");
        return sections.all().values().stream().filter(s -> s.audience() == wanted).map(this::describe).toList();
    }

    @GetMapping("/{id}/rows")
    public List<Map<String, Object>> rows(@PathVariable String id, Authentication auth) {
        AdminSection section = allowed(id, auth);
        return section.rows(caller(auth, null)).stream().map(r -> {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("id", r.id());
            out.put("cells", r.cells());
            out.put("values", r.values());
            out.put("actions", r.actions());
            return out;
        }).toList();
    }

    @PostMapping("/{id}/records")
    public ResponseEntity<Map<String, String>> create(@PathVariable String id, @RequestBody SaveRequest request,
                                                      Authentication auth) {
        AdminSection section = editable(id, auth);
        String saved = section.save(caller(auth, null), null,
                InboundAccounts.validated(section.fields(), request.values()));
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("id", saved));
    }

    @PutMapping("/{id}/records/{recordId}")
    public Map<String, String> update(@PathVariable String id, @PathVariable String recordId,
                                      @RequestBody SaveRequest request, Authentication auth) {
        AdminSection section = editable(id, auth);
        return Map.of("id", section.save(caller(auth, null), recordId,
                InboundAccounts.validated(section.fields(), request.values())));
    }

    @DeleteMapping("/{id}/records/{recordId}")
    public ResponseEntity<Void> delete(@PathVariable String id, @PathVariable String recordId, Authentication auth) {
        editable(id, auth).delete(caller(auth, null), recordId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/actions/{action}")
    public Map<String, Object> run(@PathVariable String id, @PathVariable String action,
                                   @RequestBody ActionRequest request, Authentication auth) {
        AdminSection section = allowed(id, auth);
        Map<String, String> input;
        if (AdminAction.RETURN.equals(action)) {
            input = returnInput(request.input());
        } else {
            AdminAction declared = section.actions().stream().filter(a -> a.id().equals(action)).findFirst()
                    .orElseThrow(() -> new NoSuchElementException("Unknown action"));
            if (declared.row() && (request.recordId() == null || request.recordId().isBlank())) {
                throw new IllegalArgumentException("This action needs a record");
            }
            input = InboundAccounts.validated(declared.inputs(), request.input());
        }
        ActionResult result = section.run(caller(auth, request.origin()), action, request.recordId(), input);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ok", result.ok());
        out.put("message", result.message() == null ? null : texts.resolve(result.message()));
        out.put("redirectUrl", safeRedirect(result.redirectUrl()));
        out.put("preview", result.preview());
        out.put("details", result.details());
        if (result.html() != null) out.put("html", result.html());
        return out;
    }

    @ExceptionHandler({IllegalArgumentException.class, UnsupportedOperationException.class, IllegalStateException.class})
    public ResponseEntity<Map<String, String>> refused(RuntimeException e) {
        return ResponseEntity.badRequest().body(Map.of("error", String.valueOf(e.getMessage())));
    }

    @ExceptionHandler(NoSuchElementException.class)
    public ResponseEntity<Map<String, String>> missing(RuntimeException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", String.valueOf(e.getMessage())));
    }

    @ExceptionHandler(SecurityException.class)
    public ResponseEntity<Map<String, String>> forbidden(RuntimeException e) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", String.valueOf(e.getMessage())));
    }

    private Map<String, Object> describe(AdminSection s) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", s.id());
        out.put("group", texts.resolve(s.group()));
        out.put("label", texts.resolve(s.label()));
        out.put("description", texts.resolve(s.description()));
        out.put("audience", s.audience().name());
        out.put("fields", SettingFieldViews.of(s.fields(), texts));
        out.put("columns", s.columns().stream().map(c -> Map.of("key", c.key(), "label", texts.resolve(c.label())))
                .toList());
        out.put("actions", s.actions().stream().map(a -> {
            Map<String, Object> view = new LinkedHashMap<>();
            view.put("id", a.id());
            view.put("label", texts.resolve(a.label()));
            view.put("row", a.row());
            view.put("inputs", SettingFieldViews.of(a.inputs(), texts));
            view.put("confirm", a.confirm() == null ? null : texts.resolve(a.confirm()));
            return view;
        }).toList());
        return out;
    }

    /** The section if the caller belongs to its audience; an unknown one and a forbidden one look the same. */
    private AdminSection allowed(String id, Authentication auth) {
        AdminSection section = sections.find(id).orElseThrow(() -> new NoSuchElementException("Unknown section"));
        if (section.audience() == AdminSection.Audience.ADMIN && !admin(auth)) {
            throw new NoSuchElementException("Unknown section");
        }
        return section;
    }

    private AdminSection editable(String id, Authentication auth) {
        AdminSection section = allowed(id, auth);
        if (section.fields().isEmpty()) throw new UnsupportedOperationException("This section is read-only");
        return section;
    }

    private static AdminCaller caller(Authentication auth, String origin) {
        return new AdminCaller(auth.getName(), admin(auth), origin(origin));
    }

    private static boolean admin(Authentication auth) {
        return auth != null && auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }

    /** Scheme, host, port and path of an http(s) screen address; anything else is dropped. */
    static String origin(String raw) {
        if (raw == null || raw.isBlank() || raw.length() > 500) return null;
        try {
            URI uri = URI.create(raw.strip());
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            if (!scheme.equals("https") && !scheme.equals("http")) return null;
            if (uri.getHost() == null || uri.getRawQuery() != null || uri.getRawFragment() != null
                    || uri.getUserInfo() != null) return null;
            String path = uri.getRawPath() == null ? "" : uri.getRawPath().replaceAll("/+$", "");
            return scheme + "://" + uri.getHost() + (uri.getPort() > 0 ? ":" + uri.getPort() : "") + path;
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    /** Only https (or http for loopback) addresses leave as a redirect. */
    static String safeRedirect(String url) {
        if (url == null) return null;
        try {
            URI uri = URI.create(url);
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            boolean loopback = "localhost".equalsIgnoreCase(uri.getHost()) || "127.0.0.1".equals(uri.getHost());
            if (scheme.equals("https") || (scheme.equals("http") && loopback)) return url;
        } catch (IllegalArgumentException ignored) {
            // falls through to the refusal below
        }
        log.warn("A module asked for a redirect to a refused address");
        return null;
    }

    private static Map<String, String> returnInput(Map<String, String> given) {
        Map<String, String> out = new LinkedHashMap<>();
        if (given == null) return out;
        given.forEach((k, v) -> {
            if (k != null && k.matches("[A-Za-z0-9_.-]{1,60}") && v != null && v.length() <= MAX_RETURN_VALUE) {
                out.put(k, v);
            }
        });
        return out;
    }
}
