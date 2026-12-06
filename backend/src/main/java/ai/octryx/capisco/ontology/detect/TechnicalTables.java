package ai.octryx.capisco.ontology.detect;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Tables that hold no business objects: migration history, sessions, locks, job schedulers, backups and Capisco's
 * own tables (excluded when the source turns out to be Capisco's database).
 */
public final class TechnicalTables {

    private static final Pattern TECHNICAL = Pattern.compile(
            "(flyway_schema_history|databasechangelog.*|schema_migrations|ar_internal_metadata|spring_session.*"
                    + "|qrtz_.*|shedlock|batch_job_.*|batch_step_.*|_.*|tmp_.*|temp_.*|.*_(bak|backup|tmp|temp|old))");

    /** Tables only a Capisco database has; when all are present, every table Capisco itself uses is left out. */
    private static final Set<String> CAPISCO_MARKERS = Set.of("appbuilder_page", "datasets", "datasources");

    private TechnicalTables() {
    }

    public static SchemaSnapshot without(SchemaSnapshot snapshot, Set<String> capiscoTables) {
        Set<String> names = snapshot.tables().stream().map(t -> lower(t.name())).collect(Collectors.toSet());
        boolean capiscoDatabase = names.containsAll(CAPISCO_MARKERS);
        Set<String> own = capiscoTables.stream().map(TechnicalTables::lower).collect(Collectors.toSet());
        List<SchemaSnapshot.Table> kept = snapshot.tables().stream()
                .filter(t -> !TECHNICAL.matcher(lower(t.name())).matches())
                .filter(t -> !(capiscoDatabase && (own.contains(lower(t.name())) || CAPISCO_MARKERS.contains(lower(t.name())))))
                .toList();
        List<SchemaSnapshot.ForeignKey> keys = snapshot.foreignKeys().stream()
                .filter(k -> kept.contains(k.source()) && kept.contains(k.target())).toList();
        return new SchemaSnapshot(snapshot.declaresKeys(), kept, keys);
    }

    private static String lower(String name) {
        return name.toLowerCase(Locale.ROOT);
    }
}
