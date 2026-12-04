package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.moduleapi.ReferenceLists;
import ai.octryx.capisco.appbuilder.model.MappingItem;
import ai.octryx.capisco.appbuilder.model.MappingList;
import ai.octryx.capisco.appbuilder.repository.MappingItemRepository;
import ai.octryx.capisco.appbuilder.repository.MappingListRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Bridge host -&gt; modules: the reference lists, as neutral records.
 *
 * <p>The mapping lists are the reference lists; this hands them out without
 * handing out the entities, so a module never holds a JPA object of the host's
 * and cannot write one back.
 */
@Service
public class ModuleReferenceLists implements ReferenceLists {

    private final MappingListRepository lists;
    private final MappingItemRepository items;
    private final VocabularyDirectory directory;

    public ModuleReferenceLists(MappingListRepository lists, MappingItemRepository items,
                                VocabularyDirectory directory) {
        this.lists = lists;
        this.items = items;
        this.directory = directory;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<ReferenceList> byId(long id) {
        return lists.findById(id).map(this::describe);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<ReferenceList> byName(String name) {
        return directory.find(name).map(this::describe);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ReferenceValue> valuesOf(long referenceListId) {
        List<ReferenceValue> out = new ArrayList<>();
        for (MappingItem item
                : items.findByMappingListIdAndIsActiveTrueOrderBySortOrderAsc(referenceListId)) {
            out.add(value(item));
        }
        return out;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<ReferenceValue> valueOf(long referenceListId, String spelling) {
        if (spelling == null || spelling.isBlank()) {
            return Optional.empty();
        }
        return items.findByAnySpelling(referenceListId, spelling.toLowerCase())
                .stream().findFirst().map(this::value);
    }

    private ReferenceList describe(MappingList list) {
        return new ReferenceList(list.getId(), list.getName(), list.getDescription(),
                (int) items.countByMappingListId(list.getId()));
    }

    /**
     * One item without its primary spelling, since {@code sourceValues} already holds every spelling including the
     * primary one. Handing the primary out twice would put the starting name among its own alternatives.
     */
    private ReferenceValue value(MappingItem item) {
        List<String> alternates = new ArrayList<>();
        if (item.getSourceValues() != null) {
            for (String spelling : item.getSourceValues()) {
                if (spelling != null && !spelling.isBlank()
                        && !spelling.equalsIgnoreCase(item.getSourceValue())) {
                    alternates.add(spelling);
                }
            }
        }
        return new ReferenceValue(item.getId(), item.getSourceValue(), item.getDisplayValue(),
                alternates,
                item.getBackgroundColor(), item.getIconName(),
                item.getSortOrder() == null ? 0 : item.getSortOrder());
    }
}
