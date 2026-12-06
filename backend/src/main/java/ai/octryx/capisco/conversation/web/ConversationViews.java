package ai.octryx.capisco.conversation.web;

import ai.octryx.capisco.blob.BlobService;
import ai.octryx.capisco.blob.StoredBlob;
import ai.octryx.capisco.conversation.model.*;
import ai.octryx.capisco.conversation.service.ConversationEntryBlobs;
import ai.octryx.capisco.conversation.service.OpenConversation;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.util.*;

/**
 * The wire form of conversations and entries. Entry rows use the column names the conversation widget reads by
 * default, and their attachment links carry short download tokens for the reader.
 */
@Component
public class ConversationViews {

    private final ObjectMapper json;
    private final BlobService blobs;

    public ConversationViews(ObjectMapper json, BlobService blobs) {
        this.json = json;
        this.blobs = blobs;
    }

    public Map<String, Object> conversation(OpenConversation open) {
        Conversation c = open.conversation();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("reference", c.getPublicRef());
        out.put("subject", c.getSubject());
        out.put("workspaceId", c.getWorkspaceId());
        out.put("tenantId", c.getTenantId());
        out.put("recordKind", c.getRecordKind());
        out.put("recordType", c.getRecordType());
        out.put("recordKey", c.getRecordKey());
        out.put("status", c.getStatus().name());
        out.put("access", open.access().name());
        out.put("createdAt", String.valueOf(c.getCreatedAt()));
        out.put("participants", open.participants().stream()
                .filter(p -> open.full() || p.isExternal()).map(ConversationViews::participant).toList());
        return out;
    }

    public static Map<String, Object> participant(ConversationParticipant p) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("address", p.getAddress());
        out.put("displayName", p.getDisplayName());
        out.put("role", p.getRole().name());
        out.put("external", p.isExternal());
        return out;
    }

    /** Rows for the widget; the entries must already be filtered for the reader. */
    public List<Map<String, Object>> entryRows(OpenConversation open, List<ConversationEntry> entries, String reader) {
        Map<String, List<StoredBlob>> files = blobs.ofReadOwners(ConversationEntryBlobs.KIND,
                entries.stream().map(ConversationEntry::getEntryUid).toList());
        List<Map<String, Object>> rows = new ArrayList<>();
        for (ConversationEntry e : entries) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", e.getEntryUid());
            row.put("created_at", String.valueOf(e.getCreatedAt()));
            row.put("kind", e.getKind().wire());
            row.put("author", e.getAuthorName());
            row.put("author_address", e.getAuthorAddress());
            row.put("recipients", list(e.getRecipients()));
            row.put("subject", e.getSubject());
            row.put("body", e.getBodyText());
            row.put("body_html", e.getBodyHtml());
            row.put("visibility", e.getVisibility() == EntryVisibility.PUBLIC ? "public" : "internal");
            row.put("attachments", attachments(files.getOrDefault(e.getEntryUid(), List.of()), reader));
            row.put("parent_id", e.getParentUid());
            row.put("delivery_status", e.getDeliveryStatus());
            row.put("event_type", e.getEventType());
            row.put("conversation", open.conversation().getPublicRef());
            rows.add(row);
        }
        return rows;
    }

    private List<Map<String, Object>> attachments(List<StoredBlob> files, String reader) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (StoredBlob blob : files) {
            Map<String, Object> link = new LinkedHashMap<>();
            link.put("name", blob.getFilename());
            link.put("size", blob.getSizeBytes());
            link.put("url", blobs.servable(blob) ? blobs.linkForReadable(blob, false, reader).url() : null);
            out.add(link);
        }
        return out;
    }

    private List<String> list(String jsonArray) {
        if (jsonArray == null || jsonArray.isBlank()) return List.of();
        try {
            return json.readValue(jsonArray, new TypeReference<List<String>>() {});
        } catch (Exception e) {
            return List.of();
        }
    }
}
