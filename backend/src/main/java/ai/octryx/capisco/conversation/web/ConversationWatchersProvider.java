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
import ai.octryx.capisco.conversation.service.ConversationWatchers;
import ai.octryx.capisco.privacy.MaskType;
import ai.octryx.capisco.user.UserRepository;
import org.springframework.stereotype.Component;

import java.util.*;

/** The watchers of one conversation for a page, team readers only, with a flag for the signed-in user. */
@Component
public class ConversationWatchersProvider implements PageDataProvider {

    private final ConversationViewers viewers;
    private final ConversationStore store;
    private final ConversationWatchers watchers;
    private final UserRepository users;

    public ConversationWatchersProvider(ConversationViewers viewers, ConversationStore store,
                                        ConversationWatchers watchers, UserRepository users) {
        this.viewers = viewers;
        this.store = store;
        this.watchers = watchers;
        this.users = users;
    }

    @Override public String id() { return "conversation.watchers"; }

    @Override public String label() { return "conversation.watchersProvider.label"; }

    @Override public String description() { return "conversation.watchersProvider.description"; }

    @Override
    public List<Column> columns() {
        return List.of(new Column("username", ColumnType.string, "User"), new Column("name", ColumnType.string, "Name"),
                new Column("level", ColumnType.string, "Hears about"), new Column("since", ColumnType.timestamp, "Since"),
                new Column("me", ColumnType.bool, "Me"));
    }

    @Override
    public List<Param> params() {
        return List.of(new Param("conversation", true, "Conversation reference", null, 40));
    }

    @Override public Optional<String> unavailableReason() { return Optional.empty(); }

    @Override
    public Map<String, MaskType> personalColumns() {
        return Map.of("username", MaskType.NAME, "name", MaskType.NAME);
    }

    @Override
    public PageProviderContract.Rows read(Map<String, String> params, int limit) {
        return read(params, limit, null);
    }

    @Override
    public PageProviderContract.Rows read(Map<String, String> params, int limit, Long pageId) {
        ConversationViewer viewer = viewers.current(pageId);
        try {
            var open = store.open(params.getOrDefault("conversation", ""), viewer);
            if (!open.full()) return new PageProviderContract.Rows(List.of(), false, "Team only");
            List<Map<String, Object>> rows = new ArrayList<>();
            for (var w : watchers.of(open)) {
                if (rows.size() >= limit) break;
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("username", w.getUsername());
                row.put("name", users.findByUsername(w.getUsername()).map(u -> String.join(" ",
                        Objects.toString(u.getFirstName(), ""), Objects.toString(u.getLastName(), "")).strip())
                        .filter(n -> !n.isEmpty()).orElse(w.getUsername()));
                row.put("level", w.getLevel() == ai.octryx.capisco.conversation.model.ConversationWatcher.Level.ALL
                        ? "messages and notes" : "messages");
                row.put("since", w.getAddedAt());
                row.put("me", w.getUsername().equals(viewer.username()));
                rows.add(row);
            }
            return new PageProviderContract.Rows(rows, false, "Watchers of " + open.conversation().getPublicRef());
        } catch (ConversationException notVisible) {
            return new PageProviderContract.Rows(List.of(), false, "No conversation");
        }
    }
}
