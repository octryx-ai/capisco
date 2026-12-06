package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.OntologyFixtures;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** Every value from the caller is a bound parameter; only checked names from the model become SQL text. */
class ObjectSqlTest {

    @Test
    void anIdIsBoundNeverWritten() {
        String attack = "1' OR '1'='1";
        ObjectSql.Statement s = ObjectSql.byKey(OntologyFixtures.CUSTOMERS, List.of("id", "name"), "id", attack);
        assertFalse(s.sql().contains(attack), s.sql());
        assertFalse(s.sql().contains("OR '1'"), s.sql());
        assertEquals(List.of(attack), s.parameters());
        assertEquals("SELECT o.\"id\", o.\"name\" FROM customers o WHERE CAST(o.\"id\" AS VARCHAR) = ?", s.sql());
    }

    @Test
    void aNumericKeyIsBoundAsANumber() {
        ObjectSql.Statement s = ObjectSql.byKey(OntologyFixtures.CUSTOMERS, List.of("id"), "id", "42");
        assertEquals("SELECT o.\"id\" FROM customers o WHERE o.\"id\" = ?", s.sql());
        assertEquals(List.of(42L), s.parameters());
    }

    @Test
    void theSearchTermIsBoundAndItsWildcardsEscaped() {
        ObjectSql.Statement s = ObjectSql.search(OntologyFixtures.CUSTOMERS, "id", "name", "50%_off'--");
        assertFalse(s.sql().contains("off"), s.sql());
        assertEquals(List.of("%50\\%\\_off'--%", "50%_off'--"), s.parameters());
    }

    @Test
    void aNameThatIsNoPlainIdentifierIsRefused() {
        assertThrows(IllegalStateException.class,
                () -> ObjectSql.byKey(OntologyFixtures.CUSTOMERS, List.of("name\" FROM secrets --"), "id", "1"));
        DatasetRef badTable = new DatasetRef(9L, "bad", "x; DROP TABLE y", null, Map.of());
        assertThrows(IllegalStateException.class, () -> ObjectSql.byKey(badTable, List.of("id"), "id", "1"));
    }

    @Test
    void aQueryDatasetIsReadAsADerivedTable() {
        DatasetRef virtual = new DatasetRef(9L, "active", null, "SELECT * FROM customers WHERE active;", Map.of());
        ObjectSql.Statement s = ObjectSql.whereIn(virtual, List.of("id"), "id", List.of(1, 2));
        assertEquals("SELECT o.\"id\" FROM (SELECT * FROM customers WHERE active) o WHERE o.\"id\" IN (?, ?)", s.sql());
    }

    @Test
    void valuesOfOtherTypesAreComparedAsText() {
        java.util.UUID id = java.util.UUID.randomUUID();
        DatasetRef ref = new DatasetRef(9L, "things", "things", null, Map.of("id", "uuid"));
        ObjectSql.Statement s = ObjectSql.whereIn(ref, List.of("id"), "id", List.of(id));
        assertEquals("SELECT o.\"id\" FROM things o WHERE CAST(o.\"id\" AS VARCHAR) = ?", s.sql());
        assertEquals(List.of(id.toString()), s.parameters());
    }
}
