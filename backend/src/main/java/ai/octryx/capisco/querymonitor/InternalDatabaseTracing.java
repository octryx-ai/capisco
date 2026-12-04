package ai.octryx.capisco.querymonitor;

import ai.octryx.capisco.querymonitor.service.TraceService;
import org.hibernate.resource.jdbc.spi.StatementInspector;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.concurrent.atomic.AtomicInteger;

/**
 * Shows queries against our own database in the trace, registered as a Hibernate statement inspector via application.yml.
 * Hibernate instantiates it, so the service is held statically; it never modifies the statement.
 */
@Component
public class InternalDatabaseTracing {

    private static volatile TraceService trace;

    @Autowired
    public void setTrace(TraceService service) {
        trace = service;
    }

    public static class Inspector implements StatementInspector {

        public Inspector() { }

        /** For the log only: how many statements since the start. */
        private static final AtomicInteger COUNTED = new AtomicInteger();

        @Override
        public String inspect(String statement) {
            TraceService s = trace;
            if (s != null && s.isOn() && statement != null) {
                COUNTED.incrementAndGet();
                // As a point, not as an opened section: the inspector does not
                // learn when the statement finishes. The point in time and the
                // COUNT are what gives an N+1 away.
                s.point("app-db: " + shorten(statement));
            }
            return statement;
        }

        /**
         * Turn a statement into something readable in a waterfall: kind and
         * table. The full text is in the query monitor anyway.
         */
        private static String shorten(String a) {
            String t = a.replaceAll("\\s+", " ").trim();
            String kind = t.length() > 6 ? t.substring(0, 6).toLowerCase() : t;
            String table = "";
            int i = kind.startsWith("select") ? t.toLowerCase().indexOf(" from ")
                  : kind.startsWith("insert") ? t.toLowerCase().indexOf(" into ")
                  : kind.startsWith("update") ? 6 : t.toLowerCase().indexOf(" from ");
            if (i >= 0) {
                String rest = t.substring(Math.min(i + 6, t.length())).trim();
                int endPos = rest.indexOf(' ');
                table = endPos > 0 ? rest.substring(0, endPos) : rest;
            }
            return (kind.startsWith("select") || kind.startsWith("insert")
                    || kind.startsWith("update") || kind.startsWith("delete")
                    ? kind : "sql") + " " + table;
        }
    }
}
