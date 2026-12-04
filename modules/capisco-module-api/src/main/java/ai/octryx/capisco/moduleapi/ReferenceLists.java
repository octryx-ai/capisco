package ai.octryx.capisco.moduleapi;

import java.util.List;
import java.util.Optional;

/**
 * The installation's vocabularies, offered to modules by the host.
 * A module keeps a pointer at a reference list, never a second copy that would drift.
 */
public interface ReferenceLists {

    /** A vocabulary by its id, if it is still there. */
    Optional<ReferenceList> byId(long id);

    /**
     * A vocabulary by name, however it is spelled.
     *
     * <p>Punctuation and case are ignored, because "Product Category" and
     * "ProductCategory" are one vocabulary written twice - and a lookup that
     * misses the second is how the second copy gets created.
     */
    Optional<ReferenceList> byName(String name);

    /** The values of one vocabulary, in the order it defines. */
    List<ReferenceValue> valuesOf(long referenceListId);

    /** One value of one vocabulary, found by any of its spellings (a country is 250, FR and FRA at once). */
    Optional<ReferenceValue> valueOf(long referenceListId, String spelling);

    /** A vocabulary: a name, and the values it allows. */
    record ReferenceList(long id, String name, String description, int valueCount) {}

    /**
     * One allowed value.
     *
     * @param id its identity in the reference list
     * @param value what is stored and compared, the primary spelling
     * @param label what a person reads instead of the code
     * @param alternates the other spellings, never containing {@code value}
     * @param colour a background colour as {@code #rrggbb}, or null for "the screen decides"
     * @param icon an icon name, or null
     * @param order where it sits in the vocabulary's own ordering
     */
    record ReferenceValue(long id, String value, String label, List<String> alternates,
                          String colour, String icon, int order) {}
}
