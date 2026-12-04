package ai.octryx.capisco.connector;

import java.net.InetAddress;
import java.util.Arrays;
import java.util.Set;

/**
 * Classifies an IP address for the egress policy. IPv6 forms that carry an IPv4 address (mapped,
 * compatible, NAT64, 6to4) are judged by that IPv4 address, so no private target hides behind them.
 */
final class NetworkAddresses {

    enum Kind { LOOPBACK, BLOCKED, PRIVATE, PUBLIC }

    /** Cloud metadata and host endpoints outside 169.254/16 (Alibaba, Azure wireserver, Oracle). */
    private static final Set<String> METADATA_V4 = Set.of("100.100.100.200", "168.63.129.16", "192.0.0.192");
    /** AWS instance metadata over IPv6 (fd00:ec2::254). */
    private static final byte[] METADATA_V6 = {(byte) 0xfd, 0, 0x0e, (byte) 0xc2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x02, 0x54};

    private NetworkAddresses() {
    }

    /** A literal address (IPv4 dotted, IPv6 with or without brackets) or null when the host is a name. */
    static InetAddress literal(String host) {
        if (host == null || host.isEmpty()) return null;
        String h = host.startsWith("[") && host.endsWith("]") ? host.substring(1, host.length() - 1) : host;
        boolean v6 = h.contains(":");
        boolean v4 = h.matches("[0-9]{1,10}(\\.[0-9]{1,10}){0,3}");
        if (!v6 && !v4) return null;
        try {
            return InetAddress.getByName(h); // a literal: no DNS lookup
        } catch (Exception e) {
            return null;
        }
    }

    static Kind classify(InetAddress address) {
        byte[] b = address.getAddress();
        return b.length == 4 ? classifyV4(b) : classifyV6(b);
    }

    private static Kind classifyV4(byte[] b) {
        int a0 = b[0] & 0xff, a1 = b[1] & 0xff, a2 = b[2] & 0xff;
        String dotted = a0 + "." + a1 + "." + a2 + "." + (b[3] & 0xff);
        if (a0 == 127) return Kind.LOOPBACK;
        if (a0 == 0 || (a0 == 169 && a1 == 254) || a0 >= 224 || METADATA_V4.contains(dotted)) return Kind.BLOCKED;
        if (a0 == 192 && a1 == 0 && a2 == 0) return Kind.BLOCKED; // IETF protocol assignments
        if (a0 == 10 || (a0 == 172 && (a1 & 0xf0) == 16) || (a0 == 192 && a1 == 168)) return Kind.PRIVATE;
        if (a0 == 100 && (a1 & 0xc0) == 64) return Kind.PRIVATE; // carrier-grade NAT, used by cluster networks
        if (a0 == 198 && (a1 & 0xfe) == 18) return Kind.PRIVATE; // benchmarking
        return Kind.PUBLIC;
    }

    private static Kind classifyV6(byte[] b) {
        if (Arrays.equals(b, METADATA_V6)) return Kind.BLOCKED;
        if (zero(b, 0, 10) && (b[10] & 0xff) == 0xff && (b[11] & 0xff) == 0xff) return classifyV4(tail(b, 12));
        if (zero(b, 0, 12)) {
            if (zero(b, 12, 15) && b[15] == 1) return Kind.LOOPBACK;
            if (zero(b, 12, 16)) return Kind.BLOCKED;
            return classifyV4(tail(b, 12)); // IPv4-compatible ::a.b.c.d
        }
        if (b[0] == 0 && b[1] == 0x64 && (b[2] & 0xff) == 0xff && (b[3] & 0xff) == 0x9b) {
            return zero(b, 4, 12) ? classifyV4(tail(b, 12)) : Kind.PRIVATE; // NAT64 well-known / local-use
        }
        if (b[0] == 0x20 && b[1] == 0x02) return classifyV4(tail(b, 2)); // 6to4
        if (b[0] == 0x20 && b[1] == 0x01 && zero(b, 2, 4)) return Kind.BLOCKED; // Teredo hides the IPv4 target
        if (b[0] == 0x20 && b[1] == 0x01 && b[2] == 0x0d && (b[3] & 0xff) == 0xb8) return Kind.BLOCKED; // documentation
        int first = b[0] & 0xff;
        if (first == 0xfe && (b[1] & 0xc0) == 0x80) return Kind.BLOCKED; // link-local fe80::/10
        if (first == 0xfe && (b[1] & 0xc0) == 0xc0) return Kind.PRIVATE; // deprecated site-local fec0::/10
        if ((first & 0xfe) == 0xfc) return Kind.PRIVATE; // unique local fc00::/7
        if ((first & 0xe0) != 0x20) return Kind.BLOCKED; // outside global unicast 2000::/3, incl. multicast
        return Kind.PUBLIC;
    }

    private static boolean zero(byte[] b, int from, int to) {
        for (int i = from; i < to; i++) {
            if (b[i] != 0) return false;
        }
        return true;
    }

    private static byte[] tail(byte[] b, int from) {
        return Arrays.copyOfRange(b, from, from + 4);
    }
}
