package ai.octryx.capisco.help;

import ai.octryx.capisco.tenant.TenantContextService;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/** Stores the languages and assignments of a help page and reads it back for the editor. */
final class HelpPageStore {

    private final HelpPageRepository pages;
    private final HelpPageContentRepository contents;
    private final HelpPageAssignmentRepository assignments;
    private final TenantContextService currentUser;
    private final ObjectMapper json = new ObjectMapper();

    HelpPageStore(HelpPageRepository pages, HelpPageContentRepository contents,
                  HelpPageAssignmentRepository assignments, TenantContextService currentUser) {
        this.pages = pages;
        this.contents = contents;
        this.assignments = assignments;
        this.currentUser = currentUser;
    }

    /** Updates changed languages only, so "changed at" stays meaningful for the translation status. */
    void saveContents(HelpPage page, Map<String, HelpPageRequests.CleanContent> wanted, Instant now) {
        String username = currentUser.getCurrentUsername();
        Map<String, HelpPageContent> stored = contentsByLanguage(page.getId());
        for (var entry : wanted.entrySet()) {
            HelpPageRequests.CleanContent in = entry.getValue();
            HelpPageContent c = stored.get(entry.getKey());
            if (c == null) {
                c = new HelpPageContent();
                c.setPageId(page.getId());
                c.setLanguageCode(entry.getKey());
                c.setCreatedBy(username);
            } else if (Objects.equals(c.getTitle(), in.title()) && Objects.equals(c.getDraftJson(), in.draftJson())
                    && Objects.equals(c.getDraftHtml(), in.draftHtml())) {
                continue; // unchanged
            } else {
                c.setRevision(c.getRevision() + 1);
                c.setUpdatedAt(now);
                c.setUpdatedBy(username);
            }
            c.setTitle(in.title());
            c.setDraftJson(in.draftJson());
            c.setDraftHtml(in.draftHtml());
            c.setDraftChangedAt(now);
            contents.save(c);
        }
        contents.flush();
    }

    /** The list in the request replaces the stored one. A target that belongs to another page: 409. */
    void saveAssignments(HelpPage page, List<HelpApi.Assignment> wanted) {
        List<HelpApi.Assignment> target = wanted == null ? List.of() : wanted;
        Map<String, HelpPageAssignment> stored = new HashMap<>();
        for (HelpPageAssignment a : assignments.findByPageId(page.getId())) stored.put(a.getTargetType() + ":" + a.getTargetId(), a);
        Set<String> keep = new LinkedHashSet<>();
        for (HelpApi.Assignment a : target) keep.add(a.targetType() + ":" + a.targetId());
        for (var entry : stored.entrySet()) if (!keep.contains(entry.getKey())) assignments.delete(entry.getValue());
        assignments.flush();
        for (HelpApi.Assignment a : target) {
            if (stored.containsKey(a.targetType() + ":" + a.targetId())) continue;
            var other = assignments.findByTargetTypeAndTargetId(a.targetType(), a.targetId());
            if (other.isPresent()) {
                String otherSlug = pages.findById(other.get().getPageId()).map(HelpPage::getSlug).orElse("?");
                throw HelpException.conflict("TARGET_TAKEN", a.targetType() + " " + a.targetId() + " already has the help page " + otherSlug);
            }
            HelpPageAssignment row = new HelpPageAssignment();
            row.setPageId(page.getId());
            row.setTargetType(a.targetType());
            row.setTargetId(a.targetId());
            row.setCreatedBy(currentUser.getCurrentUsername());
            assignments.save(row);
        }
        assignments.flush();
    }

    Map<String, HelpPageContent> contentsByLanguage(Long pageId) {
        Map<String, HelpPageContent> out = new LinkedHashMap<>();
        for (HelpPageContent c : contents.findByPageId(pageId)) out.put(c.getLanguageCode(), c);
        return out;
    }

    HelpApi.PageView view(HelpPage page) {
        Map<String, HelpApi.ContentView> out = new LinkedHashMap<>();
        for (HelpPageContent c : contents.findByPageId(page.getId())) {
            out.put(c.getLanguageCode(), new HelpApi.ContentView(c.getTitle(), fromJson(c.getDraftJson()), c.getDraftHtml(),
                    fromJson(c.getPublishedJson()), c.getPublishedHtml(), c.getPublishedAt(), c.getPublishedBy(), c.getUpdatedAt()));
        }
        List<HelpApi.Assignment> list = new ArrayList<>();
        for (HelpPageAssignment a : assignments.findByPageId(page.getId())) list.add(new HelpApi.Assignment(a.getTargetType(), a.getTargetId()));
        return new HelpApi.PageView(page.getUuid(), page.getSlug(), page.isDefaultPage(), page.getRevision(),
                page.getPublishedRevision(), list, out, page.getCreatedAt(), page.getCreatedBy(),
                page.getUpdatedAt(), page.getUpdatedBy());
    }

    private Object fromJson(String text) {
        if (text == null) return null;
        try {
            return json.readValue(text, Object.class);
        } catch (Exception e) {
            return null; // stored by hand and broken: the editor starts from the HTML instead
        }
    }
}
