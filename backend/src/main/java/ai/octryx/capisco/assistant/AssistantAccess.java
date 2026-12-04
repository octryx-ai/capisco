package ai.octryx.capisco.assistant;

import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.group.GroupRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import java.util.function.Supplier;

/** Deny by default; fresh DB policy on every boundary, no JWT policy cache. */
@Service
public class AssistantAccess {
    public record Rule(String subjectType, Long subjectId, String effect, List<String> models) {}

    public record Configuration(
            long revision,
            List<Rule> rules,
            String userDefault,
            String adminDefault,
            String updatedBy,
            String updatedAt) {}

    public record Effective(
            boolean allowed,
            List<AssistantModelCatalog.Model> models,
            String defaultModel,
            long revision) {}

    private final AssistantAccessPolicyRepository repository;
    private final TenantContextService tenants;
    private final UserRepository users;
    private final GroupRepository groups;
    private final AssistantModelCatalog catalog;
    private final TransactionTemplate tx;
    // Same single-instance boundary as run admission: policy update cannot race tool work or
    // persistence.
    private final ReentrantReadWriteLock boundary = new ReentrantReadWriteLock(true);

    public AssistantAccess(
            AssistantAccessPolicyRepository r,
            TenantContextService t,
            UserRepository u,
            GroupRepository g,
            AssistantModelCatalog c,
            PlatformTransactionManager manager) {
        repository = r;
        tenants = t;
        users = u;
        groups = g;
        catalog = c;
        tx = new TransactionTemplate(manager);
    }

    public Configuration configuration() {
        return view(repository.findById(1L).orElseGet(AssistantAccessPolicy::new));
    }

    private static Configuration view(AssistantAccessPolicy p) {
        List<Rule> rules =
                AssistantJson.MAPPER.convertValue(
                        AssistantJson.read(p.rules),
                        new com.fasterxml.jackson.core.type.TypeReference<List<Rule>>() {});
        return new Configuration(
                p.revision,
                rules,
                p.userDefault,
                p.adminDefault,
                p.updatedBy,
                p.updatedAt == null ? null : p.updatedAt.toString());
    }

    public Effective effective() {
        var user =
                tenants.getCurrentUser()
                        .orElseThrow(() -> new AccessDeniedException("assistant.identityRequired"));
        if (!user.isActive()) throw new AccessDeniedException("assistant.identityRequired");
        var config = configuration();
        return evaluate(
                config,
                user.getId(),
                Set.copyOf(tenants.currentGroupIds()),
                isAdmin(),
                catalog.approved());
    }

    static Effective evaluate(
            Configuration c, Long userId, Set<Long> groupIds, boolean admin, Set<String> approved) {
        var matches =
                c.rules().stream()
                        .filter(
                                r ->
                                        "USER".equals(r.subjectType())
                                                ? r.subjectId().equals(userId)
                                                : groupIds.contains(r.subjectId()))
                        .toList();
        if (matches.stream().anyMatch(r -> "DENY".equals(r.effect())))
            return new Effective(false, List.of(), null, c.revision());
        var individual = matches.stream().filter(r -> "USER".equals(r.subjectType())).findFirst();
        var grants = individual.map(List::of).orElse(matches);
        var aliases = new LinkedHashSet<String>();
        grants.forEach(r -> aliases.addAll(r.models()));
        aliases.retainAll(approved);
        var models =
                AssistantModelCatalog.models().stream()
                        .filter(m -> aliases.contains(m.alias()))
                        .toList();
        String desired = admin ? c.adminDefault() : c.userDefault();
        String chosen =
                models.stream().anyMatch(m -> m.alias().equals(desired))
                        ? desired
                        : models.isEmpty() ? null : models.getFirst().alias();
        return new Effective(!models.isEmpty(), models, chosen, c.revision());
    }

    public String scopeToken() {
        var user =
                tenants.getCurrentUser()
                        .orElseThrow(() -> new AccessDeniedException("assistant.identityRequired"));
        var p = repository.findById(1L).orElseGet(AssistantAccessPolicy::new);
        var effective =
                evaluate(
                        view(p),
                        user.getId(),
                        Set.copyOf(tenants.currentGroupIds()),
                        isAdmin(),
                        catalog.approved());
        var stamps = AssistantJson.read(p.subjectRevisions);
        var relevant = new TreeMap<String, Long>();
        String own = "USER:" + user.getId();
        relevant.put(own, stamps.path(own).asLong());
        for (var id : tenants.currentGroupIds()) {
            String key = "GROUP:" + id;
            relevant.put(key, stamps.path(key).asLong());
        }
        return effective.allowed()
                + "|"
                + effective.models().stream()
                        .map(AssistantModelCatalog.Model::alias)
                        .sorted()
                        .toList()
                + "|"
                + relevant;
    }

