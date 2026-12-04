package ai.octryx.capisco.privacy;

import java.util.Locale;

/**
 * How a personal value is shown while masking is on: enough to compare rows, never enough to use it.
 * Every mask ends with a tag derived from the full value (see {@link PiiMasker}).
 */
public enum MaskType {
    /** +44 *** ** 12 - country prefix and the last two digits. */
    PHONE,
    /** j***@example.com - first letter of the local part, the domain stays. */
    EMAIL,
    /** 4111 11** **** 1111 - issuer number (first six) and last four, as PCI DSS allows to display. */
    PAN,
    /** IBAN or account number: DE89 **** 3000 (for DE89370400440532013000) - country/check digits and the last four. */
    ACCOUNT,
    /** Initials, such as JD. */
    NAME,
    /** 192.168.*.* - the network part of an IPv4 address, the first two groups of an IPv6 address. */
    IP,
    /** B*** - first letter of an address line. */
    ADDRESS,
    /** ab****yz - first and last two characters of anything else (device ids, pseudonymous keys). */
    PARTIAL,
    /** *** - nothing of the value, only the tag. */
    FULL;

    /** Lenient parse for request bodies and layout JSON: unknown text gives null. */
    public static MaskType parse(Object raw) {
        if (raw == null) {
            return null;
        }
        String text = raw.toString().trim().toUpperCase(Locale.ROOT);
        if (text.equals("IBAN")) {
            return ACCOUNT;
        }
        for (MaskType t : values()) {
            if (t.name().equals(text)) {
                return t;
            }
        }
        return null;
    }
}
