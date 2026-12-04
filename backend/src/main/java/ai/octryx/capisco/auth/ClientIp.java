package ai.octryx.capisco.auth;

import jakarta.servlet.http.HttpServletRequest;

/**
 * The client's IP address as the servlet container determined it. Behind a proxy, Tomcat's RemoteIpValve
 * (server.forward-headers-strategy=native) takes X-Forwarded-For only from trusted internal proxies, so a client cannot spoof it.
 */
public final class ClientIp {

    private ClientIp() {
    }

    public static String of(HttpServletRequest request) {
        return request.getRemoteAddr();
    }
}
