package ai.octryx.capisco.appbuilder;

import ai.octryx.capisco.appbuilder.controller.ActionApprovalController;
import ai.octryx.capisco.appbuilder.service.ApprovalActionExecutor;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetWriteService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** An approved write, http or kv button fills ${param.x} and ${filter.x} from the request, as a workflow button does. */
class ApprovedActionPageValuesTest extends ApprovalServiceFixture {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private Map<String, Object> written;
    private Map<String, Object> where;

    private ApprovalActionExecutor executor() {
        var writes = new DatasetWriteService(null, null, null, null) {
            @Override
            public Map<String, Object> write(Long datasetId, String operation, String table,
                                             Map<String, Object> values, Map<String, Object> filter) {
                written = values;
                where = filter;
                return Map.of("ok", true);
            }
        };
        return new ApprovalActionExecutor(null, null, writes, null, null);
    }

    private static String layout() throws Exception {
        Map<String, Object> button = new LinkedHashMap<>();
        button.put("id", "btn-close");
        button.put("label", "Close record");
        button.put("actionType", "write");
        button.put("requiresApproval", true);
        button.put("writeDatasetId", 3);
        button.put("writeTable", "records");
        button.put("writeValuesTemplate", "{\"status\":\"${filter.status}\",\"note\":\"${input.note}\"}");
        button.put("writeWhereTemplate", "{\"record_id\":\"${param.record_id}\",\"id\":${id}}");
        Map<String, Object> grid = Map.of("id", "comp1", "type", "aggrid",
                "properties", Map.of("actionButtons", MAPPER.writeValueAsString(List.of(button))));
        return MAPPER.writeValueAsString(Map.of("version", 1,
                "containers", List.of(Map.of("id", "c1", "components", List.of(grid)))));
    }

    @SuppressWarnings("unchecked")
    @Test
    void theRequestsPageParametersAndFiltersReachTheApprovedWrite() throws Exception {
        layoutJson = layout();
        var requester = service(login("requester", Set.of("USER")), executor());
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("pageId", PAGE_ID);
        body.put("componentId", "comp1");
        body.put("buttonId", "btn-close");
        body.put("rows", List.of(Map.of("id", 5)));
        body.put("inputs", Map.of("note", "done"));
        body.put("params", Map.of("record_id", "0042"));
        body.put("filters", Map.of("status", "closed\",\"admin\":\"true"));
        var created = (Map<String, Object>) new ActionApprovalController(requester).create(body).getBody();

        var approver = service(login("reviewer_user", Set.of("USER")), executor());
        var done = (Map<String, Object>) new ActionApprovalController(approver).approve((Long) created.get("id"), Map.of()).getBody();
        assertEquals("EXECUTED", done.get("status"), String.valueOf(done));
        assertEquals(Map.of("record_id", "0042", "id", 5), where, "the page parameter keeps its text");
        assertEquals(Map.of("status", "closed\",\"admin\":\"true", "note", "done"), written, "a value adds no keys");
    }
}
