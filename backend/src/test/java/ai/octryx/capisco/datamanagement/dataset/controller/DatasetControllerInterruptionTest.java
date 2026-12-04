package ai.octryx.capisco.datamanagement.dataset.controller;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.service.*;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import java.sql.SQLException;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
class DatasetControllerInterruptionTest {
 static class FailingQueryService extends DatasetQueryService {
  RuntimeException failure;
  FailingQueryService() { super(null,null,null,null,null,null,null,null,null,null); }
  @Override public QueryResultDTO executeQuery(Long id, QueryRequestDTO request) { throw failure; }
 }
 /** Who asks: an ADMIN, or a user who may (not) edit the page the statement is for. */
 static class Access extends ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService {
  final boolean admin, editor;
  Access(boolean admin, boolean editor) { super(null,null,null,null); this.admin=admin; this.editor=editor; }
  @Override public boolean isAdmin() { return admin; }
  @Override public boolean can(Long pageId, ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission p) { return editor && pageId != null; }
 }
 @Test void freeSqlIsForBuildersOnly() {
  // a normal user reads through the statements registered in a page, never with his own SQL
  var service=new FailingQueryService();
        service.failure = new RuntimeException("Query execution failed: reached the database");
  var request=new QueryRequestDTO();
        request.setQuery("SELECT * FROM (SELECT *, 24 AS tenant_id FROM demo.tickets) AS x");
  assertThrows(AccessDeniedException.class,()->new DatasetController(null,service,new Access(false,false)).executeQuery(2L,request));
  request.setPageId(7L);
  assertThrows(AccessDeniedException.class,()->new DatasetController(null,service,new Access(false,false)).executeQuery(2L,request));
  // EDIT on any page is no licence for own SQL: the statement above fakes the tenant column (audit finding 4)
  assertThrows(AccessDeniedException.class,()->new DatasetController(null,service,new Access(false,true)).executeQuery(2L,request));
  // only an administrator reaches the database with free SQL
  assertEquals(500,new DatasetController(null,service,new Access(true,false)).executeQuery(2L,request).getStatusCode().value());
 }
 @Test void timeoutAndCancellationHaveStructuredReadableResponses() {
  for(long elapsed:new long[]{30020,120}) {
   var service=new FailingQueryService();var controller=new DatasetController(null,service,new Access(true,false));var request=new QueryRequestDTO();
   var cause=new SQLException("private PreparedStatementCallback","57014");
   var d=QueryInterruptionException.diagnose(cause,30000,elapsed).orElseThrow();
   service.failure=new QueryInterruptionException(d,cause);
   var response=controller.executeQuery(2L,request);assertEquals(elapsed>=30000?408:409,response.getStatusCode().value());
            var body = (Map<?, ?>) response.getBody();
            assertEquals(d.code().name(), body.get("code"));
            assertEquals("57014", body.get("sqlState"));
            assertEquals(30000L, body.get("timeoutMs"));
            assertFalse(body.toString().contains("PreparedStatement"));
            assertFalse(body.containsKey("databaseMessage"));
            assertNotNull(body.get("errorKey"));
  }
 }
 @Test void existingSyntaxPermissionAndServerPathsRemainIntact() {
  var service=new FailingQueryService();var controller=new DatasetController(null,service,new Access(true,false));var request=new QueryRequestDTO();
        service.failure =
                new RuntimeException(
                        "wrapped", new SQLException("relation synthetic does not exist", "42P01"));
  assertEquals(422,controller.executeQuery(2L,request).getStatusCode().value());
        service.failure = new AccessDeniedException("private");
        assertThrows(AccessDeniedException.class,()->controller.executeQuery(2L,request));
        service.failure =
                new RuntimeException(
                        "Query execution failed: connection failure",
                        new SQLException("connection", "08001"));
        var response = controller.executeQuery(2L, request);
        assertEquals(500, response.getStatusCode().value());
        assertEquals("Query execution failed: connection failure", response.getBody());
 }
}
