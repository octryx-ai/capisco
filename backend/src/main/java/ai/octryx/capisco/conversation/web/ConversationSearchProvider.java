package ai.octryx.capisco.conversation.web;

import ai.octryx.capisco.appbuilder.provider.PageDataProvider;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Column;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.ColumnType;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Param;
import ai.octryx.capisco.conversation.access.ConversationViewers;
import ai.octryx.capisco.conversation.search.ConversationSearch;
import ai.octryx.capisco.privacy.MaskType;
import org.springframework.stereotype.Component;

import java.util.*;

/**
 * Full-text search over the conversations the reader may see, for a page: one row per conversation with its best
 * excerpt, or with {@code facets=kind} one row per entry kind and its count.
 */
@Component
public class ConversationSearchProvider implements PageDataProvider {

    private final ConversationViewers viewers;
    private final ConversationSearch search;

    public ConversationSearchProvider(ConversationViewers viewers, ConversationSearch search) {
        this.viewers = viewers;
        this.search = search;
    }

    @Override public String id() { return "conversation.search"; }

    @Override public String label() { return "conversation.searchProvider.label"; }

    @Override public String description() { return "conversation.searchProvider.description"; }

    @Override
    public List<Column> columns() {
        return List.of(new Column("conversation", ColumnType.string, "Conversation"),
                new Column("subject", ColumnType.string, "Subject"), new Column("snippet", ColumnType.string, "Excerpt"),
                new Column("matches", ColumnType.number, "Matches"),
                new Column("last_match", ColumnType.timestamp, "Last match"),
                new Column("workspace_id", ColumnType.number, "Workspace"),
                new Column("facet", ColumnType.string, "Facet"), new Column("value", ColumnType.string, "Value"),
                new Column("count", ColumnType.number, "Count"));
    }

    @Override
    public List<Param> params() {
        return List.of(new Param("q", true, "Search text", null, 200),
                new Param("kind", false, "Entry kind", List.of("in", "out", "note"), 4),
                new Param("facets", false, "Facet rows instead of hits", List.of("kind"), 4));
    }

    @Override public Optional<String> unavailableReason() { return Optional.empty(); }

    @Override
    public Map<String, MaskType> personalColumns() {
        return Map.of("snippet", MaskType.FULL);
    }

    @Override
    public PageProviderContract.Rows read(Map<String, String> params, int limit) {
        return read(params, limit, null);
    }

    @Override
    public PageProviderContract.Rows read(Map<String, String> params, int limit, Long pageId) {
        var result = search.search(viewers.current(pageId), params.get("q"), params.get("kind"), limit);
        List<Map<String, Object>> rows = new ArrayList<>();
        if ("kind".equals(params.get("facets"))) {
            result.kinds().forEach((value, count) -> rows.add(Map.of("facet", "kind", "value", value, "count", count)));
            return new PageProviderContract.Rows(rows, false, result.total() + " conversations");
        }
        for (var hit : result.hits()) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("conversation", hit.conversation());
            row.put("subject", hit.subject());
            row.put("snippet", hit.snippet());
            row.put("matches", hit.matches());
            row.put("last_match", hit.lastMatch());
            row.put("workspace_id", hit.workspaceId());
            rows.add(row);
        }
        String note = result.total() + " conversations" + (result.truncated() ? ", the most relevant shown" : "");
        return new PageProviderContract.Rows(rows, result.total() > rows.size() || result.truncated(), note);
    }
}
