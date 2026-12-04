package ai.octryx.capisco.assistant;

import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.workbench.WorkbenchService;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.security.access.AccessDeniedException;

import java.util.Map;
import java.util.Set;

/** The ADMIN-only SQL tools: a validated SELECT suggestion and source metadata; nothing is executed. */
final class AssistantSqlTools {

    private final AssistantIdentity identity;
    private final DatasetQueryService queries;
    private final DataSourceRepository dataSources;
    private final WorkbenchService workbench;

    AssistantSqlTools(AssistantIdentity identity, DatasetQueryService queries, DataSourceRepository dataSources,
                      WorkbenchService workbench) {
        this.identity = identity;
        this.queries = queries;
        this.dataSources = dataSources;
        this.workbench = workbench;
    }

    Object suggest(JsonNode a, AssistantTools.Execution e) {
        if (!identity.admin()) throw new AccessDeniedException("assistant.adminRequired");
        String sql = AssistantJson.bounded(a.path("sql").asText(), 12000);
        if (queries.validateQuery(sql) != DatasetQueryService.StatementKind.READ)
            throw new IllegalArgumentException("assistant.selectOnly");
        var ds =
                dataSources
                        .findById(a.path("dataSourceId").asLong())
                        .orElseThrow(() -> new IllegalArgumentException("assistant.sourceMissing"));
        if (!Set.of("POSTGRESQL", "MYSQL", "TRINO", "CLICKHOUSE", "ORACLE", "MSSQL", "JDBC")
                        .contains(String.valueOf(ds.getSourceType()).toUpperCase())
                && (ds.getDriverClass() == null || ds.getDriverClass().isBlank()))
            throw new IllegalArgumentException("assistant.sqlSourceRequired");
        var proposal =
                Map.<String, Object>of(
                        "dataSourceId",
                        ds.getId(),
                        "source",
                        ds.getName(),
                        "sql",
                        sql,
                        "executed",
                        false);
        e.sqlSuggestions().add(proposal);
        return proposal;
    }

    Object metadata(JsonNode a) {
        if (!identity.admin()) throw new AccessDeniedException("assistant.adminRequired");
        if (!a.has("dataSourceId"))
            return Map.of(
                    "sources",
                    dataSources.findAll().stream()
                            .filter(
                                    d ->
                                            d.getDriverClass() != null
                                                    && !d.getDriverClass().isBlank())
                            .limit(50)
                            .map(
                                    d ->
                                            Map.of(
                                                    "id",
                                                    d.getId(),
                                                    "name",
                                                    d.getName(),
                                                    "dialect",
                                                    d.getDriverClass()))
                            .toList());
        long id = a.path("dataSourceId").asLong();
        var ds =
                dataSources
                        .findById(id)
                        .orElseThrow(() -> new IllegalArgumentException("assistant.sourceMissing"));
        var tables = workbench.tables(id, ds.getSchema()).stream().limit(50).toList();
        String table = a.path("table").asText("");
        if (table.isBlank())
            return Map.of(
                    "source", ds.getName(), "tables", tables, "truncated", tables.size() == 50);
        if (tables.stream().noneMatch(t -> table.equals(String.valueOf(t.get("name")))))
            throw new IllegalArgumentException("assistant.invalidReference");
        var columns = workbench.columns(id, ds.getSchema(), table).stream().limit(80).toList();
        return Map.of(
                "source",
                ds.getName(),
                "table",
                table,
                "columns",
                columns,
                "truncated",
                columns.size() == 80);
    }
}
