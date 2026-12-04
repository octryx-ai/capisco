package ai.octryx.capisco.monitoring;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;

/**
 * One alert that fires right now, as read from the alert source: its name, severity, tenant (if it has one) and the
 * allowed labels. The fingerprint is its identity across polls - name plus labels, the way the store itself tells two
 * alerts apart.
 */
public record FiringAlert(String fingerprint, String origin, String alertname, String severity, String tenantKey,
                          Map<String, String> labels) {

    /** Labels that say nothing about WHICH alert it is. */
    private static final java.util.Set<String> NOT_IDENTITY = java.util.Set.of("alertstate", "__name__", "value", "time",
            "series", "tenantName", "metric");

    /** From a row of the configured alert source (one row per firing alert); null without a name. */
    static FiringAlert fromRow(String target, Map<String, Object> row) {
        Object name = row.get("alertname");
        if (name == null || String.valueOf(name).isBlank()) return null;
        var labels = new TreeMap<String, String>();
        for (var e : row.entrySet()) {
            if (e.getValue() == null || NOT_IDENTITY.contains(e.getKey())) continue;
            labels.put(e.getKey(), String.valueOf(e.getValue()));
        }
        Object severity = row.get("severity");
        Object tenant = row.get("tenant");
        return new FiringAlert(fingerprint(target, labels), MonitoringAlert.ORIGIN_STORE, String.valueOf(name),
                severity == null ? null : String.valueOf(severity), tenant == null || String.valueOf(tenant).isBlank() ? null : String.valueOf(tenant),
                Map.copyOf(labels));
    }

    static String fingerprint(String target, Map<String, String> labels) {
        var sorted = new TreeMap<>(labels);
        var text = new StringBuilder(target == null ? "" : target);
        sorted.forEach((k, v) -> text.append('\u0000').append(k).append('=').append(v));
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.toString().getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
