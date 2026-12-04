package ai.octryx.capisco.moduleapi;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

/**
 * The lists of the host's List Management, offered to modules for "field is in list" conditions.
 * Reads the {@link #KEY_COLUMN} members that apply to one tenant and are valid on a given day.
 */
public interface ManagedLists {

    /** The column whose values are the members of a list. */
    String KEY_COLUMN = "key";

    /**
     * Active lists the tenant owns or was given, that have a {@link #KEY_COLUMN}.
     *
     * @param platformTenantId the tenant's row id ({@link TenantInfo#getId()})
     */
    List<ManagedList> availableTo(long platformTenantId);

    /** One list by id, if it still exists. */
    Optional<ManagedList> byId(long listId);

    /**
     * The key values that apply to this tenant on this day: active entries of the
     * tenant itself, and entries that apply to all tenants. Sorted, without duplicates.
     */
    List<String> activeKeys(long listId, long platformTenantId, LocalDate day);

    /**
     * @param active false when the list was switched off in List Management
     * @param entryCount active entries, all tenants
     */
    record ManagedList(long id, String name, String uniqueIdentifier, boolean active, int entryCount) {}
}
