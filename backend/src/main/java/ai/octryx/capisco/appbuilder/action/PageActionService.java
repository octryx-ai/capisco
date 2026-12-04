package ai.octryx.capisco.appbuilder.action;

import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.provider.PageProviderException;
import ai.octryx.capisco.appbuilder.provider.PageProviderService;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.i18n.LabelTexts;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Runs page actions declared by a button of the published layout (drafts for editors) for whoever may view the page.
 * The action still checks its own rights, e.g. job start roles.
 */
@Service
public class PageActionService {

    public record Descriptor(String id, String label, List<Map<String, Object>> params) {}

    public record ExecuteRequest(Long pageId, Map<String, Object> params) {}

    private final Map<String, PageAction> actions;
    private final AppBuilderPageAccessService access;
    private final PublishedPageLayouts layouts;

    public PageActionService(List<PageAction> actions, AppBuilderPageAccessService access, PublishedPageLayouts layouts) {
        this.actions = actions.stream().collect(Collectors.toMap(PageAction::id, Function.identity(),
            (a, b) -> { throw new IllegalStateException("Duplicate page action id " + a.id()); }, TreeMap::new));
        this.access = access;
        this.layouts = layouts;
    }

    private List<PageActionSource> sources = List.of();
    private LabelTexts texts = LabelTexts.AS_WRITTEN;

    /** Labels are English text or i18n keys; this shows them in the reader's language. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setLabelTexts(LabelTexts texts) {
        this.texts = texts == null ? LabelTexts.AS_WRITTEN : texts;
    }

    /**
     * Configured actions (connector WRITE operations). Asked live, so a connector registered
     * in the platform needs no restart; a coded action always wins over a configured one.
     */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setSources(List<PageActionSource> sources) {
        this.sources = List.copyOf(sources);
    }

    private java.util.Collection<PageAction> all() {
        if (sources.isEmpty()) return actions.values();
        var out = new TreeMap<String, PageAction>();
        for (var source : sources) for (var a : source.actions()) out.putIfAbsent(a.id(), a);
        out.putAll(actions);
        return out.values();
    }

    private PageAction find(String id) {
        var coded = actions.get(id);
        if (coded != null || id == null) return coded;
        for (var source : sources) {
            var a = source.action(id);
            if (a.isPresent()) return a.get();
        }
        return null;
    }

    public List<Descriptor> catalog() {
        String language = LabelTexts.language();
        return all().stream().map(a -> new Descriptor(a.id(), texts.resolve(a.label(), language),
            a.params().stream().map(p -> Map.<String, Object>of("name", p.name(), "required", p.required(),
                "label", texts.resolve(p.label(), language))).toList())).toList();
    }

    public Map<String, Object> execute(String actionId, ExecuteRequest request) {
        var action = find(actionId);
        if (action == null) throw new PageProviderException(HttpStatus.NOT_FOUND, "pageAction.unknown", "Unknown page action");
        if (request == null || request.pageId() == null) {
            throw new PageProviderException(HttpStatus.BAD_REQUEST, "pageAction.invalidParams", "Page required");
        }
        access.require(request.pageId(), Permission.VIEW);
        if (!access.can(request.pageId(), Permission.EDIT)) requireDeclared(request.pageId(), actionId);
        var params = PageProviderService.validate(action.params(), request.params());
        return action.execute(params, request.pageId());
    }

    private void requireDeclared(Long pageId, String actionId) {
        if (layouts.buttonsDeclaring(pageId, actionId).isEmpty()) throw notOnPage();
    }

    private static AccessDeniedException notOnPage() {
        return new AccessDeniedException("pageAction.notOnPage");
    }
}
