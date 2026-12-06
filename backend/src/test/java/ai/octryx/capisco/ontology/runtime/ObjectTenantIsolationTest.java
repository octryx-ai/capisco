package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.ontology.OntologyFixtures;
import ai.octryx.capisco.ontology.runtime.ObjectViewModel.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Search, object page and relations run on a real database through the same tenant filter a page query takes:
 * a user of tenant A finds, opens and follows only tenant A's objects, whatever id they send.
 */
class ObjectTenantIsolationTest {

    private final TenantRowsOnH2 db = new TenantRowsOnH2();
    private VisibleOntology ontology;

    @BeforeEach
    void data() {
        db.h2.execute("CREATE TABLE customers (id INT PRIMARY KEY, name VARCHAR(40), country CHAR(2), tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE orders (id INT PRIMARY KEY, customer_id INT, order_number VARCHAR(20), total DECIMAL(10,2), tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE order_events (order_id INT, event_type VARCHAR(20), occurred_at TIMESTAMP, tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE products (id INT PRIMARY KEY, title VARCHAR(40), tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE tags (id INT PRIMARY KEY, label VARCHAR(40), tenant_id VARCHAR(8))");
        db.h2.execute("CREATE TABLE product_tags (product_id INT, tag_id INT, tenant_id VARCHAR(8))");
        db.h2.update("INSERT INTO customers VALUES (1, 'Ada Lane', 'NL', 'A'), (2, 'Ada Byrne', 'IE', 'B')");
        db.h2.update("INSERT INTO orders VALUES (10, 1, 'SO-10', 99.50, 'A'), (20, 2, 'SO-20', 15.00, 'B'), (21, 1, 'SO-21', 5.00, 'B')");
        db.h2.update("INSERT INTO order_events VALUES (10, 'created', TIMESTAMP '2026-01-01 10:00:00', 'A'),"
                + " (10, 'shipped', TIMESTAMP '2026-01-02 10:00:00', 'A'), (10, 'tampered', TIMESTAMP '2026-01-03 10:00:00', 'B')");
        db.h2.update("INSERT INTO products VALUES (5, 'Lamp', 'A')");
        db.h2.update("INSERT INTO tags VALUES (7, 'Light', 'A'), (8, 'Foreign', 'B')");
        db.h2.update("INSERT INTO product_tags VALUES (5, 7, 'A'), (5, 8, 'B')");
        ontology = OntologyRuntime.filter("ops", OntologyFixtures.shop(),
                key -> Optional.ofNullable(OntologyFixtures.DATASETS.get(key)), id -> true);
        db.signInToTenant("A");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    private ObjectViews views() {
        return new ObjectViews(null, db.rows());
    }

    @Test
    void searchFindsOnlyTheUsersTenant() {
        List<SearchHit> hits = new ObjectSearch(null, db.rows()).search(ontology, "ada", null);
        assertEquals(List.of("1"), hits.stream().map(SearchHit::id).toList());
        assertTrue(db.executed.stream().allMatch(sql -> sql.contains("IN ('A')")), db.executed.toString());
    }

    @Test
    void anObjectOfAnotherTenantIsNotFoundEvenByItsKey() {
        assertThrows(ObjectNotFoundException.class, () -> views().view(ontology, "customer", "2"));
        assertThrows(ObjectNotFoundException.class, () -> views().view(ontology, "customer", "2 OR 1=1"));
        assertThrows(ObjectNotFoundException.class, () -> views().view(ontology, "customer", "1' OR '1'='1"));
    }

    @Test
    void theObjectPageShowsPropertiesRelationsAndTimelineOfTheTenantOnly() {
        ObjectView order = views().view(ontology, "order", "10");
        assertEquals("SO-10", order.title());
        assertEquals(List.of("order_number", "total"), order.properties().stream().map(PropertyValue::column).toList());
        RelatedObjects customer = order.relations().get(0);
        assertEquals("Customer", customer.name());
        assertEquals(List.of("1:Ada Lane"), customer.items().stream().map(i -> i.id() + ":" + i.title()).toList());
        assertEquals(List.of("shipped", "created"), order.timeline().stream().map(e -> String.valueOf(e.title())).toList());

        ObjectView ada = views().view(ontology, "customer", "1");
        RelatedObjects orders = ada.relations().get(0);
        assertEquals("backward", orders.direction());
        assertEquals(List.of("10"), orders.items().stream().map(ObjectRef::id).toList(), "order 21 belongs to tenant B");
    }

    @Test
    void aManyToManyRelationFollowsTheLinkDatasetWithinTheTenant() {
        ObjectView lamp = views().view(ontology, "product", "5");
        RelatedObjects tags = lamp.relations().get(0);
        assertEquals(List.of("7:Light"), tags.items().stream().map(i -> i.id() + ":" + i.title()).toList());
        assertEquals(1, tags.total());
    }

    @Test
    void anAdministratorSeesEveryTenant() {
        db.signInAsAdministrator();
        assertEquals(2, new ObjectSearch(null, db.rows()).search(ontology, "ada", null).size());
    }

    @Test
    void theProductionReaderHandsStatementAndValuesSeparatelyToTheDatasetQueryService() {
        List<QueryRequestDTO> sent = new ArrayList<>();
        DatasetQueryService service = new DatasetQueryService(null, null, null, null, null, null, null, null, null, null) {
            @Override
            public QueryResultDTO executeQuery(Long datasetId, QueryRequestDTO request) {
                sent.add(request);
                return new QueryResultDTO(List.of(), List.of(), 0, 0, "", false);
            }
        };
        new DatasetObjectRows(service).read(1L, ObjectSql.byKey(OntologyFixtures.CUSTOMERS, List.of("id"), "id", "x'--"), 1);
        assertEquals(List.of("x'--"), sent.get(0).getParams());
        assertFalse(sent.get(0).getQuery().contains("x'--"));
        assertEquals(1, sent.get(0).getLimit());
    }
}
