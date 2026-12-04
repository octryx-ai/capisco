package ai.octryx.capisco.assistant;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import com.fasterxml.jackson.databind.node.ArrayNode;

@Service
public class AssistantConversationStore {
    private final AssistantConversationRepository repository;
    private final AssistantIdentity identity;
    private final AssistantSettings settings;
    private final AssistantPageService pages;
    @PersistenceContext private EntityManager em;

    public AssistantConversationStore(
            AssistantConversationRepository r,
            AssistantIdentity i,
            AssistantSettings s,
            AssistantPageService p) {
        repository = r;
        identity = i;
        settings = s;
        pages = p;
    }

    @Transactional
    public AssistantConversation create() {
        settings.requireReady();
        identity.requireAccess();
        if (list().size() >= 50) throw new IllegalArgumentException("assistant.conversationLimit");
        var c = new AssistantConversation();
        c.id = UUID.randomUUID().toString();
        c.owner = identity.owner();
        c.scope = identity.scope();
        c.createdAt = Instant.now();
        c.expiresAt = c.createdAt.plus(settings.retentionDays(), ChronoUnit.DAYS);
        return repository.save(c);
    }

    @Transactional(readOnly = true)
    public List<AssistantConversation> list() {
        settings.requireReady();
        identity.requireAccess();
        return repository.findTop50ByOwnerAndScopeAndExpiresAtAfterOrderByCreatedAtDesc(
                identity.owner(), identity.scope(), Instant.now());
    }

    @Transactional(readOnly = true)
    public AssistantConversation get(String id) {
        settings.requireReady();
        identity.requireAccess();
        var c = repository.findById(id).orElseThrow(AssistantConversationStore::missing);
        authorize(c);
        validateHistory(c);
        return c;
    }

    private void validateHistory(AssistantConversation c) {
        validateHistory(AssistantJson.array(c.transcript));
    }

    private void validateHistory(ArrayNode history) {
        var seen = new HashSet<String>();
        for (var message : history) {
            for (var source : message.path("sources"))
                if (Set.of("PAGE", "DATASET").contains(source.path("kind").asText())) {
                    String key =
                            source.path("kind").asText()
                                    + ":"
                                    + source.path("pageId").asText()
                                    + ":"
                                    + source.path("draft").asBoolean(false)
                                    + ":"
                                    + source.path("dataset").asText()
                                    + ":"
                                    + source.path("componentId").asText()
                                    + ":"
                                    + source.path("authorizationStamp").asText()
                                    + ":"
                                    + source.path("queryHash").asText();
                    if (seen.add(key)) pages.requireHistorySource(source);
                }
            for (var proposal : message.path("proposals")) {
                String key = proposal.path("pageId").asText() + ":true";
                if (seen.add(key))
                    pages.requireHistorySource(
                            AssistantJson.read(
                                    "{\"pageId\":"
                                            + proposal.path("pageId").asLong()
                                            + ",\"draft\":true}"));
            }
        }
    }

    @Transactional
    public Map<String, Object> acceptProposal(String id, String proposalId) {
        var c = em.find(AssistantConversation.class, id, LockModeType.PESSIMISTIC_WRITE);
        if (c == null) throw missing();
        authorize(c);
        validateHistory(c);
        var history = AssistantJson.array(c.transcript);
        for (var message : history)
            for (var proposal : message.path("proposals"))
                if (proposal.path("id").asText().equals(proposalId)) {
                    if ("ACCEPTED".equals(proposal.path("status").asText()))
                        throw new ResponseStatusException(
                                HttpStatus.CONFLICT, "assistant.revisionConflict");
                    var result = pages.accept(proposal);
                    var accepted = (com.fasterxml.jackson.databind.node.ObjectNode) proposal;
                    accepted.put("status", "ACCEPTED");
                    accepted.put("draftVersion", ((Number) result.get("draftVersion")).intValue());
                    accepted.put("acceptedAt", Instant.now().toString());
                    accepted.put("draftAuthor", String.valueOf(result.get("author")));
                    accepted.put("draftCreatedAt", String.valueOf(result.get("createdAt")));
                    c.transcript = AssistantJson.write(history);
                    return result;
                }
        throw missing();
    }

    private void authorize(AssistantConversation c) {
        settings.requireReady();
        identity.requireAccess();
        if (!c.owner.equals(identity.owner())
                || !c.scope.equals(identity.scope())
                || c.expiresAt.isBefore(Instant.now())) throw missing();
    }

    @Transactional
    public void append(String id, Object message) {
        var c = em.find(AssistantConversation.class, id, LockModeType.PESSIMISTIC_WRITE);
        if (c == null) throw missing();
        authorize(c);
        ArrayNode history = AssistantJson.array(c.transcript);
        if (history.size() >= 40) throw new IllegalArgumentException("assistant.messageLimit");
        history.add(AssistantJson.MAPPER.valueToTree(message));
        validateHistory(history);
        c.transcript = AssistantJson.write(history);
    }

    @Transactional(readOnly = true)
    public void requireDeletable(String id) {
        settings.requireReady();
        identity.requireAccess();
        var c = repository.findById(id).orElseThrow(AssistantConversationStore::missing);
        if (!c.owner.equals(identity.owner())) throw missing();
    }

    @Transactional
    public void delete(String id) {
        settings.requireReady();
        identity.requireAccess();
        var c = em.find(AssistantConversation.class, id, LockModeType.PESSIMISTIC_WRITE);
        if (c == null || !c.owner.equals(identity.owner())) throw missing();
        repository.delete(c);
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.instance.InstanceRole instanceRole;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.instance.TaskLease taskLease;

    /** Deletes expired conversations once per hour across the cluster, on an instance that runs jobs. */
    @Scheduled(fixedDelay = 3600000)
    public void purge() {
        if (instanceRole != null && !instanceRole.runsJobs()) return;
        Runnable work = () -> repository.deleteByExpiresAtBefore(Instant.now());
        if (taskLease == null) work.run();
        else taskLease.runExclusively("AssistantConversationStore.purge", 3600L, work);
    }

    private static ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "assistant.notFound");
    }
}
