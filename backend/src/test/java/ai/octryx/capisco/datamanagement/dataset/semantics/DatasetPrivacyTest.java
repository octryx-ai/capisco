package ai.octryx.capisco.datamanagement.dataset.semantics;

import ai.octryx.capisco.appbuilder.chart.ChartFixture;
import ai.octryx.capisco.privacy.MaskType;
import ai.octryx.capisco.privacy.SqlLineage;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Dataset fields against the privacy decisions of the data management - the one place they are kept (seeded for DEMO
 * from pii_demo.json). Nothing is copied onto the dataset; an undecided personal-looking field is only counted.
 */
class DatasetPrivacyTest {

    @Test
    @DisplayName("Decided personal, decided not personal, undecided with proposal, undecided plain")
    void decisions() {
        DatasetSemantics s = ChartFixture.semantics(ChartFixture.POSTGRES);
        assertEquals("FULL", s.field("customer_hash").decision());
        assertEquals("privacy", s.field("customer_hash").personalSource());
        assertEquals("NONE", s.field("store").decision());
        assertFalse(s.field("store").personal(), "decided not personal - even if a name looked personal");
        DatasetSemantics.Field phone = s.field("customer_mobile_phone");
        assertNull(phone.decision());
        assertEquals("PHONE", phone.suggestion());
        assertTrue(phone.personal());
        assertEquals("suggested", phone.personalSource());
        assertNull(s.field("status").decision());
        assertFalse(s.field("status").personal(), "undecided, but nothing personal about the name");
    }

    @Test
    @DisplayName("A decision 'not personal' on the undecided field makes it a dimension; a decision on another table does not count")
    void decisionUnlocks() {
        List<SqlLineage.Classified> more = new java.util.ArrayList<>(ChartFixture.decisions());
        more.add(new SqlLineage.Classified("demo.tickets", "status", MaskType.FULL));
        more.add(new SqlLineage.Classified("demo.orders", "customer_mobile_phone", null));
        DatasetSemantics s = DatasetSemanticsService.build(ChartFixture.dataset(ChartFixture.POSTGRES), more);
        assertFalse(s.field("customer_mobile_phone").personal());
        assertEquals("NONE", s.field("customer_mobile_phone").decision());
        assertFalse(s.field("status").personal(), "the decision on demo.tickets.status is about another table");
    }

    @Test
    @DisplayName("The privacy review that discover answers with lists every field under its decision")
    void review() {
        Map<String, Object> r = DatasetSemanticsController.privacy(ChartFixture.semantics(ChartFixture.CLICKHOUSE));
        assertEquals(List.of(Map.of("name", "customer_hash", "maskType", "FULL"), Map.of("name", "email", "maskType", "EMAIL")),
                r.get("personal"));
        assertEquals(List.of("store"), r.get("notPersonal"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> undecided = (List<Map<String, Object>>) r.get("undecided");
        assertTrue(undecided.stream().anyMatch(u -> u.get("name").equals("customer_mobile_phone") && "PHONE".equals(u.get("suggestion"))));
        assertTrue(undecided.stream().anyMatch(u -> u.get("name").equals("status") && u.get("suggestion") == null));
    }
}
