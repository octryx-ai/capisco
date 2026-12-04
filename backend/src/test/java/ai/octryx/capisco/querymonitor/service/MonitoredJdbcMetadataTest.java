package ai.octryx.capisco.querymonitor.service;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class MonitoredJdbcMetadataTest {
    JdbcMetadataFixture fixture;
    @BeforeEach void prepare() {
        fixture = new JdbcMetadataFixture("jdbc:h2:mem:metadata_" + UUID.randomUUID(), "sa", "");
    }
    @AfterEach void clearOrigin() {QueryMonitorService.clearOrigin();}

    @Test void emptyResultRetainsLabelsNullFieldsAndOrderFromOneStatement() {
        var result =
                fixture.monitored.queryWithMetadata(
                        fixture.template(),
                        65L,
                        "owned",
                        "SELECT 1 AS \"CaseRef\", NULL AS \"Nullable\", 1.25 AS \"Amount\" WHERE"
                            + " FALSE");
        assertEquals(List.of("CaseRef", "Nullable", "Amount"), result.columns());
        assertTrue(result.rows().isEmpty());
        assertEquals(1, fixture.executions.get());assertEquals(1, fixture.preparedSql.size());assertEquals(1, fixture.metadataReads.get());
        assertEquals(1, fixture.logs.size());
        assertEquals(0, fixture.logs.getFirst().getRowCount());
        assertEquals("SUCCESS", fixture.logs.getFirst().getStatus());
        assertTrue(fixture.monitor.running().isEmpty());
    }

    @Test void populatedResultRetainsExistingColumnMapValuesAndCaseInsensitiveLookup() {
        String sql =
                "SELECT 1 AS \"CaseRef\", CAST(NULL AS VARCHAR) AS \"Nullable\", 1.25 AS"
                    + " \"Amount\"";
        var legacy = fixture.monitored.query(fixture.template(), 65L, "owned", sql);
        var result = fixture.monitored.queryWithMetadata(fixture.template(), 65L, "owned", sql);
        assertEquals(legacy, result.rows());assertEquals(new ArrayList<>(legacy.getFirst().keySet()), result.columns());
        assertEquals(1, result.rows().getFirst().get("caseref"));
        assertNull(result.rows().getFirst().get("NULLABLE"));
        assertEquals(new BigDecimal("1.25"), result.rows().getFirst().get("Amount"));
        assertEquals(2, fixture.executions.get());
    }

    @Test void duplicateLabelsMatchTheLegacyCaseInsensitiveFirstLabelContractForRowsAndEmptyResults() {
        String sql =
                "SELECT 1 AS \"Foo\", 2 AS \"FOO\", NULL AS \"NullFirst\", 3 AS \"NULLFIRST\", 4 AS"
                    + " \"Tail\"";
        var legacy = fixture.monitored.query(fixture.template(), 65L, "owned", sql);
        var result = fixture.monitored.queryWithMetadata(fixture.template(), 65L, "owned", sql);
        var empty =
                fixture.monitored.queryWithMetadata(
                        fixture.template(), 65L, "owned", sql + " WHERE FALSE");
        assertEquals(List.of("Foo", "NullFirst", "Tail"), result.columns());
        assertEquals(result.columns(), empty.columns());
        assertEquals(new ArrayList<>(legacy.getFirst().keySet()), empty.columns());assertEquals(legacy, result.rows());
        assertEquals(1, result.rows().getFirst().get("FOO"));
        assertEquals(3, result.rows().getFirst().get("nullfirst"));
        assertEquals(3, fixture.executions.get());
    }

    @Test void legacyListOnlyPathDoesNotInspectMetadataForAnEmptyResultOrIssueAnotherQuery() {
        assertTrue(
                fixture.monitored
                        .query(
                                fixture.template(),
                                65L,
                                "owned",
                                "SELECT 1 AS \"Alias\" WHERE FALSE")
                        .isEmpty());
        assertEquals(0, fixture.metadataReads.get());assertEquals(1, fixture.executions.get());assertEquals(1, fixture.preparedSql.size());
        assertEquals(1, fixture.statementsNoted.get());assertEquals(1, fixture.logs.size());assertEquals(0, fixture.logs.getFirst().getRowCount());
    }

    @Test void parametersLimitsAndMonitorOriginUseTheSameStatement() {
        var template = fixture.template();template.setMaxRows(2);template.setFetchSize(7);template.setQueryTimeout(4);
        QueryMonitorService.setOrigin("PAGE_CHECK", "owned metadata test");
        var result =
                fixture.monitored.queryWithMetadata(
                        template,
                        65L,
                        "owned",
                        "SELECT X AS \"Alias\" FROM SYSTEM_RANGE(1, 4) WHERE X > ?",
                        0);
        assertEquals(2, result.rows().size());assertEquals(1, fixture.preparedSql.size());assertEquals(1, fixture.executions.get());
        var log = fixture.logs.getFirst();assertEquals(2, log.getRowCount());
        assertEquals("PAGE_CHECK", log.getOrigin());
        assertEquals(List.of(0), log.getParams());
        assertEquals("SUCCESS", log.getStatus());
        assertTrue(fixture.monitor.running().isEmpty());
    }

    @Test void failureIsRecordedAndTheRunningStatementIsAlwaysRemoved() {
        assertThrows(
                RuntimeException.class,
                () ->
                        fixture.monitored.queryWithMetadata(
                                fixture.template(),
                                65L,
                                "owned",
                                "SELECT * FROM owned_missing_fixture"));
        assertEquals(1, fixture.logs.size());
        assertEquals("ERROR", fixture.logs.getFirst().getStatus());
        assertTrue(fixture.monitor.running().isEmpty());assertEquals(1, fixture.preparedSql.size());
    }
}
