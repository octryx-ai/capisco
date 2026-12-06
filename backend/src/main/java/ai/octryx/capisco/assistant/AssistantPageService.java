package ai.octryx.capisco.assistant;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import ai.octryx.capisco.appbuilder.model.*;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.repository.*;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.audit.service.AuditTrailService;
import jakarta.persistence.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import java.time.LocalDateTime;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;

/**
 * Presentation edits and safe new widgets with existing named query references; bindings, SQL and
 * actions cannot be changed by AI.
 */
@Service
public class AssistantPageService {
    private final AppBuilderPageRepository pages;
    private final AppBuilderPageVersionRepository versions;
    private final AppBuilderPageAccessService access;
    private final AssistantIdentity identity;
    private final AuditTrailService audit;
    private final ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository datasets;
    private AssistantDataAuthorization dataAuthorization;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setDataAuthorization(AssistantDataAuthorization value) {
        dataAuthorization = value;
    }

    @PersistenceContext private EntityManager em;

    public AssistantPageService(
            AppBuilderPageRepository p,
            AppBuilderPageVersionRepository v,
            AppBuilderPageAccessService a,
            AssistantIdentity i,
            AuditTrailService audit,
            ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository datasets) {
        pages = p;
        versions = v;
        access = a;
        identity = i;
        this.audit = audit;
        this.datasets = datasets;
    }

    public record Page(
            long pageId,
            String name,
            int version,
            String hash,
            JsonNode layout,
            boolean editable,
            int activeVersion,
            int draftVersion) {}

