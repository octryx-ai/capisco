package ai.octryx.capisco.assistant;

import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.privacy.PersonalDataMasking;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.security.access.AccessDeniedException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/**
 * The read_selection tool: one explicitly selected record, read through its authorized page table by its approved
 * keys. Only approved fields with bounded values come back, masked like the user would see them.
 */
final class AssistantRecordReader {

    private final AssistantDataPolicy policy;
    private final AssistantPageService pages;
    private final DatasetRepository datasets;
    private final DatasetQueryService queries;
    private final Supplier<AssistantDataAuthorization> authorization;
    private final Supplier<PersonalDataMasking> masking;

    AssistantRecordReader(AssistantDataPolicy policy, AssistantPageService pages, DatasetRepository datasets,
                          DatasetQueryService queries, Supplier<AssistantDataAuthorization> authorization,
                          Supplier<PersonalDataMasking> masking) {
        this.policy = policy;
        this.pages = pages;
        this.datasets = datasets;
        this.queries = queries;
        this.authorization = authorization;
        this.masking = masking;
    }

    Object read(JsonNode a, AssistantTools.Execution e, AssistantPageService.Page p) {
        int index = a.path("index").asInt(-1);
        if (index < 0 || index >= e.context().selections().size())
            throw new IllegalArgumentException("assistant.selectionRequired");
        var s = e.context().selections().get(index);
        var rule = policy.require(s.dataset(), e.model());
        String authorizationStamp = requireAuthorization().stamp(s.dataset());
        var ds = datasets.findFirstByNameOrderByIdAsc(s.dataset());
        if (ds == null
                || ds.getAllDataSources().size() != 1
                || !AssistantPageOutline.references(p.layout(), ds.getId(), ds.getName()))
            throw new AccessDeniedException("assistant.datasetBlocked");
        if (s.keys() == null || !s.keys().keySet().equals(new HashSet<>(rule.keyColumns())))
            throw new IllegalArgumentException("assistant.invalidReference");
        var params = new ArrayList<Object>();
        var conditions = new ArrayList<String>();
        for (String key : rule.keyColumns()) {
            Object value =
                    masking.get() == null ? s.keys().get(key) : masking.get().resolveValues(s.keys()).get(key);
            if (!(value instanceof Number || value instanceof String)
                    || value.toString().isBlank()
                    || value.toString().length() > 200)
                throw new IllegalArgumentException("assistant.invalidReference");
            var parameter =
                    AssistantRecords.referenceParameter(
                            value, rule.keyTypes().getOrDefault(key, "AUTO"));
            conditions.add(key + " = " + parameter.expression());
            params.add(parameter.value());
        }
        String base =
                "PAGE_QUERY".equals(rule.sourceMode())
                        ? AssistantRecords.selectedTableQuery(
                                p.layout(), s, ds.getId(), ds.getName())
                        : rule.sourceTable().isBlank()
                                ? ds.getQuery()
                                : "SELECT * FROM " + rule.sourceTable();
        if (base == null || base.isBlank()) {
            String table = ds.getTableName();
            if (table == null
                    || !table.matches("[A-Za-z_][A-Za-z0-9_]*(\\.[A-Za-z_][A-Za-z0-9_]*){0,2}"))
                throw new IllegalArgumentException("assistant.datasetBlocked");
            base = "SELECT * FROM " + table;
        }
        if (!rule.sourceQuery().isBlank()
                && !rule.sourceQuery()
                        .trim()
                        .replaceAll(";\\s*$", "")
                        .equals(base.trim().replaceAll(";\\s*$", "")))
            throw new AccessDeniedException("assistant.datasetBlocked");
        if (queries.validateQuery(base) != DatasetQueryService.StatementKind.READ
                || base.contains("${")
                || base.contains("{{")
                || base.contains("?"))
            throw new IllegalArgumentException("assistant.datasetBlocked");
        base = base.trim().replaceAll(";\\s*$", "");
        var request =
                new QueryRequestDTO(
                        "SELECT "
                                + (rule.allFields() ? "*" : String.join(",", rule.fields()))
                                + " FROM ("
                                + base
                                + ") assistant_selection WHERE "
                                + String.join(" AND ", conditions));
        request.setParams(params);
        request.setLimit(2);
        request.setTimeoutMs(10000);
        var result = queries.executeQuery(ds.getId(), request);
        // with masking on, the model reads what the user would see - nothing personal reaches it
        if (masking.get() != null)
            result =
                    masking.get().maskDatasetAnswer(
                            ds.getId(),
                            request.getQuery(),
                            ai.octryx.capisco.privacy.PageDeclarations.of(p.layout()),
                            result);
        var rows = result.getRows() == null ? List.<Map<String, Object>>of() : result.getRows();
        if (rows.size() > 1 || result.isHasMore())
            throw new IllegalArgumentException("assistant.referenceNotUnique");
        // Only approved fields, bounded values; no raw result, SQL, credentials or query log is
        // returned.
        var projected = new ArrayList<Map<String, Object>>();
        for (var row : rows) {
            if (row.size() > 256)
                throw new IllegalArgumentException("assistant.recordPayloadLimit");
            var out = new LinkedHashMap<String, Object>();
            var fields = rule.allFields() ? row.keySet() : rule.fields();
            for (var field : fields) {
                if (field.matches(
                        "(?i)^(password|access_token|refresh_token|api_key|client_secret|authorization|cookie|session_token)$"))
                    throw new AccessDeniedException("assistant.credentialFieldBlocked");
                out.put(field, AssistantRecords.recordValue(row.get(field), 0));
            }
            if (AssistantJson.write(out).getBytes(java.nio.charset.StandardCharsets.UTF_8).length
                    > 131072) throw new IllegalArgumentException("assistant.recordPayloadLimit");
            projected.add(out);
        }
        var source = new LinkedHashMap<String, Object>();
        source.put("kind", "DATASET");
        source.put("model", e.model());
        source.put("allowedModels", rule.allowedModels());
        source.put("dataset", rule.dataset());
        source.put("dataAsOf", rule.dataAsOf());
        source.put("watermarkKnown", false);
        source.put("retrievedAt", Instant.now().toString());
        source.put("truncated", false);
        source.put("rowCount", rows.size());
        source.put("pageId", p.pageId());
        source.put("draft", e.context().draft());
        source.put("authorizationStamp", authorizationStamp);
        requireAuthorization().require(AssistantJson.read(AssistantJson.write(source)));
        if ("PAGE_QUERY".equals(rule.sourceMode())) {
            source.put("componentId", s.componentId());
            source.put("queryHash", AssistantPageService.hash(base));
        }
        pages.requireHistorySource(AssistantJson.read(AssistantJson.write(source)));
        e.sources().add(source);
        return Map.of("source", source, "rows", projected);
    }

    private AssistantDataAuthorization requireAuthorization() {
        AssistantDataAuthorization current = authorization.get();
        if (current == null) throw new AccessDeniedException("assistant.scopeChanged");
        return current;
    }
}
