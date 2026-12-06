package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.workflow.service.WorkflowRunScope;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccessDenied;
import ai.octryx.capisco.workflow.service.WorkflowService;
import ai.octryx.capisco.workflow.service.WorkflowStartDeniedException;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static ai.octryx.capisco.workflow.controller.InternalWorkflowRequests.errorResponse;
import static ai.octryx.capisco.workflow.controller.InternalWorkflowRequests.executionContext;
import static ai.octryx.capisco.workflow.controller.InternalWorkflowRequests.newExecutionId;
import static ai.octryx.capisco.workflow.controller.InternalWorkflowRequests.successResponse;

/**
 * Runtime execution path of App Builder buttons, forms and events; open to every signed-in user.
 */
@RestController
@RequestMapping("/internal/workflow")
public class InternalWorkflowController {

    private static final Logger logger = LoggerFactory.getLogger(InternalWorkflowController.class);

    @Autowired
    private WorkflowService workflowService;

    /** Workspace rules for runs; absent only in tests that build the controller by hand. */
    @Autowired(required = false)
    private WorkflowRunScope runScope;

    @PreAuthorize("isAuthenticated()")
    @PostMapping("/execute/{workflowName}")
    public ResponseEntity<Object> executeInternalWorkflow(
            @PathVariable String workflowName,
            @RequestBody Map<String, Object> inputData,
            HttpServletRequest request) {
        long startTime = System.currentTimeMillis();
        String executionId = newExecutionId();
        try {
            logger.info("Internal workflow execution started: {} [{}]", workflowName, executionId);
            Map<String, Object> context = executionContext(inputData, executionId, request);
            Map<String, Object> result = run(workflowName, context, request);

            long executionTime = System.currentTimeMillis() - startTime;
            logger.info("Internal workflow execution completed: {} [{}] in {}ms",
                    workflowName, executionId, executionTime);
            return ResponseEntity.ok(successResponse(result, executionId, workflowName, executionTime));
        } catch (WorkflowStartDeniedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(e.body());
        } catch (WorkspaceAccessDenied e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(errorResponse(e.getMessage(), "WORKSPACE_DENIED", executionId));
        } catch (Exception e) {
            logger.error("Internal workflow execution failed: {} [{}] after {}ms - {}",
                    workflowName, executionId, System.currentTimeMillis() - startTime, e.getMessage(), e);
            return executionFailed(executionId);
        }
    }

    /** The signed-in caller is the identity; the user context in the body cannot override it. */
    @PreAuthorize("isAuthenticated()")
    @PostMapping("/execute/{workflowName}/with-user")
    public ResponseEntity<Object> executeWorkflowWithUser(
            @PathVariable String workflowName,
            @RequestBody WorkflowExecutionRequest requestData,
            HttpServletRequest request) {
        long startTime = System.currentTimeMillis();
        String executionId = newExecutionId();
        try {
            logger.info("Internal workflow execution with user context started: {} [{}] for user: {}",
                    workflowName, executionId, requestData.getUsername());
            if (requestData.getUsername() == null || requestData.getUserRoles() == null) {
                return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                        .body(errorResponse("User context required (username and roles)",
                                "INVALID_USER_CONTEXT", executionId));
            }

            Map<String, Object> context = executionContext(requestData.getInputData(), executionId, request);
            var caller = SecurityContextHolder.getContext().getAuthentication();
            context.put("username", caller.getName());
            context.put("userRoles", caller.getAuthorities().stream()
                    .map(a -> a.getAuthority().replaceFirst("^ROLE_", ""))
                    .collect(Collectors.toList()));
            context.put("userId", requestData.getUserId());

            Map<String, Object> result = run(workflowName, context, request);

            long executionTime = System.currentTimeMillis() - startTime;
            logger.info("Internal workflow execution with user context completed: {} [{}] for user: {} in {}ms",
                    workflowName, executionId, requestData.getUsername(), executionTime);

            if (Boolean.FALSE.equals(result.get("authorized"))) {
                return unauthorized(result, executionId, workflowName, executionTime);
            }
            Map<String, Object> response = successResponse(result, executionId, workflowName, executionTime);
            response.put("executedBy", caller.getName());
            return ResponseEntity.ok(response);
        } catch (WorkflowStartDeniedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(e.body());
        } catch (WorkspaceAccessDenied e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(errorResponse(e.getMessage(), "WORKSPACE_DENIED", executionId));
        } catch (Exception e) {
            logger.error("Internal workflow execution with user context failed: {} [{}] for user: {} after {}ms - {}",
                    workflowName, executionId, requestData.getUsername(),
                    System.currentTimeMillis() - startTime, e.getMessage(), e);
            return executionFailed(executionId);
        }
    }

    /** Resolves the name inside the workspace of the page the run starts from, then runs the published version. */
    private Map<String, Object> run(String workflowName, Map<String, Object> context, HttpServletRequest request) {
        if (runScope == null) return workflowService.executeWorkflowByName(workflowName, context);
        Long pageId = WorkflowRunScope.pageOf(request.getHeader(WorkflowRunScope.PAGE_HEADER));
        return workflowService.executePublished(runScope.byName(workflowName, pageId).getId(), context);
    }

    private static ResponseEntity<Object> unauthorized(Map<String, Object> result, String executionId,
                                                       String workflowName, long executionTime) {
        Map<String, Object> body = new HashMap<>();
        body.put("success", false);
        body.put("error", result.getOrDefault("customMessage", "You are not authorized"));
        body.put("errorCode", result.getOrDefault("customCode", "UNAUTHORIZED"));
        body.put("executionId", executionId);
        body.put("workflowName", workflowName);
        body.put("executionTimeMs", executionTime);
        Integer httpStatus = (Integer) result.get("httpStatus");
        return ResponseEntity.status(httpStatus != null ? HttpStatus.valueOf(httpStatus) : HttpStatus.FORBIDDEN)
                .body(body);
    }

    private static ResponseEntity<Object> executionFailed(String executionId) {
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(errorResponse("Workflow execution failed; see the server log (execution " + executionId + ")",
                        "EXECUTION_ERROR", executionId));
    }

    /** Body of the with-user endpoint. */
    public static class WorkflowExecutionRequest {
        private Map<String, Object> inputData;
        private String username;
        private List<String> userRoles;
        private Long userId;

        public Map<String, Object> getInputData() {
            return inputData;
        }

        public void setInputData(Map<String, Object> inputData) {
            this.inputData = inputData;
        }

        public String getUsername() {
            return username;
        }

        public void setUsername(String username) {
            this.username = username;
        }

        public List<String> getUserRoles() {
            return userRoles;
        }

        public void setUserRoles(List<String> userRoles) {
            this.userRoles = userRoles;
        }

        public Long getUserId() {
            return userId;
        }

        public void setUserId(Long userId) {
            this.userId = userId;
        }
    }
}
