package ai.octryx.capisco.datamanagement.datasource.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.ZoneId;
import java.util.Locale;

/**
 * The statement that gives a new connection a fixed time zone ({@code app.datasource.session-time-zone}, default UTC),
 * so {@code date_trunc}, {@code ::date} and {@code now()} in page SQL do not follow the time zone of the server process.
 */
final class SessionTimeZone {

    private static final Logger logger = LoggerFactory.getLogger(SessionTimeZone.class);

    private SessionTimeZone() {
    }

    /**
     * @param zone a time zone id such as UTC or Europe/Paris; blank or "jvm" keeps the driver's default
     * @return the statement for PostgreSQL, H2, MySQL and MariaDB; null for other engines, which keep their own setting
     */
    static String initSql(String driverClass, String url, String zone) {
        if (zone == null || zone.isBlank() || zone.trim().equalsIgnoreCase("jvm")) return null;
        String id;
        try {
            id = ZoneId.of(zone.trim()).getId();
        } catch (RuntimeException invalid) {
            logger.warn("app.datasource.session-time-zone '{}' is not a time zone id; connections keep their default", zone);
            return null;
        }
        String engine = ((driverClass == null ? "" : driverClass) + " " + (url == null ? "" : url)).toLowerCase(Locale.ROOT);
        if (engine.contains("mysql") || engine.contains("mariadb")) {
            return "SET time_zone = '" + (id.equals("UTC") || id.equals("Z") ? "+00:00" : id) + "'";
        }
        if (engine.isBlank() || engine.contains("postgresql") || engine.contains(":h2:") || engine.contains("org.h2.")) {
            return "SET TIME ZONE '" + id + "'";
        }
        return null;
    }
}
