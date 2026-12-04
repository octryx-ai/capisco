package ai.octryx.capisco.privacy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * "What they build from it": a direct reference inherits the source column's mask, a computed column
 * over a masked one is masked fully, nothing is masked without a decision.
 */
class SqlLineageTest {

    private static final List<SqlLineage.Classified> DECIDED = List.of(
            new SqlLineage.Classified("demo.observations", "customer_mobile_phone", MaskType.PHONE),
            new SqlLineage.Classified("demo.observations", "customer_email", MaskType.EMAIL),
            new SqlLineage.Classified("demo.observations", "customer_account", MaskType.ACCOUNT),
            new SqlLineage.Classified("demo.observations", "store_name", null), // explicitly not personal
            new SqlLineage.Classified("projects", "name", null));

    private static SqlLineage.Result of(String sql) {
        return SqlLineage.analyse(sql, DECIDED);
    }

    @Test
    @DisplayName("A direct reference inherits the type - with alias, qualifier, cast or DISTINCT")
    void directReferenceInherits() {
        var r = of("SELECT DISTINCT o.customer_mobile_phone::varchar(20), o.customer_email AS mail, "
                + "customer_account::text AS account, o.store_name FROM demo.observations o WHERE o.customer_email = 'x@y.z'");
        assertEquals(MaskType.PHONE, r.typeOf("customer_mobile_phone"));
        assertEquals(MaskType.EMAIL, r.typeOf("mail"));
        assertEquals(MaskType.ACCOUNT, r.typeOf("account"));
        assertNull(r.typeOf("store_name"));
        assertFalse(r.computed().contains("mail"));
    }

    @Test
    @DisplayName("A computed column over a masked one is masked fully; a count is not")
    void computedIsFull() {
        var r = of("SELECT lower(customer_email) AS e, substring(customer_account, 1, 6) AS acct_prefix, "
                + "CASE WHEN customer_mobile_phone LIKE '+1%' THEN 'US' ELSE 'other' END AS phone_country, "
                + "count(DISTINCT customer_email) AS mails, max(customer_email) AS last_mail, store_name "
                + "FROM demo.observations GROUP BY store_name");
        assertEquals(MaskType.FULL, r.typeOf("e"));
        assertEquals(MaskType.FULL, r.typeOf("acct_prefix"));
        assertEquals(MaskType.FULL, r.typeOf("phone_country"));
        assertEquals(MaskType.FULL, r.typeOf("last_mail"));
        assertNull(r.typeOf("mails"));
        assertTrue(r.computed().containsAll(List.of("e", "acct_prefix", "phone_country", "last_mail")));
        assertNull(r.typeOf("store_name"));
    }

    @Test
    @DisplayName("Names flow through CTEs and subqueries")
    void throughCtesAndSubqueries() {
        var r = of("WITH x AS (SELECT customer_account AS account, customer_email FROM demo.observations) "
                + "SELECT y.account, y.contact FROM (SELECT account, concat(customer_email, '') AS contact FROM x) y");
        assertEquals(MaskType.ACCOUNT, r.typeOf("account"));
        assertEquals(MaskType.FULL, r.typeOf("contact"));
    }

    @Test
    @DisplayName("SELECT *: result columns named like a masked column of the read table are masked")
    void star() {
        var r = of("SELECT * FROM demo.observations");
        assertEquals(MaskType.PHONE, r.typeOf("customer_mobile_phone"));
        assertEquals(MaskType.PHONE, r.typeOf("CUSTOMER_MOBILE_PHONE"));
        assertNull(r.typeOf("amount"));
    }

