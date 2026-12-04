package ai.octryx.capisco.help;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Sections of a help page meant for some roles only: {@code <div data-roles="ADMIN,EDITOR">...</div>}. The page is
 * stored whole; what a reader gets is cut on the server, so a section somebody may not read never reaches their browser
 * - not in the page, not in a search hit or its snippet.
 */
public final class HelpRoleSections {

    public static final String ATTRIBUTE = "data-roles";
    static final String ADMIN = "ADMIN";
    private static final Pattern ROLE = Pattern.compile("[A-Z0-9_]{1,64}");
    private static final int MAX_ROLES = 32;

    private HelpRoleSections() {
    }

    /**
     * The stored form of a data-roles value: upper case, without ROLE_, comma-separated, each role once. Anything that
     * is not [A-Z0-9_] is dropped.
     */
    public static String normalize(String value) {
        Set<String> roles = parse(value);
        return roles.isEmpty() ? ADMIN : String.join(",", roles);
    }

    /** The valid roles of a data-roles value, in order, each once. */
    static Set<String> parse(String value) {
        Set<String> out = new LinkedHashSet<>();
        if (value == null) return out;
        for (String part : value.split(",")) {
            String role = normalizeRole(part);
            if (ROLE.matcher(role).matches() && out.size() < MAX_ROLES) out.add(role);
        }
        return out;
    }

    /**
     * The HTML as this reader may see it. Sections for roles the reader does
     * not hold are taken out with everything inside; nested sections are
     * checked each on their own.
     */
    public static String forReader(String html, Set<String> readerRoles) {
        if (html == null || !html.contains(ATTRIBUTE)) return html;
        Set<String> held = new HashSet<>();
        if (readerRoles != null) for (String r : readerRoles) held.add(normalizeRole(r));
        if (held.contains(ADMIN)) return html;
        Document doc = Jsoup.parseBodyFragment(html);
        doc.outputSettings().prettyPrint(false);
        boolean removed = false;
        for (Element section : doc.select("div[" + ATTRIBUTE + "]")) {
            if (Collections.disjoint(parse(section.attr(ATTRIBUTE)), held)) {
                section.remove();
                removed = true;
            }
        }
        return removed ? doc.body().html() : html;
    }

    /** Roles of the signed-in user, upper case and without ROLE_. */
    public static Set<String> currentRoles() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth.getAuthorities() == null) return Set.of();
        Set<String> out = new HashSet<>();
        for (GrantedAuthority a : auth.getAuthorities()) {
            String role = normalizeRole(a.getAuthority());
            if (!role.isEmpty()) out.add(role);
        }
        return out;
    }

    static String normalizeRole(String role) {
        String r = role == null ? "" : role.trim().toUpperCase(Locale.ROOT);
        return r.startsWith("ROLE_") ? r.substring("ROLE_".length()) : r;
    }
}