    @Transactional(readOnly = true)
    public Page snapshot(long id, boolean draft) {
        identity.authentication();
        access.require(id, Permission.VIEW);
        var p =
                pages.findById(id)
                        .orElseThrow(() -> new IllegalArgumentException("assistant.pageMissing"));
        boolean edit = access.can(id, Permission.EDIT);
        if (draft && !edit)
            throw new org.springframework.security.access.AccessDeniedException(
                    "assistant.editRequired");
        Integer version =
                draft && p.getDraftVersion() != null ? p.getDraftVersion() : p.getActiveVersion();
        if (version == null) throw new IllegalArgumentException("assistant.pageMissing");
        var v = versions.findByPageIdAndVersion(id, version);
        if (v == null || v.getLayoutJson() == null)
            throw new IllegalArgumentException("assistant.pageMissing");
        if (v.getLayoutJson().length() > 64000)
            throw new IllegalArgumentException("assistant.layoutLimit");
        return new Page(
                id,
                p.getName(),
                version,
                hash(v.getLayoutJson()),
                AssistantJson.read(v.getLayoutJson()),
                edit,
                p.getActiveVersion() == null ? -1 : p.getActiveVersion(),
                p.getDraftVersion() == null ? -1 : p.getDraftVersion());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> proposal(Page base, JsonNode changes) {
        access.require(base.pageId(), Permission.EDIT);
        validateReferences(base.layout(), changes);
        JsonNode layout = applyChanges(base.layout(), changes);
        var proposal = new LinkedHashMap<String, Object>();
        proposal.put("id", UUID.randomUUID().toString());
        proposal.put("pageId", base.pageId());
        proposal.put("baseVersion", base.version());
        proposal.put("baseHash", base.hash());
        proposal.put("baseActiveVersion", base.activeVersion());
        proposal.put("baseDraftVersion", base.draftVersion());
        proposal.put("changes", AssistantJson.plain(changes));
        proposal.put("before", AssistantJson.plain(base.layout()));
        proposal.put("after", AssistantJson.plain(layout));
        proposal.put("status", "PROPOSED");
        return proposal;
    }

    @Transactional
    public Map<String, Object> accept(JsonNode proposal) {
        long id = proposal.path("pageId").asLong();
        identity.authentication();
        access.require(id, Permission.EDIT);
        var p = em.find(AppBuilderPage.class, id, LockModeType.PESSIMISTIC_WRITE);
        if (p == null) throw new IllegalArgumentException("assistant.pageMissing");
        int version = proposal.path("baseVersion").asInt(-1);
        // Both the draft and active version are checked: a new draft/publish invalidates an old
        // proposal.
        Integer current = p.getDraftVersion() != null ? p.getDraftVersion() : p.getActiveVersion();
        if (!Objects.equals(current, version)
                || (p.getActiveVersion() == null ? -1 : p.getActiveVersion())
                        != proposal.path("baseActiveVersion").asInt(-2)
                || (p.getDraftVersion() == null ? -1 : p.getDraftVersion())
                        != proposal.path("baseDraftVersion").asInt(-2)) throw conflict();
        var base = versions.findByPageIdAndVersion(id, version);
        if (base == null || !hash(base.getLayoutJson()).equals(proposal.path("baseHash").asText()))
            throw conflict();
        validateReferences(AssistantJson.read(base.getLayoutJson()), proposal.path("changes"));
        var layout =
                applyChanges(AssistantJson.read(base.getLayoutJson()), proposal.path("changes"));
        var minor = versions.findMaxMinorVersion(id, 0) + 1;
        var v = new AppBuilderPageVersion();
        v.setPageId(id);
        v.setVersion(minor);
        v.setMajorVersion(0);
        v.setMinorVersion(minor);
        v.setLayoutJson(AssistantJson.write(layout));
        v.setIsPublished(false);
        v.setAuthor(identity.owner());
        v.setComment("Assistant proposal accepted by user; not published");
        v.setCreatedAt(LocalDateTime.now());
        versions.save(v);
        p.setDraftVersion(minor);
        pages.save(p);
        audit.record(
                "UPDATE",
                "APPBUILDER_PAGE",
                String.valueOf(id),
                "Assistant proposal accepted as draft 0." + minor);
        return Map.of(
                "pageId",
                id,
                "draftVersion",
                minor,
                "published",
                false,
                "author",
                v.getAuthor(),
                "createdAt",
                v.getCreatedAt().toString());
    }

    @Transactional(
            readOnly = true,
            propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
    public void requireHistorySource(JsonNode source) {
        long id = source.path("pageId").asLong(-1);
        if (id < 1
                || !access.can(id, Permission.VIEW)
                || source.path("draft").asBoolean(false) && !access.can(id, Permission.EDIT))
            throw new org.springframework.security.access.AccessDeniedException(
                    "assistant.scopeChanged");
        if ("DATASET".equals(source.path("kind").asText())) {
            if (dataAuthorization == null)
                throw new org.springframework.security.access.AccessDeniedException(
                        "assistant.scopeChanged");
            dataAuthorization.require(source);
            var dataset = datasets.findFirstByNameOrderByIdAsc(source.path("dataset").asText());
            var current = snapshot(id, source.path("draft").asBoolean(false));
            if (dataset == null
                    || !AssistantPageOutline.references(
                            current.layout(), dataset.getId(), dataset.getName()))
                throw new org.springframework.security.access.AccessDeniedException(
                        "assistant.scopeChanged");
            if (!source.path("componentId").asText().isBlank()) {
                String query =
                        AssistantRecords.selectedTableQuery(
                                current.layout(),
                                new AssistantTools.Selection(
                                        dataset.getName(),
                                        Map.of(),
                                        source.path("componentId").asText()),
                                dataset.getId(),
                                dataset.getName());
                if (!hash(query.trim().replaceAll(";\\s*$", ""))
                        .equals(source.path("queryHash").asText()))
                    throw new org.springframework.security.access.AccessDeniedException(
                            "assistant.scopeChanged");
            }
        }
    }

    private void validateReferences(JsonNode layout, JsonNode changes) {
        for (var change : changes)
            if ("add".equals(change.path("op").asText())
                    && !"text".equals(change.path("type").asText())) {
                JsonNode query = null;
                for (var q : layout.path("queries"))
                    if (q.path("name").asText().equals(change.path("queryName").asText()))
                        query = q;
                if (query == null)
                    throw new IllegalArgumentException("assistant.queryReferenceMissing");
                String reference = query.path("datasetId").asText();
                ai.octryx.capisco.datamanagement.dataset.model.Dataset dataset;
                try {
                    dataset = datasets.findById(Long.valueOf(reference)).orElse(null);
                } catch (NumberFormatException stable) {
                    throw new IllegalArgumentException("assistant.queryBindingInvalid");
                }
                if (dataset == null || dataset.getAllDataSources().isEmpty())
                    throw new IllegalArgumentException("assistant.queryReferenceMissing");
            }
    }

    private static ResponseStatusException conflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "assistant.revisionConflict");
    }