    @Test
    @DisplayName("Nothing is masked without a decision, and a table not read brings none")
    void onlyDecidedColumnsOfReadTables() {
        var r = of("SELECT email, phone FROM crm.contacts");
        assertNull(r.typeOf("email"));
        assertNull(r.typeOf("phone"));
        assertFalse(r.masksAnything());
        // the decision belongs to demo.observations - another table's customer_email is not masked
        assertNull(of("SELECT customer_email FROM other.table_x").typeOf("customer_email"));
        // a table named without schema matches the classified schema-qualified one and vice versa
        assertEquals(MaskType.EMAIL, of("SELECT customer_email FROM observations").typeOf("customer_email"));
        assertEquals(MaskType.EMAIL, of("SELECT customer_email FROM hive.demo.observations").typeOf("customer_email"));
    }

    @Test
    @DisplayName("A qualified reference follows its table's decision")
    void qualifiedFollowsItsTable() {
        var r = SqlLineage.analyse("SELECT r.name, c.name AS holder FROM projects r JOIN crm.members c ON c.project = r.id",
                List.of(new SqlLineage.Classified("projects", "name", null),
                        new SqlLineage.Classified("crm.members", "name", MaskType.NAME)));
        assertEquals(MaskType.NAME, r.typeOf("holder"));
        // r.name: its table says "not personal" - but the result column "name" shares the masked name; the masked
        // side wins for the bare name (fail-closed)
        assertEquals(MaskType.NAME, r.typeOf("name"));
    }

    @Test
    @DisplayName("EXTRACT(... FROM col) is no table; the grid's pivot hull is traced")
    void functionsAndHull() {
        var r = of("SELECT EXTRACT(YEAR FROM created_at) AS y, customer_email FROM demo.observations");
        assertFalse(r.tables().contains("created_at"));
        assertEquals(MaskType.EMAIL, r.typeOf("customer_email"));
        var pivot = of("SELECT \"store_name\", MAX(\"customer_email\") AS \"m\", COUNT(*) AS \"__count\" FROM "
                + "(SELECT * FROM demo.observations) AS pivot_base GROUP BY \"store_name\"");
        assertEquals(MaskType.FULL, pivot.typeOf("m"));
        assertNull(pivot.typeOf("__count"));
    }

    @Test
    @DisplayName("An unnamed expression over a masked column masks every column it cannot account for")
    void unnamedFailsClosed() {
        var r = of("SELECT upper(customer_email), store_name FROM demo.observations");
        assertEquals(MaskType.FULL, r.typeOf("upper"));
        assertNull(r.typeOf("store_name"));
    }

    @Test
    @DisplayName("ARRAY JOIN carries what it reads: a key/value dossier over a masked column is masked")
    void arrayJoinCarries() {
        var r = of("SELECT * FROM (SELECT s.1 AS section_order, kv.1 AS field, "
                + "if(JSONType(kv.2) = 'String', JSONExtractString(kv.2), kv.2) AS value "
                + "FROM (SELECT arrayJoin([(1, 'Holder', JSONExtractRaw(customer_email, 'data'))]) AS s "
                + "FROM demo.observations FINAL WHERE 1) ARRAY JOIN JSONExtractKeysAndValuesRaw(s.3) AS kv "
                + "WHERE JSONType(kv.2) NOT IN ('Null')) AS t ORDER BY section_order, field");
        assertEquals(MaskType.FULL, r.typeOf("value"));
        assertEquals(MaskType.FULL, r.typeOf("field"));
        assertTrue(r.computed().contains("value"));
        var plain = of("SELECT m FROM demo.observations ARRAY JOIN [store_name] AS m");
        assertNull(plain.typeOf("m"), "an ARRAY JOIN over nothing personal masks nothing");
    }

    @Test
    @DisplayName("The page check sees the columns behind a top-level SELECT *")
    void starOutputsForTheCheck() {
        var r = of("SELECT * FROM (SELECT lower(customer_email) AS e, store_name FROM demo.observations) AS t");
        assertTrue(r.outputs().stream().anyMatch(o -> "e".equals(o.name()) && o.computed()));
        assertTrue(r.outputs().stream().anyMatch(o -> "store_name".equals(o.name())));
    }
}
