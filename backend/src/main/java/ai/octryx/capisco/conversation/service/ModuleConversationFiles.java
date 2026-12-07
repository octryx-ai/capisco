package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.blob.BlobService;
import ai.octryx.capisco.blob.StoredBlob;
import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.conversation.repository.ConversationRepository;
import ai.octryx.capisco.moduleapi.messaging.FileContent;
import ai.octryx.capisco.moduleapi.messaging.InboundAttachment;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * Files of module messages in the attachment store, owned by their conversation entry so the entry's visibility
 * decides who reads them. Without an attachment store (a slimmed host) received files are left out.
 */
@Service
public class ModuleConversationFiles {

    private final ObjectProvider<BlobService> blobs;
    private final ConversationEntryRepository entries;
    private final ConversationRepository conversations;

    public ModuleConversationFiles(ObjectProvider<BlobService> blobs, ConversationEntryRepository entries,
                                   ConversationRepository conversations) {
        this.blobs = blobs;
        this.entries = entries;
        this.conversations = conversations;
    }

    List<String> storeReceived(ConversationEntry entry, List<InboundAttachment> files, String actor) {
        BlobService service = blobs.getIfAvailable();
        if (service == null || files.isEmpty()) return List.of();
        List<String> ids = new ArrayList<>();
        for (InboundAttachment file : files) {
            if (file.content().length == 0) continue;
            String name = file.filename() == null || file.filename().isBlank() ? "attachment" : file.filename();
            StoredBlob stored = service.storeForCheckedOwner(ConversationEntryBlobs.KIND, entry.getEntryUid(), name,
                    file.mediaType(), file.content(), actor);
            ids.add(stored.getBlobUid());
        }
        return List.copyOf(ids);
    }

    boolean belongsTo(String fileId, Long conversationId) {
        return ownerEntry(fileId).map(e -> e.getConversationId().equals(conversationId)).orElse(false);
    }

    Optional<FileContent> readForWorkspace(long workspaceId, String fileId) {
        BlobService service = blobs.getIfAvailable();
        if (service == null || fileId == null) return Optional.empty();
        Optional<ConversationEntry> owner = ownerEntry(fileId);
        boolean inWorkspace = owner.flatMap(e -> conversations.findById(e.getConversationId()))
                .map(c -> Objects.equals(c.getWorkspaceId(), workspaceId)).orElse(false);
        if (!inWorkspace) return Optional.empty();
        return service.readForCheckedOwner(fileId).map(d -> new FileContent(d.blob().getBlobUid(),
                d.blob().getFilename(), d.blob().getMediaType(), d.content()));
    }

    private Optional<ConversationEntry> ownerEntry(String fileId) {
        BlobService service = blobs.getIfAvailable();
        if (service == null || fileId == null) return Optional.empty();
        return service.ownerOf(fileId).filter(o -> ConversationEntryBlobs.KIND.equals(o.kind()))
                .flatMap(o -> entries.findByEntryUid(o.ref()));
    }
}