    static String hash(String text) {
        try {
            return HexFormat.of()
                    .formatHex(
                            MessageDigest.getInstance("SHA-256")
                                    .digest(text.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static final Set<String> PROPERTIES =
            Set.of(
                    "title",
                    "label",
                    "placeholder",
                    "description",
                    "fontSize",
                    "fontWeight",
                    "textAlign",
                    "color",
                    "backgroundColor",
                    "borderRadius",
                    "padding",
                    "gap");
    private static final Set<String> STYLES =
            Set.of(
                    "fontSize",
                    "fontWeight",
                    "textAlign",
                    "color",
                    "backgroundColor",
                    "borderRadius",
                    "padding",
                    "gap",
                    "margin",
                    "borderColor");

    static JsonNode applyChanges(JsonNode input, JsonNode changes) {
        if (!input.isObject()
                || !input.path("containers").isArray()
                || !changes.isArray()
                || changes.size() < 1
                || changes.size() > 20)
            throw new IllegalArgumentException("assistant.invalidProposal");
        JsonNode copy = input.deepCopy();
        var components = new HashMap<String, ObjectNode>();
        for (var container : copy.path("containers")) {
            if (!container.isObject() || !container.path("components").isArray())
                throw new IllegalArgumentException("assistant.invalidLayout");
            for (var c : container.path("components")) {
                if (!c.isObject()
                        || c.path("id").asText().isBlank()
                        || components.put(c.path("id").asText(), (ObjectNode) c) != null)
                    throw new IllegalArgumentException("assistant.invalidLayout");
            }
        }
        for (var change : changes) {
            Set<String> permitted =
                    "add".equals(change.path("op").asText())
                            ? Set.of(
                                    "op",
                                    "componentId",
                                    "containerId",
                                    "type",
                                    "label",
                                    "content",
                                    "queryName",
                                    "valueField")
                            : Set.of("op", "componentId", "area", "key", "value");
            if (!change.isObject()) throw new IllegalArgumentException("assistant.invalidProposal");
            for (var keys = change.fieldNames(); keys.hasNext(); )
                if (!permitted.contains(keys.next()))
                    throw new IllegalArgumentException("assistant.invalidProposal");
            if ("add".equals(change.path("op").asText())) {
                addComponent(copy, change, components);
                continue;
            }
            var c = components.get(change.path("componentId").asText());
            if (c == null) throw new IllegalArgumentException("assistant.componentMissing");
            String area = change.path("area").asText(), key = change.path("key").asText();
            JsonNode value = change.path("value");
            if (!value.isTextual()
                    || value.asText().length() > 2000
                    || value.asText()
                            .matches(
                                    "(?is).*(<|>|javascript:|url\\s*\\(|expression\\s*\\(|\\$\\{|\\{\\{).*"))
                throw new IllegalArgumentException("assistant.invalidProposal");
            if ("content".equals(area)) {
                if (!Set.of("text", "heading").contains(c.path("type").asText()))
                    throw new IllegalArgumentException("assistant.invalidProposal");
                c.set("content", value);
            } else if (("styles".equals(area) && STYLES.contains(key))
                    || ("properties".equals(area) && PROPERTIES.contains(key))) {
                var target = c.get(area);
                if (target != null && !target.isObject())
                    throw new IllegalArgumentException("assistant.invalidLayout");
                if (target == null) {
                    target = AssistantJson.MAPPER.createObjectNode();
                    c.set(area, target);
                }
                ((ObjectNode) target).set(key, value);
            } else throw new IllegalArgumentException("assistant.invalidProposal");
        }
        return copy;
    }

    private static void addComponent(
            JsonNode layout, JsonNode change, Map<String, ObjectNode> components) {
        String id = change.path("componentId").asText(), type = change.path("type").asText();
        if (!id.matches("[A-Za-z][A-Za-z0-9_-]{0,63}")
                || components.containsKey(id)
                || components.size() >= 200
                || !Set.of("text", "stat", "bignumber", "aggrid").contains(type))
            throw new IllegalArgumentException("assistant.invalidProposal");
        ObjectNode target = null;
        for (var c : layout.path("containers"))
            if (c.path("id").asText().equals(change.path("containerId").asText()))
                target = (ObjectNode) c;
        if (target == null) throw new IllegalArgumentException("assistant.containerMissing");
        String label = plain(change.path("label").asText(), 200);
        var widget = AssistantJson.MAPPER.createObjectNode();
        widget.put("id", id);
        widget.put("type", type);
        var properties = widget.putObject("properties");
        if ("text".equals(type))
            widget.put("content", plain(change.path("content").asText(), 2000));
        else {
            String name = change.path("queryName").asText();
            JsonNode query = null;
            for (var q : layout.path("queries"))
                if (q.path("name").asText().equals(name)) query = q;
            if (query == null
                    || !"sql".equals(query.path("kind").asText("sql"))
                    || query.path("sql").asText().isBlank()
                    || query.path("datasetId").asText().isBlank())
                throw new IllegalArgumentException("assistant.queryReferenceMissing");
            properties.put("queryName", name);
            properties.put("label", label);
            widget.put("dataset", query.path("datasetId").asText());
            if (!"aggrid".equals(type)) {
                String field = change.path("valueField").asText();
                if (!field.matches("[A-Za-z_][A-Za-z0-9_]*")
                        || !knownField(query, field, components))
                    throw new IllegalArgumentException("assistant.fieldMissing");
                properties.put("valueField", field);
                properties.put("agg", "first");
                properties.put("showSparkline", "false");
            } else {
                properties.put("pageSize", "10");
                properties.put("pagination", "true");
                properties.put("enableRowSelection", "false");
            }
        }
        // Deterministic placement below existing tiles; no overlap in absolute-grid containers.
        int y = 0;
        for (var c : target.path("components"))
            y = Math.max(y, c.path("gridY").asInt() + c.path("gridHeight").asInt(200));
        widget.put("gridX", 0);
        widget.put("gridY", y + 16);
        widget.put("gridWidth", 600);
        widget.put("gridHeight", "aggrid".equals(type) ? 320 : 160);
        ((com.fasterxml.jackson.databind.node.ArrayNode) target.path("components")).add(widget);
        components.put(id, widget);
    }

    private static boolean knownField(
            JsonNode query, String field, Map<String, ObjectNode> components) {
        for (var c : components.values())
            if (query.path("name").asText().equals(c.path("properties").path("queryName").asText())
                    && field.equals(c.path("properties").path("valueField").asText())) return true;
        // Existing named projection aliases are accepted. No new SQL is generated or executed.
        return java.util.regex.Pattern.compile(
                        "(?i)\\bAS\\s+\"?"
                                + java.util.regex.Pattern.quote(field)
                                + "\"?(?:\\s|,|$)")
                .matcher(query.path("sql").asText())
                .find();
    }

    private static String plain(String s, int limit) {
        if (s.isBlank()
                || s.length() > limit
                || s.matches(
                        "(?is).*(<|>|javascript:|url\\s*\\(|expression\\s*\\(|\\$\\{|\\{\\{).*"))
            throw new IllegalArgumentException("assistant.invalidProposal");
        return s;
    }
}
