package ai.octryx.capisco.datamanagement.dataset.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** The grid's count budget arrives in ms; JDBC counts whole seconds. */
class CountTimeoutTest {

    @Test
    void roundsUpAndNeverExceedsTheServerLimit() {
        assertNull(DatasetQueryService.timeoutSeconds(null));
        assertNull(DatasetQueryService.timeoutSeconds(0));
        assertEquals(1, DatasetQueryService.timeoutSeconds(1));
        assertEquals(1, DatasetQueryService.timeoutSeconds(1000));
        assertEquals(2, DatasetQueryService.timeoutSeconds(1001));
        assertEquals(30, DatasetQueryService.timeoutSeconds(600_000), "a caller cannot raise the server's limit");
    }
}
