package ai.octryx.capisco.design;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import ai.octryx.capisco.audit.service.AuditTrailService;
import org.springframework.security.access.prepost.PreAuthorize;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class InstanceDesignTest {
    @Test void invalidOrUnknownColoursNeverTouchStorage() throws Exception {
        var jdbc = new JdbcTemplate();
        var controller =
                new InstanceDesignController(
                        jdbc,
                        new AuditTrailService(null, null) {
                            @Override
                            public void record(String a, String b, String c, String d) {}
                        });
        for (var tokens :
                java.util.List.of(
                        Map.<String, Object>of("headerBackground", "url(https://external)"),
                        Map.<String, Object>of("headerColor", "#123"),
                        Map.<String, Object>of("headerText", Map.of("nested", "#fff"))))
            assertEquals(
                    400,
                    controller
                            .save(new InstanceDesignController.DesignPayload(tokens, 0L))
                            .getStatusCode()
                            .value());
        assertEquals(400,controller.save(new InstanceDesignController.DesignPayload(Map.of(),null)).getStatusCode().value());
        // A light key can never be cleared, and a dark twin still has to be a hex colour when set.
        var clearLight=new java.util.HashMap<String,Object>();
        clearLight.put("headerBackground", null);
        assertEquals(400,controller.save(new InstanceDesignController.DesignPayload(clearLight,0L)).getStatusCode().value());
        assertEquals(
                400,
                controller
                        .save(new InstanceDesignController.DesignPayload(Map.of("accent", ""), 0L))
                        .getStatusCode()
                        .value());
        assertEquals(
                400,
                controller
                        .save(
                                new InstanceDesignController.DesignPayload(
                                        Map.of("accentDark", "blue"), 0L))
                        .getStatusCode()
                        .value());
        assertEquals(
                400,
                controller
                        .save(
                                new InstanceDesignController.DesignPayload(
                                        Map.of("headerTextDarkDark", "#fff"), 0L))
                        .getStatusCode()
                        .value());
    }
    @Test void methodAccessIsAuthenticatedReadAndAdminWrite() throws Exception {
        assertEquals(
                "isAuthenticated()",
                InstanceDesignController.class.getAnnotation(PreAuthorize.class).value());
        assertEquals(
                "hasRole('ADMIN')",
                InstanceDesignController.class
                        .getMethod("save", InstanceDesignController.DesignPayload.class)
                        .getAnnotation(PreAuthorize.class)
                        .value());
    }
}