    private static Map<String, String> canonicalRules(List<Rule> rules) {
        var result = new HashMap<String, String>();
        for (var r : rules)
            result.put(
                    r.subjectType() + ":" + r.subjectId(),
                    r.effect() + "|" + r.models().stream().sorted().toList());
        return result;
    }

    public void requireAccess() {
        if (!effective().allowed()) throw new AccessDeniedException("assistant.accessDenied");
    }

    public String select(String requested) {
        var e = effective();
        if (!e.allowed()) throw new AccessDeniedException("assistant.accessDenied");
        String alias = requested == null ? e.defaultModel() : requested;
        if (alias == null || e.models().stream().noneMatch(m -> m.alias().equals(alias)))
            throw new AccessDeniedException("assistant.modelDenied");
        return alias;
    }

    public <T> T permitted(String model, Runnable scopeCheck, Supplier<T> action) {
        boundary.readLock().lock();
        try {
            requireAccess();
            if (model != null) select(model);
            scopeCheck.run();
            return action.get();
        } finally {
            boundary.readLock().unlock();
        }
    }

    public Configuration update(Configuration c, String actor) {
        validate(c);
        boundary.writeLock().lock();
        try {
            return tx.execute(
                    status -> {
                        var p = repository.findById(1L).orElseGet(AssistantAccessPolicy::new);
                        if (p.revision != c.revision())
                            throw new ResponseStatusException(
                                    HttpStatus.CONFLICT, "assistant.policyConflict");
                        var before = canonicalRules(view(p).rules());
                        var after = canonicalRules(c.rules());
                        var keys = new HashSet<>(before.keySet());
                        keys.addAll(after.keySet());
                        var stamps =
                                (com.fasterxml.jackson.databind.node.ObjectNode)
                                        AssistantJson.read(p.subjectRevisions);
                        for (var key : keys)
                            if (!Objects.equals(before.get(key), after.get(key)))
                                stamps.put(key, p.revision + 1);
                        p.subjectRevisions = AssistantJson.write(stamps);
                        p.rules = AssistantJson.write(c.rules());
                        p.userDefault = c.userDefault();
                        p.adminDefault = c.adminDefault();
                        p.revision++;
                        p.updatedBy = actor;
                        p.updatedAt = Instant.now();
                        return view(repository.saveAndFlush(p));
                    });
        } finally {
            boundary.writeLock().unlock();
        }
    }

    private void validate(Configuration c) {
        if (c == null || c.rules() == null || c.rules().size() > 1000)
            throw new IllegalArgumentException("assistant.invalidPolicy");
        AssistantModelCatalog.model(c.userDefault());
        AssistantModelCatalog.model(c.adminDefault());
        var seen = new HashSet<String>();
        for (var r : c.rules()) {
            if (r == null
                    || r.subjectType() == null
                    || !Set.of("USER", "GROUP").contains(r.subjectType())
                    || r.subjectId() == null
                    || r.subjectId() < 1
                    || r.effect() == null
                    || !Set.of("ALLOW", "DENY").contains(r.effect())
                    || !seen.add(r.subjectType() + ":" + r.subjectId())
                    || r.models() == null
                    || r.models().size() > AssistantModelCatalog.models().size()
                    || new HashSet<>(r.models()).size() != r.models().size())
                throw new IllegalArgumentException("assistant.invalidPolicy");
            if ("ALLOW".equals(r.effect()) && r.models().isEmpty()
                    || "DENY".equals(r.effect()) && !r.models().isEmpty())
                throw new IllegalArgumentException("assistant.invalidPolicy");
            r.models().forEach(AssistantModelCatalog::model);
            if ("USER".equals(r.subjectType())
                    ? !users.existsById(r.subjectId())
                    : !groups.existsById(r.subjectId()))
                throw new IllegalArgumentException("assistant.invalidPolicy");
        }
    }

    private static boolean isAdmin() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null
                && auth.getAuthorities().stream()
                        .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }
}
