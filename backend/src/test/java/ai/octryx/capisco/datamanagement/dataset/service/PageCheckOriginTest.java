package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.querymonitor.service.QueryMonitorService.Origin;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A check run ("check page") issues all queries of a page. */
class PageCheckOriginTest {

    @Test
    void aCheckRunKeepsItsLabel() {
        assertTrue(DatasetQueryService.keepOrigin(new Origin("PAGE_CHECK", "Page 44 / ta-grid · query")));
    }

    @Test
    void everyOtherKindIsOverwritten() {
        assertFalse(DatasetQueryService.keepOrigin(new Origin("WORKFLOW", "Workflow 8")));
        assertFalse(DatasetQueryService.keepOrigin(new Origin("MONITOR", "Replay")));
        assertFalse(DatasetQueryService.keepOrigin(Origin.UNKNOWN_ORIGIN));
    }

    @Test
    void withoutAnOriginItStaysWithTheDataset() {
        assertFalse(DatasetQueryService.keepOrigin(null));
    }
}
