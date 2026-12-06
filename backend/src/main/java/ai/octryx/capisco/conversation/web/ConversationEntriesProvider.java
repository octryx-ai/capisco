package ai.octryx.capisco.conversation.web;

import ai.octryx.capisco.appbuilder.provider.PageDataProvider;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Column;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.ColumnType;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Param;
import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.access.ConversationViewers;
import ai.octryx.capisco.conversation.service.ConversationException;
import ai.octryx.capisco.conversation.service.ConversationStore;
import ai.octryx.capisco.conversation.service.OpenConversation;
import ai.octryx.capisco.privacy.MaskType;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * The entries of one conversation for the conversation widget, without SQL: by reference, or the newest conversation
 * of a record. Visibility is decided on the server per reader and page, so internal entries never reach outsiders.
 */
@Component
public class ConversationEntriesProvider implements PageDataProvider {

    public static final String ID = "conversation.entries";

    private final ConversationViewers viewers;
    private final ConversationStore store;
    private final ConversationViews views;

    public ConversationEntriesProvider(ConversationViewers viewers, ConversationStore store, ConversationViews views) {
        this.viewers = viewers;
        this.store = store;
        this.views = views;
    }

    @Override public String id() { return ID; }

    @Override public String label() { return "conversation.provider.label"; }

    @Override public String description() { return "conversation.provider.description"; }

    @Override
    public List<Column> columns() {
        return List.of(new Column("id", ColumnType.string, "Id"),
                new Column("created_at", ColumnType.timestamp, "Created"),
                new Column("kind", ColumnType.string, "Kind"), new Column("author", ColumnType.string, "Author"),
                new Column("author_address", ColumnType.string, "Address"),
                new Column("recipients", ColumnType.json, "Recipients"),
                new Column("subject", ColumnType.string, "Subject"), new Column("body", ColumnType.string, "Text"),
                new Column("body_html", ColumnType.string, "HTML"),
                new Column("visibility", ColumnType.string, "Visibility"),
                new Column("attachments", ColumnType.json, "Attachments"),
                new Column("parent_id", ColumnType.string, "Parent"),
                new Column("delivery_status", ColumnType.string, "Delivery"),
                new Column("event_type", ColumnType.string, "Event"),
                new Column("conversation", ColumnType.string, "Conversation"));
    }

    @Override
    public List<Param> params() {
        return List.of(new Param("conversation", false, "Conversation reference", null, 40),
                new Param("recordKind", false, "Record kind", List.of("OBJECT", "ROW"), 6),
                new Param("recordType", false, "Record type", null, 200),
                new Param("recordKey", false, "Record key", null, 400));
    }

    @Override public Optional<String> unavailableReason() { return Optional.empty(); }

    @Override
    public Map<String, MaskType> personalColumns() {
        return Map.of("author", MaskType.NAME, "author_address", MaskType.EMAIL, "recipients", MaskType.FULL);
    }

    @Override
    public PageProviderContract.Rows read(Map<String, String> params, int limit) {
        return read(params, limit, null);
    }

    @Override
    public PageProviderContract.Rows read(Map<String, String> params, int limit, Long pageId) {
        ConversationViewer viewer = viewers.current(pageId);
        Optional<OpenConversation> open = find(params, viewer);
        if (open.isEmpty()) return new PageProviderContract.Rows(List.of(), false, "No conversation");
        var entries = store.entries(open.get());
        var rows = views.entryRows(open.get(), entries.size() > limit ? entries.subList(entries.size() - limit,
                entries.size()) : entries, viewer.username());
        return new PageProviderContract.Rows(rows, entries.size() > limit,
                "Conversation " + open.get().conversation().getPublicRef());
    }

    private Optional<OpenConversation> find(Map<String, String> params, ConversationViewer viewer) {
        String reference = params.get("conversation");
        if (reference != null) {
            try {
                return Optional.of(store.open(reference, viewer));
            } catch (ConversationException notVisible) {
                return Optional.empty();
            }
        }
        return store.forRecord(params.get("recordKind"), params.get("recordType"), params.get("recordKey"), viewer)
                .stream().findFirst();
    }
}
