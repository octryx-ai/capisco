package ai.octryx.capisco.listmanager.service;

import ai.octryx.capisco.appbuilder.model.MappingItem;
import ai.octryx.capisco.appbuilder.repository.MappingItemRepository;
import ai.octryx.capisco.listmanager.dto.ListLookupResult;
import ai.octryx.capisco.listmanager.dto.ListLookupResult.FoundEntry;
import ai.octryx.capisco.listmanager.model.ColumnDefinition;
import ai.octryx.capisco.listmanager.model.EntryValue;
import ai.octryx.capisco.listmanager.model.ListDefinition;
import ai.octryx.capisco.listmanager.model.ListEntry;
import ai.octryx.capisco.listmanager.repository.ColumnDefinitionRepository;
import ai.octryx.capisco.listmanager.repository.ListDefinitionRepository;
import ai.octryx.capisco.listmanager.repository.ListEntryRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Reference-list lookup: finds the active entries whose lookup columns (columns with a mapping field) hold the given
 * values, and returns them with their enrichment columns. Values also match through the column's vocabulary.
 */
@Service
@Transactional(readOnly = true)
public class ListLookupService {

    private final ListDefinitionRepository listDefinitions;
    private final ColumnDefinitionRepository columnDefinitions;
    private final ListEntryRepository listEntries;
    private final MappingItemRepository mappingItems;

    public ListLookupService(ListDefinitionRepository listDefinitions, ColumnDefinitionRepository columnDefinitions,
                             ListEntryRepository listEntries, MappingItemRepository mappingItems) {
        this.listDefinitions = listDefinitions;
        this.columnDefinitions = columnDefinitions;
        this.listEntries = listEntries;
        this.mappingItems = mappingItems;
    }

    /** The results of every active list available to the tenant in which something was found. */
    public List<ListLookupResult> lookupInAll(Long tenantId, Map<String, String> values) {
        return available(tenantId).stream()
                .map(list -> lookup(list, values, tenantId))
                .filter(ListLookupResult::found)
                .toList();
    }

    /** One named list among those available to the tenant; an unknown name finds nothing. */
    public ListLookupResult lookupByName(Long tenantId, String listName, Map<String, String> values) {
        return available(tenantId).stream()
                .filter(d -> listName != null && listName.equalsIgnoreCase(d.getName()))
                .findFirst()
                .map(list -> lookup(list, values, tenantId))
                .orElseGet(() -> ListLookupResult.none(listName, null, null));
    }

    /** Looks the values up in the entries the tenant holds in this list (the owner's when no tenant is given). */
    public ListLookupResult lookup(ListDefinition list, Map<String, String> values, Long tenantId) {
        List<ColumnDefinition> lookupColumns = columnDefinitions
                .findByListDefinitionIdOrderByDisplayOrderAsc(list.getId()).stream()
                .filter(col -> col.getMappingField() != null && !col.getMappingField().isBlank())
                .toList();
        if (lookupColumns.isEmpty()) return ListLookupResult.none(list.getName(), list.getOutputTag(), list.getOutputDescription());

        Long owner = list.getTenant() == null ? null : list.getTenant().getId();
        List<ListEntry> entries = listEntries.findByListDefinitionIdAndTenantIdWithValues(
                list.getId(), tenantId == null ? owner : tenantId, null).getContent();
        Map<Long, Set<String>> spellings = spellingsOf(lookupColumns, values);
        List<FoundEntry> found = new ArrayList<>();
        for (ListEntry entry : entries) {
            if (entry.getStatus() != ListEntry.EntryStatus.ACTIVE) continue;
            FoundEntry hit = check(entry, lookupColumns, values, list.getMatchType(), spellings);
            if (hit != null) found.add(hit);
        }
        if (found.isEmpty()) return ListLookupResult.none(list.getName(), list.getOutputTag(), list.getOutputDescription());
        return new ListLookupResult(list.getName(), list.getOutputTag(), list.getOutputDescription(), true, found,
                summary(found, list), LocalDateTime.now());
    }

    private FoundEntry check(ListEntry entry, List<ColumnDefinition> lookupColumns, Map<String, String> values,
                             ListDefinition.MatchType matchType, Map<Long, Set<String>> spellings) {
        Map<String, String> entryValues = entry.getValues().stream().collect(Collectors.toMap(
                ev -> ev.getColumnDefinition().getColumnName(), EntryValue::getValue));
        Map<String, String> matched = new HashMap<>();
        for (ColumnDefinition column : lookupColumns) {
            String given = values.get(column.getMappingField());
            String stored = entryValues.get(column.getColumnName());
            if (given != null && stored != null && sameValue(given, stored, spellings.get(column.getId()))) {
                matched.put(column.getColumnName(), stored);
            }
        }
        int total = lookupColumns.size();
        boolean hit = switch (matchType) {
            case ANY -> !matched.isEmpty();
            case ALL -> matched.size() == total;
            case EXACT -> matched.size() == total && matched.size() == entryValues.size();
        };
        if (!hit) return null;
        Map<String, String> enrichment = new HashMap<>();
        for (EntryValue value : entry.getValues()) {
            ColumnDefinition column = value.getColumnDefinition();
            if (column != null && column.getIoType() == ColumnDefinition.IoType.ENRICHMENT) {
                enrichment.put(column.getColumnName(), value.getValue());
            }
        }
        return new FoundEntry(entry.getId(), matched, entryValues, enrichment, (double) matched.size() / total);
    }

    /** Every spelling of the given value per lookup column with a vocabulary, resolved once per lookup. */
    private Map<Long, Set<String>> spellingsOf(List<ColumnDefinition> columns, Map<String, String> values) {
        Map<Long, Set<String>> out = new HashMap<>();
        for (ColumnDefinition column : columns) {
            String given = values.get(column.getMappingField());
            if (column.getVocabulary() == null || given == null || given.isBlank()) continue;
            Set<String> known = new HashSet<>();
            for (MappingItem item : mappingItems.findByAnySpelling(column.getVocabulary().getId(), given.toLowerCase())) {
                add(known, item.getSourceValue());
                add(known, item.getDisplayValue());
                if (item.getSourceValues() != null) item.getSourceValues().forEach(value -> add(known, value));
            }
            if (!known.isEmpty()) out.put(column.getId(), known);
        }
        return out;
    }

    private static void add(Set<String> into, String value) {
        if (value != null && !value.isBlank()) into.add(value.toLowerCase());
    }

    /** Equal ignoring case, or two spellings of the same vocabulary row (e.g. "US" and "USA"). */
    private static boolean sameValue(String given, String stored, Set<String> spellings) {
        return given.equalsIgnoreCase(stored) || (spellings != null && spellings.contains(stored.toLowerCase()));
    }

    private static Map<String, Object> summary(List<FoundEntry> found, ListDefinition list) {
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("listId", list.getId());
        summary.put("matchType", list.getMatchType());
        summary.put("entriesFound", found.size());
        summary.put("averageScore", found.stream().mapToDouble(FoundEntry::score).average().orElse(0.0));
        summary.put("matchedColumns", found.stream().flatMap(e -> e.matchedValues().keySet().stream())
                .collect(Collectors.toSet()));
        return summary;
    }

    private List<ListDefinition> available(Long tenantId) {
        return listDefinitions.findAvailableByTenantIdAndStatus(tenantId, ListDefinition.ListStatus.ACTIVE, null)
                .getContent();
    }
}
