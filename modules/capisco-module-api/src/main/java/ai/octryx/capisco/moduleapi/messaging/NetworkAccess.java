package ai.octryx.capisco.moduleapi.messaging;

import java.net.InetAddress;
import java.util.List;

/**
 * The installation's egress policy for modules that open their own connections. A refused target throws
 * {@link SecurityException} with the reason; the caller connects only to the addresses it got back.
 */
public interface NetworkAccess {

    /** Checks a host and port against the policy and returns the approved addresses. */
    List<InetAddress> approve(String host, int port);

    /** Checks an https (or allowed http) URL, e.g. a token endpoint, before an HTTP call. */
    void approveUrl(String url);
}
