package ai.octryx.capisco.reports.render;

import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.User;

import java.util.Arrays;
import java.util.List;

/**
 * The identity of a print view opened by the renderer: the user who asked for the PDF, with the authorities of that
 * request - nothing broader - and the render it belongs to. {@link #phase()} says whether the request presented the
 * ticket (only the session endpoint accepts that) or the session token.
 */
public final class ReportRenderAuthentication extends AbstractAuthenticationToken {

    public enum Phase { TICKET, SESSION }

    private final User principal;
    private final String renderId;
    private final Long pageId;
    private final Phase phase;

    public ReportRenderAuthentication(ReportRender render, Phase phase) {
        super(authorities(render.getAuthorities()));
        this.principal = new User(render.getUsername(), "", getAuthorities());
        this.renderId = render.getId();
        this.pageId = render.getPageId();
        this.phase = phase;
        setAuthenticated(true);
    }

    static List<GrantedAuthority> authorities(String csv) {
        if (csv == null || csv.isBlank()) return List.of();
        return Arrays.stream(csv.split(",")).map(String::trim).filter(s -> !s.isEmpty())
                .map(s -> (GrantedAuthority) new SimpleGrantedAuthority(s)).toList();
    }

    @Override
    public Object getCredentials() {
        return null;
    }

    @Override
    public Object getPrincipal() {
        return principal;
    }

    public String renderId() {
        return renderId;
    }

    public Long pageId() {
        return pageId;
    }

    public Phase phase() {
        return phase;
    }

    /** The render of the current request, if it came from the renderer. */
    public static ReportRenderAuthentication current() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth instanceof ReportRenderAuthentication r ? r : null;
    }
}
