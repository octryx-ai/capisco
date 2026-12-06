package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.*;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/** Two time events on one keyless table, by different objects, publish on the one dataset the first accept creates. */
class SharedTableTimeEventsTest {

    private static final Provenance DETECTED = new Provenance(List.of("no-key", "time-column", "foreign-key"), 0.9,
            null, null, null);

    private OntologyTestDb test;
    private OntologyVersionService versions;
    private final List<List<String>> created = new ArrayList<>();

    @BeforeEach
    void setUp() {
        test = new OntologyTestDb();
        long alpha = test.db.workspace("alpha");
        Map<String, DatasetRef> own = new HashMap<>();
        test.datasetsByWorkspace.put(alpha, own);
        OntologyDatasets datasets = new OntologyDatasets(null, null, null, test.db.ownership) {
            @Override
            public Optional<DatasetRef> find(String key, Long workspace) {
                return test.datasets.find(key, workspace);
            }

            @Override
            public String ensure(String dataSource, String table, List<ObjectProperty> columns, Long workspace) {
                Map<String, String> types = new HashMap<>();
                columns.forEach(c -> types.put(c.column().toLowerCase(Locale.ROOT), "varchar"));
                own.put(table, new DatasetRef(100L + own.size(), table, table, null, types));
                created.add(columns.stream().map(ObjectProperty::column).toList());
                return table;
            }
        };
        versions = new OntologyVersionService(test.versions.repository(), test.owners, datasets,
                new OntologyReferences(test.db.references, test.db.ownership), test.db.audit);
        OwnershipTestDb.signIn("root", "ADMIN");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("Accepting both events creates one dataset with the columns of both, and the draft publishes")
    void bothEventsShareTheCreatedDataset() {
        OntologyModel shop = OntologyFixtures.shop();
        List<TimeEvent> events = new ArrayList<>(shop.timeEvents());
        events.add(event("shipments", "order", "order_id"));
        events.add(event("shipments_2", "customer", "customer_id"));
        versions.saveDraft(test.scope("alpha"), new OntologyModel(shop.objectTypes(), shop.relations(), events));

        versions.decide(test.scope("alpha"), "timeEvent", List.of("shipments"), SuggestionStatus.ACCEPTED);
        versions.decide(test.scope("alpha"), "timeEvent", List.of("shipments_2"), SuggestionStatus.ACCEPTED);

        assertEquals(List.of(List.of("shipped_at", "order_id", "customer_id")), created);
        assertEquals(1, versions.publish(test.scope("alpha")).getVersionNumber());
    }

    private static TimeEvent event(String key, String type, String column) {
        return new TimeEvent(key, "Shipments", "shipments", "shop", "shipments", "shipped_at", type, column, "id", null,
                SuggestionStatus.SUGGESTED, DETECTED);
    }
}
