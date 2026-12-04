package ai.octryx.capisco.privacy;

import java.util.List;
import java.util.regex.Pattern;

/**
 * The default catalogue of column names that look personal, with a fitting mask - a proposal, never a decision.
 * Not proposed: organisation accounts, geo derivatives, counts and flags.
 */
public final class PiiSuggestions {

    private PiiSuggestions() {
    }

    public record Rule(String id, Pattern pattern, MaskType type, String label) {
    }

    /** Derived values that only carry the name of a personal field. */
    private static final Pattern NOT_PERSONAL = Pattern.compile(
            ".*(_count|_cnt|_total|_sum|_avg|_min|_max|_ratio|_pct|_country|_countrycode|_country_code|_match"
                    + "|_flag|_warning|_kinds?|_type|_valid|_present|_exists|_len|_length|_city_code)$"
                    + "|^(is|has|n|num)_.*");

    public static final List<Rule> CATALOGUE = List.of(
            rule("pan", "(^|.*_)(pan|card_?num(ber)?|card_no|primary_account_number)$",
                    MaskType.PAN, "Card number (PAN)"),
            rule("email", "(^|.*_)e_?mail(_?addr(ess)?)?$|^emails?$", MaskType.EMAIL, "E-mail address"),
            rule("phone", "(^|.*_)(phone|phone_?(number|nr|no)|mobile(_?phone)?|msisdn|tel|telefon|telephone"
                    + "|(primary|secondary|home|work)_?phone(number)?)$", MaskType.PHONE, "Phone number"),
            rule("name", "(^|.*_)(holder_?name|first_?name|last_?name|sur_?name|given_?name"
                    + "|family_?name|full_?name|customer_?name|person_?name)$",
                    MaskType.NAME, "Person name"),
            rule("ip", "(^|.*_)(ip|ip_?addr(ess)?|client_?ip|remote_?addr|source_?ip|src_?ip)$",
                    MaskType.IP, "IP address"),
            rule("address", "(^|.*_)(street|street_?address|addr(ess)?_?line_?\\d*|(ship|bill)(ing)?_?addr(ess)?"
                    + "(_?line_?\\d*)?|postal_?address|home_?address|address)$", MaskType.ADDRESS, "Postal address"),
            rule("postcode", "(^|.*_)(post_?code|postal_?code|zip(_?code)?|plz)$", MaskType.PARTIAL, "Postcode"),
            rule("city", "(^|.*_)((ship|bill)(ing)?_?addr(ess)?_?city|home_?city)$", MaskType.ADDRESS, "City of an address"),
            rule("account", "(^|.*_)(iban|account_?(number|no|nr)|bank_?account)$", MaskType.ACCOUNT, "IBAN / account number"),
            rule("person-key", "(^|.*_)(person_?(id|key)|customer_?(id|key)|user_?ref)$", MaskType.PARTIAL,
                    "Pseudonymous person key"),
            rule("device", "(^|.*_)(device_?(id|key|ref|fingerprint)|imei|idfa|gaid|android_?id)$", MaskType.PARTIAL,
                    "Device identifier (pseudonymous)"),
            rule("birth", "(^|.*_)(birth_?date|date_?of_?birth|dob|birthday)$", MaskType.FULL, "Date of birth"),
            rule("national-id", "(^|.*_)(passport(_?(no|number))?|national_?id|ssn|social_?security|tax_?id|personal_?id)$",
                    MaskType.FULL, "National / passport id"));

    /** The proposal for a column name, or null. */
    public static Rule suggest(String column) {
        String n = SqlLineage.normal(column);
        int dot = n.lastIndexOf('.');
        if (dot >= 0) {
            n = n.substring(dot + 1);
        }
        if (n.isEmpty() || NOT_PERSONAL.matcher(n).matches()) {
            return null;
        }
        for (Rule r : CATALOGUE) {
            if (r.pattern().matcher(n).matches()) {
                return r;
            }
        }
        return null;
    }

    private static Rule rule(String id, String regex, MaskType type, String label) {
        return new Rule(id, Pattern.compile(regex), type, label);
    }
}
