package ai.octryx.capisco.datamanagement.dataset.service;

import org.junit.jupiter.api.Test;
import java.sql.DriverManager;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

/** Real local SQL execution: no model, external database or business action. */
class RlsConjunctionTest {
    private final SQLQueryModifier modifier=new SQLQueryModifier();
    long count(String query) throws Exception {
        try(var connection=DriverManager.getConnection("jdbc:h2:mem:"+UUID.randomUUID());var statement=connection.createStatement()){
            statement.execute("CREATE TABLE tickets(tenantid INT,source VARCHAR(10))");
            statement.execute("INSERT INTO tickets VALUES(1001,'DEMO'),(60,'OTHER')");
            try(var rows=statement.executeQuery("SELECT count(*) FROM ("+query+")")){
                assertTrue(rows.next());return rows.getLong(1);
            }
        }
    }
    @Test void anOrInsideOneGroupCannotBypassAnotherGroupInEitherOrder() throws Exception {
        var groups=List.of("c.tenantid=60","c.source='DEMO' OR c.source='OTHER'");
        String point="SELECT * FROM tickets c WHERE c.tenantid=1001";
        assertEquals(0,count(modifier.injectRlsClauses(point,groups)));
        assertEquals(0,count(modifier.injectRlsClauses(point,List.of(groups.get(1),groups.get(0)))));
        assertEquals(1,count(modifier.injectRlsClauses(point,List.of("c.tenantid=1001",groups.get(1)))));
    }
    @Test void actorAndRecipientRestrictionsRemainSeparateConjunctions() throws Exception {
        String point="SELECT * FROM tickets c WHERE c.tenantid=1001";
        String recipient=modifier.injectRlsClauses(point,List.of("c.source='DEMO' OR c.source='OTHER'","c.tenantid=1001"));
        assertEquals(1,count(modifier.injectRlsClauses(recipient,List.of("c.tenantid=1001"))));
        assertEquals(0,count(modifier.injectRlsClauses(recipient,List.of("c.tenantid=60"))));
        assertEquals(0,count(modifier.injectRlsClauses(point,List.of("c.source='OTHER'","c.tenantid=1001"))));
    }
}
