package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.appbuilder.model.MappingList;
import ai.octryx.capisco.appbuilder.repository.MappingListRepository;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Single lookup of vocabularies (mapping lists) by name for modules, list manager and page builder. Names match
 * ignoring case and punctuation, so "Product Category" equals "ProductCategory".
 */
@Service
public class VocabularyDirectory {

    private final MappingListRepository lists;

    public VocabularyDirectory(MappingListRepository lists) {
        this.lists = lists;
    }

    /**
     * The vocabulary of that name, however it is spelled.
     *
     * <p>Tries the exact name first, because that is one indexed read and it is
     * what nearly every caller passes; only then does it fall back to comparing
     * every list loosely.
     */
    public Optional<MappingList> find(String name) {
        if (name == null || name.isBlank()) {
            return Optional.empty();
        }
        Optional<MappingList> exact = lists.findFirstByNameAndIsActiveTrueOrderByIdAsc(name);
        if (exact.isPresent()) {
            return exact;
        }
        String wanted = normalise(name);
        return lists.findAll().stream()
                .filter(list -> normalise(list.getName()).equals(wanted))
                .findFirst();
    }

    /** Every vocabulary, keyed by its loose name - for callers matching many at once. */
    public Map<String, MappingList> byLooseName() {
        Map<String, MappingList> out = new LinkedHashMap<>();
        for (MappingList list : lists.findAll()) {
            out.put(normalise(list.getName()), list);
        }
        return out;
    }

    /** "Product Category" and "ProductCategory" come out the same. */
    public static String normalise(String name) {
        return name == null ? "" : name.replaceAll("[^A-Za-z0-9]", "").toLowerCase();
    }
}
