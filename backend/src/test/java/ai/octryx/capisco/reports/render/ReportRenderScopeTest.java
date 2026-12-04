package ai.octryx.capisco.reports.render;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** What a render session may call: its own page and read-only look and texts, nothing else. */
class ReportRenderScopeTest {

    @Test
    void readOnlyLookAndLabelsAreAllowed() {
        assertTrue(ReportRenderScope.allows("GET", "/api/appbuilder/theme/active", null, 7));
        assertTrue(ReportRenderScope.allows("GET", "/api/appbuilder/mapping-lists/batch", null, 7));
        assertFalse(ReportRenderScope.allows("POST", "/api/appbuilder/mapping-lists/batch", null, 7));
        assertFalse(ReportRenderScope.allows("GET", "/api/appbuilder/theme", null, 7));
    }

    @Test
    void onlyTheOwnPublishedPage() {
        assertTrue(ReportRenderScope.allows("GET", "/api/appbuilder/v2/pages/7/layout", "true", 7));
        assertFalse(ReportRenderScope.allows("GET", "/api/appbuilder/v2/pages/7/layout", null, 7));
        assertFalse(ReportRenderScope.allows("GET", "/api/appbuilder/v2/pages/8/layout", "true", 7));
        assertTrue(ReportRenderScope.allows("POST", "/api/appbuilder/v2/pages/7/chart", null, 7));
        assertFalse(ReportRenderScope.allows("POST", "/api/appbuilder/v2/pages/8/run", null, 7));
        assertFalse(ReportRenderScope.allows("GET", "/api/users", null, 7));
        assertFalse(ReportRenderScope.allows("GET", "/api/appbuilder/theme/active/../../users", null, 7));
    }
}
